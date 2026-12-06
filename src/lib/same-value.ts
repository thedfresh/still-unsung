/**
 * JSON text with the keys of every object in sorted order. Postgres `jsonb` stores object keys in
 * its own order, and two builders list the same fields in different orders, so equal values must
 * compare equal whatever order built them. An undefined value reads as null.
 */
export function canonical(value: unknown): string {
  return JSON.stringify(value ?? null, (_key, v: unknown) => {
    if (v === null || typeof v !== "object" || Array.isArray(v)) return v;
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  });
}

/** Whether two values are equal by `canonical`. */
export const same = (a: unknown, b: unknown): boolean => canonical(a) === canonical(b);
