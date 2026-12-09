/**
 * Server-side environment validation.
 * Never log or return actual secret values.
 */

function requireEnv(name: string): string {
  const value = process.env[name];
  if (value == null || String(value).trim() === "") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (secret == null || String(secret).trim() === "") {
    throw new Error("Missing required environment variable: JWT_SECRET");
  }
  // Never allow the old hardcoded insecure fallback
  if (secret === "supersecret") {
    throw new Error(
      "JWT_SECRET must be rotated away from the insecure default value"
    );
  }
  if (
    process.env.NODE_ENV === "production" &&
    (secret === "supersecretkey123" || secret.length < 32)
  ) {
    throw new Error(
      "JWT_SECRET is too weak for production; rotate to a long random secret"
    );
  }
  return secret;
}

export function getDatabaseUrl(): string {
  return requireEnv("DATABASE_URL");
}

export function getStripeSecretKey(): string {
  return requireEnv("STRIPE_SECRET_KEY");
}

export function getPublicAppUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL || "";
}

/** Safe summary for ops logs — never includes secret values. */
export function envPresenceReport(): Record<string, boolean> {
  return {
    DATABASE_URL: Boolean(process.env.DATABASE_URL),
    JWT_SECRET: Boolean(process.env.JWT_SECRET),
    STRIPE_SECRET_KEY: Boolean(process.env.STRIPE_SECRET_KEY),
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: Boolean(
      process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
    ),
    NEXT_PUBLIC_APP_URL: Boolean(process.env.NEXT_PUBLIC_APP_URL),
  };
}
