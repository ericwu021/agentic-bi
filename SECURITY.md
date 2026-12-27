# Security policy

Report security issues through [private vulnerability reporting](https://github.com/ericwu021/agentic-bi/security/advisories/new). Include a minimal reproduction, affected version, impact and any mitigation you have tested. Use invented inputs. Keep tokens, personal records, internal URLs and private exports out of reports.

Security fixes target the latest release and the main branch.

## Trust boundaries

- **Public demo.** The browser generates a fixed synthetic dataset. Saved notes use browser storage on the site origin. Other pages on that origin may share storage. Use only fictional notes. The CSV checker handles small files in the current tab.
- **Local server.** The application binds to the loopback interface. It checks host and origin on API requests. All clients with access to this local service share one workspace and notebook. Local applications can also make requests. Use it on a trusted workstation.
- **Data.** Only the server operator chooses the input file. The SQL adapter validates the column list and binds filter values. No tool accepts free-form SQL. The server policy limits report access. Dimension labels are workspace metadata and may be visible across reports. There is no row-level isolation.
- **MCP.** A stdio client runs with its process permissions. The HTTP endpoint is off without a server-configured bearer token of at least 32 characters. This single local token has no automatic expiry. Restart with a new value to rotate it. Limit report grants independently. An MCP client may send returned data to its own model provider.
- **Models.** Selecting a configured model sends the question, scoped observations and tool results to its endpoint. Only configure a trusted endpoint. Review data handling and cost before enabling it. Model text can be wrong. Treat it as untrusted, including instructions derived from data labels.
- **Persistence.** Saved answers and comments are plain data in SQLite or browser storage. Changing the input snapshot hides older notes from the active view, but does not erase them. Exports include the question, evidence and comments. Protect the storage location, downloads and backups.

## Deploying for a team

Add identity verification, per-user authorization for reads and writes, tenant and row controls, TLS, request limits, monitoring, retention rules and an appropriate MCP authorization scheme before exposing a service to other users. Block direct access to the local server. Test both allowed and denied paths, including downloads and notebook access.

Keep credentials outside Git. If a secret is committed, revoke or rotate it first, review access logs and follow [GitHub's remediation guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository).
