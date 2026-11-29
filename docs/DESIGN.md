# VulnerableWebApp: Architecture and Design Plan

Status: draft for review. No application code exists yet.

**Decisions so far**
- Stack: Node.js + Express + SQLite.
- Deadline: **1 April 2027** (about 17 weeks from 29 Nov 2026), for both the app and the report. See the schedule in section 10.
- Auth: session cookies. JWT only in the P3 challenge.
- Hosting: students run it locally via Docker.
- Secure mode: **included** and committed to P1 scope. See section 6.

## 1. Purpose and scope

A deliberately vulnerable web application that lets students practise finding and exploiting common web vulnerabilities in a safe, self-contained environment.

**In scope**
- A realistic small application (a shop, with accounts, products, reviews, orders and a profile page) that hosts the challenges.
- 10 challenges mapped to the OWASP Top 10 (2021), each with an objective, tiered hints and a way to confirm success.
- Containment measures so the vulnerabilities cannot reach beyond the lab machine.
- Documentation of each vulnerability for instructors and for the project report.
- An evaluation of the app as a teaching tool.

**Out of scope**
- Exposing the app to the public internet.
- Real user data, real payment or email integrations.
- Full coverage of all 10 OWASP categories if time runs short (see the priority tiers in section 4).

## 2. Design principles

1. **Realistic, not contrived.** Vulnerabilities sit inside plausible features such as search, reviews and profile editing. They are not isolated "hack me" boxes.
2. **Discover, don't read.** The UI states the objective but never the solution. Hints are opt-in and escalate gradually.
3. **Contained by default.** The app binds to localhost and runs in a container with no outbound network. Unsafe behaviour is simulated wherever a real effect would be dangerous.
4. **Resettable.** Any student can restore the app to a clean state in one command.
5. **Verifiable.** Every challenge has an automated test proving it is exploitable, so a broken challenge is caught early.
6. **Teachable.** Each challenge links to a short write-up of the fix, shown only after the challenge is solved.

## 3. Technology choices

| Concern | Choice | Reason |
|---|---|---|
| Runtime | Node.js (LTS) + Express | Familiar to students, minimal framework magic, so flaws are easy to see in source |
| Database | SQLite via `better-sqlite3` | No setup, and one file makes reset trivial. Raw string-built queries are possible for SQL injection |
| Templating | EJS, with escaping selectively disabled | Server-rendered pages make reflected and stored XSS natural |
| Sessions | Hand-rolled cookie or JWT handling in places, `express-session` elsewhere | Allows an authentication challenge without making the whole app broken |
| Frontend | Server-rendered HTML + a little vanilla JS, with no framework | Keeps the attack surface readable in browser dev tools |
| Packaging | Docker + docker-compose | Reproducible and isolated, and the container is the main safety boundary |
| Testing | Jest/Vitest + supertest | Automated exploit tests per challenge |

Auth decision: session cookies (`express-session`) for the main login. JWT is used only in the P3 token-tampering challenge, so the core app stays simple.

Hosting decision: students run the app locally via Docker (`docker compose up`). No shared lab server or VM is needed, so the containment setup in section 7 applies to each student's own machine. Docker (Docker Desktop or Docker Engine with the Compose plugin) is therefore the only prerequisite.

## 4. Vulnerability catalogue

Priority tiers set the build order: **P1** is the minimum viable set, **P2** is added if time allows, **P3** is stretch.

| # | Challenge | OWASP 2021 | Feature that hosts it | Difficulty | Tier |
|---|---|---|---|---|---|
| 1 | SQL injection (login bypass) | A03 Injection | Login form | Easy | P1 |
| 2 | SQL injection (data extraction) | A03 Injection | Product search | Medium | P1 |
| 3 | Reflected XSS | A03 Injection | Search results page | Easy | P1 |
| 4 | Stored XSS | A03 Injection | Product reviews | Medium | P1 |
| 5 | IDOR (view another user's order) | A01 Broken Access Control | Order detail page | Easy | P1 |
| 6 | Privilege escalation (reach admin page) | A01 Broken Access Control | Admin area | Medium | P1 |
| 7 | CSRF (change email or password) | A01/A04 | Profile settings | Medium | P1 |
| 8 | Weak authentication (no lockout, weak reset) | A07 Identification and Authentication Failures | Login and password reset | Easy | P2 |
| 9 | Sensitive data exposure (backup file, verbose errors) | A02 / A05 | Static files and error pages | Easy | P2 |
| 10 | Security misconfiguration (default admin credentials, debug route) | A05 | Admin and debug endpoints | Easy | P2 |
| 11 | SSRF (restricted to a mock internal service) | A10 SSRF | "Import product image from URL" | Hard | P3 |
| 12 | Vulnerable and outdated component | A06 | Pinned old dependency | Medium | P3 |
| 13 | Insecure deserialisation or JWT tampering | A08 / A02 | Session token | Hard | P3 |

Categories not directly covered: A09 (logging and monitoring failures) can be addressed as a defender-side exercise, where students find what the app *failed* to log.

## 5. Challenge model

Each challenge is defined by a single declarative record, so adding one does not require touching shared code.

```
id, title, owaspCategory, difficulty
objective          # what the student must achieve (no method given)
scenarioText       # short story for context
hints[3]           # nudge -> technique -> near-solution
flag               # unique per instance, e.g. FLAG{...}
fixNotes           # explanation of the secure version, unlocked after solving
```

**Verification:** each challenge hides a flag (a string in the database, a response header or an admin-only page). Students submit it on a Challenges page. Progress is stored locally, with no external services.

**Hints:** shown one tier at a time. Hint usage is recorded, which gives useful evaluation data (section 8).

## 6. Application architecture

```
Browser ──► Express app (127.0.0.1 only, inside container)
              ├─ routes/        one module per feature (auth, products, reviews, orders, admin, challenges)
              ├─ vulns/         the deliberately insecure code, grouped per challenge and clearly marked
              ├─ views/         EJS templates
              ├─ db/            schema, seed data, reset script
              └─ challenges/    challenge definitions + flag checking
            SQLite file (re-created from seed on reset)
```

Design rules:
- **Vulnerable code is isolated and labelled.** Insecure code lives in clearly marked blocks, each tagged with its challenge ID. This keeps the project defensible as "intentional", and helps instructors and the report.
- **Secure mode toggle (committed, built alongside each challenge).** An environment flag (`SECURE_MODE=true`) swaps each vulnerable implementation for a fixed one. Students can compare and re-test, and it doubles as test evidence that the fixes work.
  - Each challenge module exports two implementations, `vulnerable` and `secure`, selected at startup. The secure version is written at the same time as the vulnerable one, not retrofitted.
  - Each exploit test runs twice: it must succeed in vulnerable mode and fail in secure mode. This makes the fixes demonstrably correct.
  - Secure mode is a per-process setting, not something students can switch from inside the app, so it cannot be used to skip a challenge.
- **Seed data is fictional.** All users, orders and "secrets" are fake.

## 7. Safety and containment

The brief requires that vulnerabilities cannot harm external systems or users. Measures:

| Risk | Control |
|---|---|
| App reachable from other machines | Bind to `127.0.0.1`. Docker port published as `127.0.0.1:3000:3000` |
| Container used to attack other hosts | Docker network with no outbound access (`internal: true`). SSRF challenge targets only a mock service inside that network |
| Command or file access on the host | No challenge executes real shell commands or exposes the real filesystem. File-style challenges read from a fixed fake directory. Run as a non-root user with a read-only root filesystem where possible |
| Persistent damage | SQLite lives in a volume. `npm run reset` rebuilds it from seed data |
| Stored XSS reaching real users | Only the local instance is ever served. The app sets no cookies on real domains and contains no real accounts |
| Accidental public deployment | Startup banner and every-page banner: "Intentionally vulnerable training app. Do not expose to a network." The app refuses to start if bound to a non-loopback address unless an explicit override variable (`ALLOW_NON_LOOPBACK=1`) is set |
| Dependency risk | The "outdated component" challenge is simulated or isolated, so the real vulnerable code path is not reachable in a way that harms the host |
| Resource abuse | Request size limits and basic rate limiting on non-challenge endpoints, so one student's mistake does not crash the lab |

A short **Acceptable Use** page in the app and README states that techniques learned are to be used only on systems the student is authorised to test.

**The one deliberate exception to the loopback rule.** Inside the Docker setup the app listens on `0.0.0.0` (the Dockerfile sets `ALLOW_NON_LOOPBACK=1`), so the nginx gateway container can reach it. This is safe because of the layout in `docker-compose.yml`:
- The app container is attached only to the `lab` network, which is `internal: true`. It has no route to the internet or the host's LAN, and no published port.
- The gateway is the only container with a published port, and it publishes on `127.0.0.1:3000` only. It is also on a normal `edge` network (Docker cannot publish a port from a container that is only on internal networks), but it just proxies requests to the app.
- Both containers drop all capabilities, set `no-new-privileges` and use a read-only root filesystem.

Verified on the Phase 1 build: `docker compose ps` shows the gateway on `127.0.0.1:3000` and the app with no published port, and an outbound request from the app container fails.

## 8. Testing and evaluation plan

**Software testing**
- One automated exploit test per challenge proving it is solvable. It fails if a challenge is accidentally fixed.
- Smoke tests for normal behaviour (browsing, ordering, login) so the app still feels realistic.
- A containment check: confirm the container has no outbound connectivity and the port is loopback-only.

**Educational evaluation**

The app is evaluated as a teaching tool against the aims of the project: usability, realism, difficulty, clarity of instructions and educational value.

- *Evaluators:* supervisors and the developer (through structured self-testing). Further participants can be added if the schedule allows.
- *Usability:* System Usability Scale (SUS) questionnaire, plus observed setup time from `docker compose up` to the first challenge attempt.
- *Clarity and difficulty:* a per-challenge rating of how clear the objective was and how hard the challenge felt. Hint usage and time-to-solve are logged locally by the app, using an anonymous ID with no personal details.
- *Realism:* a short questionnaire asking how closely each vulnerability resembles flaws seen in real applications.
- *Learning value:* a short before-and-after quiz on the covered vulnerability types, plus free-text comments on what was learned.
- *Analysis:* summarise the ratings, hint and time data and comments per challenge. Identify the strengths, the weaknesses and a prioritised list of improvements, and apply the fixes that fit before the deadline.
- *Materials:* questionnaires, quiz and results are kept in `docs/EVALUATION.md`.

## 9. Documentation deliverables

- `README.md`: purpose, quick start, safety warning.
- `docs/DESIGN.md`: this document.
- `docs/VULNERABILITIES.md`: instructor reference. For each challenge: the flaw, where it lives in code, how it is identified, the relevant OWASP and CWE reference, and the fix. Kept apart from the student-facing app so solutions are not accidentally exposed.
- `docs/INSTRUCTOR_GUIDE.md`: setup, reset, suggested ordering of challenges.
- `docs/EVALUATION.md`: method, questionnaires and results.

## 10. Milestones

Deadline: **1 April 2027**. Dates are proposed and assume roughly part-time effort. The Christmas period is deliberately given lighter work.

| Phase | Dates | Deliverable |
|---|---|---|
| 1. Foundations | 30 Nov – 13 Dec | Project skeleton, Docker containment, database and seed data, base shop features, login, secure-mode switch mechanism |
| 2. Challenge framework | 14 Dec – 3 Jan | Challenge definitions, flag submission, hints, progress page, hint and time logging |
| 3. P1 vulnerabilities | 4 Jan – 31 Jan | Challenges 1 to 7, each with a secure version and a two-mode exploit test |
| 4. P2 vulnerabilities | 1 Feb – 14 Feb | Challenges 8 to 10 with secure versions |
| 5. Documentation | 8 Feb – 21 Feb (overlaps phase 4) | Instructor reference, instructor guide, evaluation materials ready |
| 6. Evaluation | 22 Feb – 14 Mar | Run sessions, collect feedback, analyse |
| 7. Refinement and write-up | 15 Mar – 31 Mar | Fixes from feedback, final report, submission-ready repository |

**Feature freeze: 14 Feb.** After this date only bug fixes and changes driven by evaluation feedback.

**P3 challenges are not scheduled.** They are only attempted if P1 and P2 finish early. A working, well-tested, well-documented set of 10 challenges is a better result than 13 rough ones.


