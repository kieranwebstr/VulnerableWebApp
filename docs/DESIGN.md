# VulnerableWebApp: Architecture and Design Plan

Status: Phase 1 (foundations) is complete and verified. The challenge framework, leaderboard and vulnerabilities are not built yet.

**Decisions so far**
- Stack: Node.js + Express + SQLite.
- Deadline: **1 April 2027** (about 17 weeks from 29 Nov 2026), for both the app and the report. See the schedule in section 10.
- Auth: session cookies. JWT only in the P3 challenge.
- Hosting: two modes. **Solo mode** (the default) runs locally via Docker on loopback only. **Class mode** is an opt-in shared instance run by an instructor on a private network, and it hosts the leaderboard. See sections 3 and 7.
- Leaderboard: a Must-have, served by class mode, with per-student scoring. See section 5.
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
- Exposing the app to the public internet. Class mode is for a private lab network only.
- Real user data, real payment or email integrations.
- Full coverage of all 10 OWASP categories if time runs short (see the priority tiers in section 4).

### Priorities (MoSCoW)

| Priority | Items |
|---|---|
| **Must have** | Functional vulnerable web application; multiple OWASP Top 10 vulnerabilities; safe and isolated environment; user-friendly environment; testing of vulnerabilities; project documentation; **leaderboard** |
| **Should have** | Learning objectives for each challenge; vulnerability explanations; remediation guidance; challenge completion feedback; instructions and hints; responsive design |
| **Could have** | Different difficulty levels; progress tracking; automated scoring; achievement system; additional advanced vulnerabilities |
| **Won't have** | Full enterprise security functionality; commercial features; real-world exploitation functionality; attacks against external systems; public internet deployment; mobile application |

Notes on how the plan maps to these:
- The leaderboard needs a score for each student, so **automated scoring and progress tracking are built with it**, even though they are listed as Could-haves. Difficulty levels are already part of the challenge model (section 5).
- Learning objectives are the `objective` field, and remediation guidance is `fixNotes` plus secure mode (section 6).
- Responsive design is a UI requirement from phase 2 onwards.
- Achievements and the P3 challenges come last, and only if time remains after the feature freeze.
- "Public internet deployment" is a Won't-have. Class mode is designed for a private lab network and does not change that (section 7).

## 2. Design principles

1. **Realistic, not contrived.** Vulnerabilities sit inside plausible features such as search, reviews and profile editing. They are not isolated "hack me" boxes.
2. **Discover, don't read.** The UI states the objective but never the solution. Hints are opt-in and escalate gradually.
3. **Contained by default.** The app binds to localhost and runs in a container with no outbound network. Unsafe behaviour is simulated wherever a real effect would be dangerous. Class mode is the only way to widen access, it must be switched on deliberately, and it has its own controls (section 7).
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

Hosting decision: the app runs in two modes from the same Docker setup.
- **Solo mode (default).** A student runs `docker compose up` on their own machine. The app is reachable from that machine only. Docker (Docker Desktop or Docker Engine with the Compose plugin) is the only prerequisite. Scores are kept on that machine.
- **Class mode (opt-in).** An instructor runs one shared instance on a machine inside a private lab network, and students connect with a browser. Students sign up on that instance, and it hosts the shared leaderboard. It is started with an explicit command (for example `docker compose -f docker-compose.yml -f docker-compose.class.yml up`) and is never the default.

Class mode is a new capability, and the containment design for it is in section 7.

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
flag               # unique per student, e.g. flag{word-word-word}
fixNotes           # explanation of the secure version, unlocked after solving
```

**Verification:** each challenge hides a flag (a string in the database, a response header or an admin-only page). Students submit it on a Challenges page. Progress is stored in the app's own database, with no external services.

**Per-student flags.** In class mode the flag for each student and challenge is derived on the server as `HMAC(server secret, studentId + challengeId)`. The student's copy of a flag is different from everyone else's, so a flag shared in a chat is worthless to anyone else. The same derivation is used in solo mode so both modes behave identically.

**Flag format.** A flag looks like `flag{word-word-word}`, where each of the three words is picked automatically and they are joined by hyphens. The words in the list are lower-case letters only, with no hyphens inside a word. The three words are chosen from a fixed word list using bytes of the HMAC above, so they look random and differ for every student and challenge, but the server can work them out again when a flag is submitted and does not need to store them. The word list is part of the code. The server secret is not, so knowing the format and the list does not let a student work out another student's flag. Wrong guesses are rate-limited (below), which keeps guessing three words impractical.

**Scoring and leaderboard (Must-have).**
- Each challenge is worth points by difficulty (for example Easy 100, Medium 200, Hard 300).
- Hint tier 1 is free. Opening the tier 2 hint reduces that challenge's points by 15%, and opening the tier 3 hint reduces them by 35%. Only the highest tier a student opened counts, so the most that can be lost is 35%. A minimum of 25% of the base points is kept as a safety net, so a solved challenge is always worth something, even if the percentages are changed later.
- A correct flag is worth points once per student. Wrong submissions are rate-limited, so the flag cannot be guessed by brute force.
- Ties on the leaderboard are broken by who reached the score first.
- The leaderboard page shows rank, display name, score and challenges solved. It shows no flags, hints used or solve methods.
- Students choose a display name when they sign up. They are told not to use their real name, so the leaderboard shows pseudonyms.
- In solo mode the same page shows the student's own progress, with no ranking.

**Hints:** shown one tier at a time. Hint usage is recorded, which feeds the scoring above and gives useful evaluation data (section 8).

## 6. Application architecture

```
Browser ──► Express app (solo mode: 127.0.0.1 only, inside container)
              ├─ routes/        one module per feature (auth, products, cart, reviews, orders, admin, challenges, leaderboard)
              ├─ vulns/         the deliberately insecure code, grouped per challenge and clearly marked
              ├─ views/         EJS templates
              ├─ db/            schema, seed data, reset script
              └─ challenges/    challenge definitions, flag checking, scoring
            SQLite files (re-created from seed on reset)
```

**Shopping cart.** The shop has a plain cart and checkout (`routes/cart.js`, table `cart_items`). It adds realism and hosts no challenge of its own.
- Each product page has an add-to-cart form, the header shows a cart link with the item count, and the cart page lets the user change or remove items and shows an order summary.
- The cart belongs to the logged-in user. Anonymous visitors are redirected to the login page, and one user cannot see or change another's cart.
- Quantities must be whole numbers from 1 to 99, and unknown products are refused.
- Checkout turns the cart into an ordinary order that appears under "My orders". The total is calculated on the server from the prices in the `products` table, and any price sent by the browser is ignored.
- There is no payment step, so the cart stays outside the "commercial features" Won't-have item.
- The `cart_items` table is created at application start, so adding it did not need a database reset. It is part of the shop data, so in class mode it lives in each student's sandbox (see below) and not in the scoreboard database.
- It is secure by design and has no deliberate vulnerability. Tests are in `tests/cart.test.js`.

Known limitations, to settle before any challenge depends on them:
- Orders store a total and the quantity of each product, but not the price paid per item. The order page reads the current product price, so a later price change would make an old order's lines disagree with its total. Storing the price on each order line fixes this (issue I-14 in the project log).
- The cart forms carry no anti-forgery token, like login and logout. The CSRF challenge (challenge 7) needs a deliberate decision on which forms stay unprotected and which are protected.

**Separating the lab from the scoreboard (class mode).** Many students attacking one shop would wreck each other's work: one SQL injection or stored XSS payload would affect everyone, and a password-changing CSRF would lock people out. So class mode uses two kinds of data:
- **A private sandbox per student.** Each student gets their own copy of the shop database (users, orders, reviews), created from seed data when they sign up. Everything a student exploits happens inside their own sandbox, so they cannot damage anyone else's lab. The instructor can reset one student's sandbox without touching the others.
- **One shared scoreboard database.** It holds only student accounts, display names, solved challenges, hint usage and timestamps. The vulnerable shop code has no access to it, so a SQL injection against the shop cannot read or change scores, other students' accounts or the flag secret.

This keeps the vulnerabilities realistic for each student while protecting the leaderboard, which is the part that has to be trustworthy.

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

### Class mode containment

Class mode is a shared instance with live vulnerabilities, so it is the riskiest part of the project. It exists to support the leaderboard, and it is designed so that a mistake by a student or an instructor cannot reach anything outside the lab.

| Risk | Control |
|---|---|
| Instance exposed beyond the lab | Class mode is off unless the instructor starts it with the class override file. It publishes on a LAN address the instructor chooses (`CLASS_BIND_ADDR`), and the compose file refuses to start if that is `0.0.0.0` or a public address. The in-app banner changes to "Class mode: shared training instance. Lab network only." |
| Instance reachable from the internet | The instructor guide requires a private network (a lab VLAN, an isolated Wi-Fi network, or a laptop hotspot with no internet uplink). The app container keeps the internal network with no outbound route, so a compromised session cannot be used to attack other hosts |
| Students attacking each other | Each student has a private sandbox database for the shop (section 6). Stored XSS and CSRF payloads only ever run against that student's own data |
| Students tampering with the leaderboard | The scoreboard database is separate from the shop database and is not reachable from any vulnerable code. Scores are written only by the server when a correct, per-student flag is submitted |
| Students attacking the host or the shared service | No challenge runs real shell commands or exposes the real filesystem (same rule as solo mode). The sandbox runs inside the same locked-down container: all capabilities dropped, read-only root filesystem, resource limits |
| One student overloading the instance | Per-IP rate limiting at the gateway, request size limits, a cap on the number of sandboxes and on the size of each |
| Student accounts and data | Students sign up with a pseudonymous display name and a password. No email address or real name is required. Passwords are stored hashed. Data lives in the instance and is deleted by the reset command at the end of a session |
| Instructor mistakes | A startup check prints the address and mode and requires a confirmation flag (`--i-understand-this-is-vulnerable`). Class mode is covered by a test that asserts the safety checks reject bad addresses |

Residual risk, stated plainly: in class mode the shop code is intentionally exploitable by any student on the lab network, so the lab network itself is the final boundary. The container and the internal network limit the damage, but they are not a substitute for running it on an isolated network.

The report should state this trade-off. Class mode was chosen over local-only scoring because a shared leaderboard supports a Must-have, and the added risk is contained by the controls above.

## 8. Testing and evaluation plan

**Software testing**
- One automated exploit test per challenge proving it is solvable. It fails if a challenge is accidentally fixed.
- Smoke tests for normal behaviour (browsing, ordering, login) so the app still feels realistic.
- A containment check: confirm the container has no outbound connectivity and the port is loopback-only.
- Class mode checks: the startup safety checks reject `0.0.0.0` and public addresses, a student's exploit in one sandbox does not change another student's data, the shop code cannot reach the scoreboard database, and a flag issued to one student is rejected for another.
- Leaderboard checks: points are awarded once, hint usage reduces points, wrong guesses are rate-limited, and ties are ordered by who got there first.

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
| 2. Challenge framework and scoring | 14 Dec – 3 Jan | Challenge definitions, per-student flags, flag submission, hints, scoring, progress page, hint and time logging, responsive layout |
| 2b. Class mode and leaderboard | 4 Jan – 17 Jan | Student sign-up, per-student sandbox databases, separate scoreboard database, leaderboard page, class-mode compose file and safety checks, class-mode tests |
| 3. P1 vulnerabilities | 18 Jan – 7 Feb | Challenges 1 to 7, each with a secure version and a two-mode exploit test |
| 4. P2 vulnerabilities | 8 Feb – 14 Feb | Challenges 8 to 10 with secure versions |
| 5. Documentation | 8 Feb – 21 Feb (overlaps phase 4) | Instructor reference, instructor guide (including class-mode setup), evaluation materials ready |
| 6. Evaluation | 22 Feb – 14 Mar | Run sessions, collect feedback, analyse |
| 7. Refinement and write-up | 15 Mar – 31 Mar | Fixes from feedback, final report, submission-ready repository |

**Feature freeze: 14 Feb.** After this date only bug fixes and changes driven by evaluation feedback.

**Schedule risk from class mode.** Phase 2b is two extra weeks, and it pushed phase 3 back by about a week and compressed phase 4 to a week. The fallback, in order, is: (1) move challenges 8 to 10 (P2) to after the freeze, since they are the easiest to build, (2) cut hint-tier scoring detail, (3) fall back to option 3 from the design discussion (export and import of score files) and keep the solo-mode containment unchanged. The leaderboard is a Must-have, so the schedule gives way before it does.

**P3 challenges are not scheduled.** They are only attempted if P1 and P2 finish early. A working, well-tested, well-documented set of 10 challenges is a better result than 13 rough ones. Achievements are a Could-have and are in the same position.


