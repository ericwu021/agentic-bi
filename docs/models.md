# Connect a model

The default local mode recognizes supported metric names and questions about comparisons, rankings, daily peaks, growth and replenishment. It can run without a model. A question it cannot interpret produces a clarification. Each question starts from the current report and filters.

For open-ended questions, use a Chat Completions endpoint with streamed responses and function calling. Set the full URL and a model name in `.env.local`. This loopback example assumes the operator already runs a compatible service there.

```dotenv
BI_MODEL_URL=http://127.0.0.1:8080/v1/chat/completions
BI_MODEL_NAME=default_model
BI_MODEL_KEY=
```

Use HTTPS for an external endpoint. If required, supply the server credential through `BI_MODEL_KEY`. Credentials in URLs, query strings and redirects are rejected. Restart the server, open **Ask** and select **Configured model**. The starting example and suggested questions use local tools. Type and submit your own question to invoke the configured provider.

```sh
npm run ask -- business --model "Which category gained the most revenue?"
```

## What a response means

1. The server checks report access, window and filters. Names in the question can narrow the active selection. A conflicting filter prompts a reset.
2. For supported questions the framework computes the answer directly. The model receives those tool results and may suggest a qualitative follow-up. Numerical prose from the model is discarded on this path. If generation is interrupted, the UI identifies the local calculation.
3. For other questions the model can select additional tools for that report. The answer is marked as model-generated. Inspect the tool results for evidence. An available source does not establish that a model interpreted it correctly.
4. A run is limited to six model rounds, ten additional tool calls and a 75-second deadline. The bridge validates arguments before dispatch. The [result fitter](../src/lib/tools/toolResultFit.ts) shortens large arrays and records coverage. The most recent tool batch stays intact during context compaction.

Planning suggestions, work order forecasts, progress checks and `@SI` replies in the workflows use local rules. Configure a model for analytical questions in **Ask**. The endpoint receives questions, scope metadata, tool schemas and relevant results. Costs and retention depend on the provider. The browser demo never connects to a model. The server does not automatically send notebook discussions or the browser's CSV checker contents to the endpoint.
