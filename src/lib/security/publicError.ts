/**
 * Map internal errors to client-safe messages (no stack, no secrets).
 */
export function publicErrorMessage(
  error: unknown,
  fallback = "Internal Server Error"
): string {
  if (process.env.NODE_ENV !== "production" && error instanceof Error) {
    // Dev only: still avoid dumping env/secrets
    const msg = error.message || fallback;
    if (/JWT_SECRET|DATABASE_URL|STRIPE|password|secret/i.test(msg)) {
      return fallback;
    }
    return msg;
  }
  return fallback;
}
