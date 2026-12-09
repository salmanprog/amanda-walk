/**
 * Simple in-memory sliding-window rate limiter for auth endpoints.
 * Suitable for a single Node process (PM2 cluster would need Redis).
 */

type Bucket = { timestamps: number[] };

const buckets = new Map<string, Bucket>();

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
};

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  const bucket = buckets.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => now - t < windowMs);

  if (bucket.timestamps.length >= limit) {
    buckets.set(key, bucket);
    const oldest = bucket.timestamps[0] ?? now;
    return {
      allowed: false,
      remaining: 0,
      retryAfterMs: Math.max(0, windowMs - (now - oldest)),
    };
  }

  bucket.timestamps.push(now);
  buckets.set(key, bucket);
  return {
    allowed: true,
    remaining: Math.max(0, limit - bucket.timestamps.length),
    retryAfterMs: 0,
  };
}

function isTrustedProxyEnabled(): boolean {
  const flag = (process.env.TRUST_PROXY || "").trim().toLowerCase();
  return flag === "1" || flag === "true" || flag === "yes";
}

/**
 * Resolve client IP for rate limiting.
 *
 * Security: never trust client-supplied X-Forwarded-For unless TRUST_PROXY=true
 * AND we only accept X-Real-IP (set by Nginx from $remote_addr). Spoofed
 * X-Forwarded-For first-hop values are ignored.
 */
export function clientIpFromRequest(request: Request): string {
  if (isTrustedProxyEnabled()) {
    const realIp = request.headers.get("x-real-ip")?.trim();
    if (realIp && /^[\w.:]+$/.test(realIp)) {
      return realIp;
    }
    // Fall through to unknown rather than trusting spoofable XFF
    return "unknown";
  }

  // Direct / local connections: do not honor forwarded headers at all
  return "direct";
}

/** Default login limits: per trusted IP + per email. */
export function checkLoginRateLimit(
  request: Request,
  email?: string | null
): RateLimitResult {
  const ip = clientIpFromRequest(request);
  const ipResult = checkRateLimit(`login:ip:${ip}`, 20, 15 * 60 * 1000);
  if (!ipResult.allowed) return ipResult;

  if (email && typeof email === "string" && email.trim()) {
    const emailKey = email.trim().toLowerCase();
    return checkRateLimit(`login:email:${emailKey}`, 10, 15 * 60 * 1000);
  }
  return ipResult;
}
