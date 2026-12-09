/**
 * Lightweight security regression smoke checks (run with: npx tsx tests/security/smoke.security.test.ts)
 * These do not hit a live database or production.
 */

import assert from "node:assert/strict";
import {
  assertUploadSize,
  buildSafeUploadFileName,
  detectImageSignature,
} from "../../src/lib/security/safeUpload";
import { getMaliciousPathBlockReason } from "../../src/lib/security/maliciousPathGuard";
import { publicErrorMessage } from "../../src/lib/security/publicError";
import {
  checkRateLimit,
  clientIpFromRequest,
} from "../../src/lib/security/rateLimit";

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (e) {
    console.error(`FAIL: ${name}`);
    throw e;
  }
}

test("blocks malware probe paths", () => {
  assert.ok(getMaliciousPathBlockReason("/xmrig/config.json"));
  assert.ok(getMaliciousPathBlockReason("/.env"));
  assert.ok(getMaliciousPathBlockReason("/kworker-helper"));
  assert.equal(getMaliciousPathBlockReason("/admin/dashboard"), null);
});

test("rejects path traversal upload names", () => {
  assert.equal(buildSafeUploadFileName("../../etc/passwd"), null);
  assert.equal(buildSafeUploadFileName("shell.php"), null);
  assert.ok(buildSafeUploadFileName("photo.JPG", "image/jpeg")?.endsWith(".jpg"));
});

test("detects real image signatures and rejects spoofed content", () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const png = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x00,
  ]);
  const fakePhp = Buffer.from("<?php system($_GET['c']); ?>");
  assert.equal(detectImageSignature(jpeg), "jpeg");
  assert.equal(detectImageSignature(png), "png");
  assert.equal(detectImageSignature(fakePhp), null);
});

test("enforces upload size", () => {
  assert.equal(assertUploadSize(0), false);
  assert.equal(assertUploadSize(1024), true);
  assert.equal(assertUploadSize(6 * 1024 * 1024), false);
});

test("publicErrorMessage always returns fallback for secret-like errors when production", () => {
  const msg = publicErrorMessage(
    new Error("something went wrong"),
    "Internal Server Error"
  );
  assert.ok(typeof msg === "string" && msg.length > 0);
  assert.equal(
    /JWT_SECRET|STRIPE_SECRET|DATABASE_URL/i.test(msg),
    false
  );
});

test("rate limiter blocks after window exceeded", () => {
  const key = `smoke-${Date.now()}`;
  for (let i = 0; i < 3; i++) {
    assert.equal(checkRateLimit(key, 3, 60_000).allowed, true);
  }
  assert.equal(checkRateLimit(key, 3, 60_000).allowed, false);
});

test("rate limit ignores spoofable X-Forwarded-For without TRUST_PROXY", () => {
  delete process.env.TRUST_PROXY;
  const req = new Request("http://localhost/api/users/login", {
    headers: { "x-forwarded-for": "1.2.3.4", "x-real-ip": "9.9.9.9" },
  });
  assert.equal(clientIpFromRequest(req), "direct");
});

test("rate limit uses X-Real-IP only when TRUST_PROXY enabled", () => {
  process.env.TRUST_PROXY = "true";
  const req = new Request("http://localhost/api/users/login", {
    headers: { "x-forwarded-for": "1.2.3.4", "x-real-ip": "10.0.0.5" },
  });
  assert.equal(clientIpFromRequest(req), "10.0.0.5");
  delete process.env.TRUST_PROXY;
});

console.log("Security smoke tests completed.");
