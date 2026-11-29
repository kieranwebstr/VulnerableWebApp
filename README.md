# VulnerableWebApp

A deliberately vulnerable web application for students to practise web security skills in a safe, contained environment (Node.js, Express, SQLite).

> **Warning:** This application is intentionally insecure. Run it only on your own machine, bound to localhost, ideally inside the provided Docker container. Never expose it to a network or the internet. Use the techniques you learn only on systems you are authorised to test.

## Status

Phase 1 (foundations) is complete and verified: the shop (products, search, login, orders), Docker containment, database seeding and the secure-mode switch. No vulnerabilities have been added yet. See [docs/DESIGN.md](docs/DESIGN.md) for the architecture, vulnerability catalogue, safety measures and evaluation plan.

## Quick start

With Docker (recommended):

```
docker compose up --build
```

Then open http://127.0.0.1:3000. To run with the fixes enabled: `SECURE_MODE=true docker compose up --build`.

Without Docker (Node 20 or later):

```
npm install
npm start
```

Other commands: `npm test` runs the tests, and `npm run reset` rebuilds the database from seed data.

## Test accounts

| Username | Password | Role |
|---|---|---|
| alice | alice-demo-pw | customer |
| bob | bob-demo-pw | customer |
