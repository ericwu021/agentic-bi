import { labels, type Dimension, type Scope } from '../catalog';
import type { Source } from '../data/source';
import { validateScope } from '../data/board';
import { Problem } from '../problem';

/** Explicit names can narrow a view. Never silently switch an existing filter to a different value. */
export function questionScope(data: Source, active: Scope, question: string): Scope {
  const scope = validateScope(data, active);
  const text =
    ' ' +
    question
      .toLowerCase()
      .replace(/[^\p{Letter}\p{Number}']+/gu, ' ')
      .trim() +
    ' ';
  const period = text.match(/\b(?:last|past)\s+(\d+)\s+days?\b/);
  if (period) {
    const days = data.days.find((n) => n === Number(period[1]));
    if (!days) throw new Problem(422, 'Choose a supported period of ' + data.days.join(', ') + ' days.');
    scope.days = days;
  }
  const selected = (d: Dimension) =>
    data.options[d].filter((label) => {
      const term = label
        .toLowerCase()
        .replace(/[^\p{Letter}\p{Number}']+/gu, ' ')
        .trim();
      return term.length > 2 && text.includes(' ' + term + ' ');
    });
  for (const d of ['location', 'region', 'product', 'category', 'channel'] as const) {
    if (d === 'region' && scope.filters.location) continue;
    const matches = selected(d);
    if (matches.length > 1)
      throw new Problem(422, 'Select one ' + labels[d].toLowerCase() + ' or compare the whole group.');
    const value = matches[0];
    if (!value) continue;
    if (scope.filters[d] && scope.filters[d] !== value)
      throw new Problem(
        422,
        'Clear the ' + labels[d].toLowerCase() + ' filter to ask about another selection.',
      );
    scope.filters[d] = value;
  }
  return validateScope(data, scope);
}
