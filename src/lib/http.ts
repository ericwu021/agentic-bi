import { timingSafeEqual } from 'node:crypto';
import { Problem, publicError } from './problem';
/** This starter is loopback-only. Keep the origin check even on requests with a valid token. */
export function guard(req: Request) {
  const host = req.headers.get('host')?.toLowerCase();
  if (!host || !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?$/.test(host))
    throw new Problem(403, 'Loopback requests only.');
  const origin = req.headers.get('origin');
  if (
    (origin !== null && origin !== 'http://' + host && origin !== 'https://' + host) ||
    req.headers.get('sec-fetch-site') === 'cross-site'
  )
    throw new Problem(403, 'Cross-origin request denied.');
}
export function requireToken(req: Request) {
  const value = process.env.BI_MCP_TOKEN;
  if (!value || value.length < 32) throw new Problem(404, 'HTTP tools are disabled.');
  const a = Buffer.from(req.headers.get('authorization') ?? ''),
    b = Buffer.from('Bearer ' + value);
  if (a.length !== b.length || !timingSafeEqual(a, b))
    throw new Problem(401, 'Missing or invalid MCP token.');
}
export async function jsonBody(req: Request, max = 16384): Promise<unknown> {
  if (req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
    throw new Problem(415, 'Use JSON.');
  const stream = req.body?.getReader();
  if (!stream) throw new Problem(400, 'A JSON body is required.');
  let length = 0;
  const chunks: Uint8Array[] = [];
  for (;;) {
    const { value, done } = await stream.read();
    if (done) break;
    length += value.length;
    if (length > max) {
      await stream.cancel();
      throw new Problem(413, 'Request too large.');
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new Problem(400, 'Invalid JSON.');
  }
}
export const noStore = { 'Cache-Control': 'private, no-store' };
export async function handle(req: Request, fn: () => Promise<unknown>) {
  try {
    guard(req);
    const result = await fn();
    if (result instanceof Response) return result;
    return Response.json(result, { headers: noStore });
  } catch (e) {
    const err = publicError(e);
    return Response.json({ error: err.message }, { status: err.status, headers: noStore });
  }
}
