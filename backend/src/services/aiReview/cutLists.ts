/**
 * The most entries read from any list a model returns.
 *
 * The prompts ask for 15 findings, 12 code fixes and 8 alt texts at most, so
 * this only ever meets an answer that ignored them. zod 3 has no patch for
 * GHSA-mrhx-c7xc-m3w5 (memory exhaustion on an array with no length cap), so
 * the lists are cut before zod reads them.
 *
 * Cut here and not with z.array().max(): that refuses the whole answer, and
 * the first entries of a long one are as good as they ever were.
 */
export const AI_LIST_LIMIT = 60;

/** The same answer with each named list cut to the limit. Anything else in it,
 *  a list of the wrong type included, is left for the schema to judge. */
export function cutLists(input: unknown, keys: readonly string[]): unknown {
  if (typeof input !== "object" || input === null) return input;
  const out: Record<string, unknown> = { ...(input as Record<string, unknown>) };
  for (const key of keys) {
    const list = out[key];
    if (Array.isArray(list)) out[key] = list.slice(0, AI_LIST_LIMIT);
  }
  return out;
}
