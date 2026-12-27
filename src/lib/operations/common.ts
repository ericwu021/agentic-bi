import { z } from 'zod';
import { Problem } from '../problem';
import { shift } from '../catalog';

export const roster = [
  { name: 'Alex Rivera', role: 'Growth' },
  { name: 'Maya Brooks', role: 'Field sales' },
  { name: 'Jordan Bell', role: 'Supply' },
  { name: 'Noor Patel', role: 'Finance' },
  { name: 'Robin Chen', role: 'Analytics' },
  { name: 'Sam Lee', role: 'Field sales' },
  { name: 'Kai Morgan', role: 'Field sales' },
  { name: 'Jamie Park', role: 'Field sales' },
];
export const reps = [roster[1].name, roster[5].name, roster[6].name, roster[7].name];
export const identity = (name: string) => roster.find((p) => p.name === name)?.role ?? 'Member';
export const shortText = z.string().trim().min(1).max(160);
export const paragraph = z.string().trim().min(1).max(8000);
export const reference = z.string().trim().min(1).max(128);
export const daySchema = z.iso.date();
export type Actor = { name: string; role: string };
export type Clock = { today: string; at: string; actor: string; uid: () => string };
export function clock(actor: string, now = new Date()): Clock {
  // A shared business date keeps vote windows and daily activities aligned across clients.
  return {
    today: new Date(now.getTime() + 8 * 3600_000).toISOString().slice(0, 10),
    at: now.toISOString(),
    actor,
    uid: () => crypto.randomUUID(),
  };
}
export function requireThat(test: unknown, message: string, status = 422): asserts test {
  if (!test) throw new Problem(status, message);
}
export function lookup<T extends { id: string }>(list: T[], id: string) {
  const match = list.find((r) => r.id === id);
  requireThat(match, 'This record is no longer available.', 404);
  return match;
}
export const only = (xs: string[]) =>
  Array.from(new Set(xs.filter(Boolean))).sort((a, b) => a.localeCompare(b, 'en'));
export const ratio = (n: number, d: number) => (d > 0 ? n / d : null);
export const money = (v: number | null, precision = 0) =>
  v == null
    ? '—'
    : v.toLocaleString('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: precision,
        maximumFractionDigits: precision,
      });
export const pct = (v: number | null, precision = 1) =>
  v == null ? '—' : (100 * v).toFixed(precision) + '%';
export const num = (v: number | null) =>
  v == null ? '—' : v.toLocaleString('en-US', { maximumFractionDigits: 1 });
export const isoMonth = (d: string) => d.slice(0, 7);
export const dateLabel = (d: string, withYear = false) =>
  new Date(d.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: withYear ? 'numeric' : undefined,
    timeZone: 'UTC',
  });
export const monthLabel = (m: string) =>
  new Date(m + '-01T00:00:00Z').toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
export const total = <T>(rows: T[], get: (r: T) => number) => rows.reduce((s, r) => s + get(r), 0);
export function group<T>(rows: T[], key: (v: T) => string) {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const k = key(row);
    const bucket = map.get(k);
    if (bucket) bucket.push(row);
    else map.set(k, [row]);
  }
  return [...map.entries()];
}
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
export const stamped = (day: string, offset = 0) => shift(day, offset) + 'T04:00:00.000Z';
export const docFile = z.strictObject({ name: shortText, text: z.string().min(1).max(40000) });
export type DocFile = z.infer<typeof docFile>;
export type Post = {
  id: string;
  author: string;
  at: string;
  body: string;
  parent?: string;
  edited?: string;
  deleted?: boolean;
  file?: DocFile;
};
export const commentForm = z.strictObject({
  body: paragraph,
  parent: reference.optional(),
  file: docFile.optional(),
});
export function addReply(posts: Post[], m: z.infer<typeof commentForm>, c: Clock, assistant?: string) {
  if (m.parent) lookup(posts, m.parent);
  const id = c.uid();
  posts.push({ id, ...m, at: c.at, author: c.actor });
  if (assistant && /@SI\b/i.test(m.body))
    posts.push({ id: c.uid(), author: 'SI', parent: id, at: c.at, body: assistant });
  return id;
}
