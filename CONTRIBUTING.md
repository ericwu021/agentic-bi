# Contributing to Agentic BI Framework

Start with a decision someone needs to make. Show a small input, the question, the expected result and a way to check it. The [live demo](https://ericwu021.github.io/agentic-bi/) is the easiest way to reproduce a report issue.

## A useful first change

- **Analytics** — Add a test in [analytics.test.ts](tests/analytics.test.ts) for a metric that can be misunderstood. Try a missing prior period or a denominator of zero.
- **Data engineering** — Implement the [source interface](src/lib/data/source.ts) against a synthetic table. Run the [parity checks](tests/parity.test.ts) against the same rows.
- **Agent behavior** — Add a question to [agent.test.ts](tests/agent.test.ts) that should trigger clarification, a bounded tool call or an explicit refusal to use an unavailable report.
- **Workflows** — Use a fictional case to [test a state change](tests/operations.test.ts). Check data scope, the actor, what gets saved and how the user recovers from a conflict. Try the [browser journey](tests/operations-ui.spec.ts) and [Project Mgt tests](tests/q-workflows.spec.ts).
- **Product design** — Reproduce an interaction with the keyboard and a narrow viewport. Add a [browser test](tests/workspace.spec.ts) that demonstrates recovery.

For a new connector or a change to the data contract, [open a proposal](https://github.com/ericwu021/agentic-bi/issues/new/choose) before writing a large patch. Small fixes can go straight to a pull request.

## Development

Use Node.js 26 and npm. Work from a fork on a short-lived branch.

```sh
npm ci
npm run dev
```

Before opening a pull request, run the checks relevant to the change. Browser tests use the production build and a separate temporary notebook.

```sh
npm run format
npm run check
npm test
npm run data:check
npm run build
npm run build:demo
npx playwright install chromium
npm run test:e2e
TEST_DEMO=1 npm run test:e2e
```

The last command uses POSIX shell syntax. In PowerShell set `$env:TEST_DEMO="1"` before running `npm run test:e2e`. Run tests with the synthetic dataset. The browser suite manages its own loopback server. If port `4173` or `4174` is in use, choose a free port with `TEST_PORT=43783 npm run test:e2e` or `TEST_DEMO=1 TEST_PORT=43784 npm run test:e2e`.

## Review principles

1. Preserve the observation grain. Ratios use aggregated numerators and denominators.
2. Keep access decisions on the server. Treat model output, user labels and attachments as untrusted input.
3. Include the scope, source and comparison period in every new analytical tool.
4. Keep the static demo independent of personal files, credentials and model services.
5. Use invented records in code, screenshots, logs and issue discussions. Follow the [security policy](SECURITY.md) for sensitive findings.

By submitting a contribution you agree to license it under the [Apache License 2.0](LICENSE). Keep discussion constructive and specific. Maintainers may ask for a smaller reproduction or a narrower change before merging.
