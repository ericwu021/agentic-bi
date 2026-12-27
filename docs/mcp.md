# Use the MCP server

The local service uses the [official TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk). It registers the same tools used by the analysis assistant.

## Connect over stdio

After `npm ci`, configure your MCP client with the command below. Replace the path with the absolute path of your checkout. `--silent` keeps npm progress messages out of the protocol stream.

```json
{
  "mcpServers": {
    "agentic-bi": {
      "command": "npm",
      "args": ["--prefix", "/absolute/path/to/agentic-bi", "run", "--silent", "mcp"]
    }
  }
}
```

Restart the client after changing settings. Run the local [client test](../tests/mcp.test.ts) with `node --import tsx --test tests/mcp.test.ts` to check discovery and a metric call without an external AI provider.

## Check a result

Ask your client to call `summarize_business` with this object.

```json
{"days":28,"filters":{}}
```

In the bundled data, `current.revenue` is `967947.42`. Next, call `rank_business`.

```json
{"days":28,"filters":{},"metric":"revenue","by":"category","sort":"change","limit":3}
```

The first segment is Packs. Call `explain_growth` with the original scope to see the price and volume decomposition. Every enabled report exposes comparison, daily trend and segment ranking tools plus a review prompt. Overview and Replenishment each add one specialist tool. With all seven enabled there are 23 tools and seven prompts. These tools operate on report observations. The MCP server cannot read project discussions, inspect attachments, vote, create execution plans or change work orders.

## Limit access

`BI_REPORTS` controls the web workspace. `BI_MCP_REPORTS` narrows that list further and cannot expand it. Use a comma-separated list of report IDs, or `none` to suppress all tools. An empty MCP grant includes the synthetic reports by default. When `BI_DATA_FILE` is set, the default is no MCP reports. For example, to enable only Overview for a local CSV, set `BI_MCP_REPORTS=business`.

## Optional loopback HTTP

The endpoint is disabled by default. Set `BI_MCP_TOKEN` to a fresh, random secret of at least 32 characters on the server, enable the desired reports and restart. Use the client's secure credential store to send an Authorization header with the Bearer scheme to `http://127.0.0.1:3000/api/mcp`. Keep the token out of URLs and checked-in client files.

The transport uses stateless POST requests with JSON responses. GET streams and server-initiated notifications are unavailable. This is a local service token. Review [deployment boundaries](../SECURITY.md) before considering network access.
