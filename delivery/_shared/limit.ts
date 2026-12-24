/**
 * A light cap on how often one network address can call a function, for calls that cost nothing much on their own.
 * Counts live in memory only, so no address is ever stored; each copy of the function counts for itself.
 * Limits that guard money or email are counted in the database instead (see match/index.ts).
 */
export function limiter(max: number, windowMs = 60_000) {
  let seen = new Map<string, number>(), until = 0;
  return (req: Request, now = Date.now()): boolean => {
    if (now >= until) { seen = new Map(); until = now + windowMs; }
    // Supabase writes this header itself, so a caller can't fake the address.
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
    const n = (seen.get(ip) ?? 0) + 1;
    seen.set(ip, n);
    return n <= max;
  };
}
