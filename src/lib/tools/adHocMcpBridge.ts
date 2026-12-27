import { z } from 'zod';
import { Problem } from '../problem';
import { fitToolResult } from './toolResultFit';
import type { Tool, Evidence } from './registry';

function toParameters(schema: z.ZodObject) {
  const parameters = z.toJSONSchema(schema, { io: 'input' }) as Record<string, unknown>;
  delete parameters.$schema;
  return parameters;
}
/** The agent sees only its caller's tools. Recheck every call even if discovery was filtered. */
export function buildMcpBridge(tools: Tool[]) {
  const byName = new Map(tools.map((t) => [t.name, t]));
  if (byName.size !== tools.length) throw new Error('Duplicate tool name');
  return {
    definitions: tools.map((t) => ({
      type: 'function' as const,
      function: { name: t.name, description: t.description, parameters: toParameters(t.schema) },
    })),
    has: (name: string) => byName.has(name),
    async call(name: string, args: Record<string, unknown>): Promise<Evidence> {
      const tool = byName.get(name);
      if (!tool) throw new Problem(403, 'Tool unavailable for this report.');
      let parsed = tool.schema.safeParse(args);
      // Some models stringify a number, array or object. Retry once with the same strict schema.
      if (!parsed.success && args && typeof args === 'object' && !Array.isArray(args)) {
        const coerced: Record<string, unknown> = Object.create(null);
        for (const [k, v] of Object.entries(args)) {
          if (
            typeof v === 'string' &&
            /^\s*(\[[\s\S]*\]|\{[\s\S]*\}|-?\d+(\.\d+)?|true|false)\s*$/.test(v)
          ) {
            try {
              coerced[k] = JSON.parse(v);
              continue;
            } catch {
              /* Keep the original for validation. */
            }
          }
          coerced[k] = v;
        }
        const retry = tool.schema.safeParse(coerced);
        if (retry.success) parsed = retry;
      }
      if (!parsed.success) throw new Problem(400, 'Invalid arguments for the selected tool.');
      const output = await tool.run(parsed.data);
      return { tool: name, input: parsed.data, output };
    },
  };
}
export type Bridge = ReturnType<typeof buildMcpBridge>;
export function evidenceText(e: Evidence) {
  return fitToolResult(JSON.stringify(e.output), { max: 18000 });
}
