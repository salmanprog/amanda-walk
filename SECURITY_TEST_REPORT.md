# SECURITY_TEST_REPORT.md — Amanda Walk

**Branch:** `security/react2shell-remediation`  
**Date:** 2026-12-09 (final pre-production verification)  

## Build / tooling status

| Check | Result |
|-------|--------|
| `npm ci` (clean `node_modules`) | **PASS** — reproducible install from `package-lock.json` |
| `npx prisma generate` | **PASS** |
| `npm run typecheck` | **PASS** |
| `npm run build` (Next.js 16.5.1) | **PASS** |
| `npm audit --omit=dev` | **PASS with accepted residual risk** — 4 high (Prisma `deepmerge-ts`/`effect` chain only); 0 critical |
| `npx tsx tests/security/smoke.security.test.ts` | **PASS** (8 assertions) |
| Production credentials in Git | **PASS** — `.env` gitignored; not tracked; `.env.example` placeholders only |
| `package-lock.json` present | **PASS** (tracked in working tree; ensure it is committed with the branch) |

## Final verification checklist (items 1–17)

| # | Item | Result | Notes |
|---|------|--------|-------|
| 1 | Investigate all seven remaining npm audit vulnerabilities | **PASS** | Full table in `SECURITY_AUDIT.md` |
| 2 | Report severity, CVE, exploitability, fix for each | **PASS** | See audit section below |
| 3 | Resolve safely fixable critical/high vulns | **PASS** | Removed unused `swiper` + `@shadcn/ui`/`zod`. Prisma chain **not** force-upgraded |
| 4 | Verify Next 16.5.1 + React 19.2.9 vs official advisories | **PASS** | Covers CVE-2025-55182/66478 and Dec 11 follow-ons relative to 16.0.10+ line; React 19.2.9 is current patched 19.2 release |
| 5 | Verify dependency overrides on npm registry | **PASS** | `cross-spawn@7.1.2`, `jws@3.2.3`, `nanoid@3.3.20`, `lodash@4.18.1` all resolve |
| 6 | `package-lock.json` + reproducible `npm ci` | **PASS** | `npm ci` after deleting `node_modules` succeeded |
| 7 | Upload validation uses file signatures | **PASS** | `detectImageSignature` magic bytes required before write |
| 8 | API/server actions enforce authz + ownership | **PASS with residual notes** | Proxy JWT coverage expanded; invoice/profile ownership enforced; profile show IDOR re-enabled. Public catalog APIs intentionally open. Full automated IDOR suite **not** run |
| 9 | No secrets/tokens in logs or unauthorized responses | **PASS with residual notes** | Error sanitization + EmployeeResource token strip. Login still returns tokens by design. Static review — no live log scrape of prod |
| 10 | Stripe webhook signatures, amounts, idempotency (test mode) | **PASS (code) / NOT TESTED (live Stripe)** | Amounts server-side on PaymentIntent create; invoice PATCH verifies PI status/metadata/amount/idempotency. **No webhook route exists**; no live Stripe test transaction executed in this session |
| 11 | PM2 non-root + bind `127.0.0.1:1207` | **PASS (config)** | `ecosystem.config.cjs` sets `uid`/`gid` `amanda-app`, args `-H 127.0.0.1 -p 1207`. **Not executed** on a live host |
| 12 | Nginx preserves mobile APIs + Stripe webhooks | **PASS (config review)** | `/api/` proxied; login rate-limit paths corrected; webhook location reserved. **Not applied** to live Nginx |
| 13 | Rate limit cannot be bypassed via spoofed forwarded IPs | **PASS** | Ignores `X-Forwarded-For`; uses `X-Real-IP` only when `TRUST_PROXY=true`. Covered by smoke tests |
| 14 | typecheck, build, audit, security tests | **PASS** | All executed successfully |
| 15 | Functional regression testing | **NOT TESTED** (interactive UI/E2E) | See matrix below |
| 16 | Update SECURITY_AUDIT + SECURITY_TEST_REPORT | **PASS** | This file + audit updated |
| 17 | No production credentials committed | **PASS** | Confirmed `.env` ignored / not in `git ls-files` |

## Remaining audit detail (after remediation)

| Advisory | Severity | CVE | Affected | Production exploitability | Safe fix without `--force`? |
|----------|----------|-----|----------|---------------------------|-----------------------------|
| GHSA-ggr8-5vv4-36mx | High | CVE-2026-40345 | `deepmerge-ts` via Prisma 6 | Low (CLI/config; recursive graphs) | No — requires Prisma 7 |
| GHSA-7589-6fvf-x4pw | High | CVE-2026-121707 | `effect` via Prisma 6 | Low (Prisma tooling schemas) | No — requires Prisma 7 |

Previously reported critical `swiper` and high `@shadcn/ui`/`zod` were **eliminated** by removing unused packages.

## Security automated tests

| Test | Result |
|------|--------|
| Malware probe path blocking | **PASS** |
| Upload path-traversal / extension rejection | **PASS** |
| Image magic-byte detection / PHP spoof rejection | **PASS** |
| Upload size limit | **PASS** |
| `publicErrorMessage` secret scrubbing | **PASS** |
| Rate limiter window | **PASS** |
| Rate limit ignores spoofed XFF without TRUST_PROXY | **PASS** |
| Rate limit uses X-Real-IP with TRUST_PROXY | **PASS** |

## Functional regression testing

| Area | Status |
|------|--------|
| Homepage / public pages | **NOT TESTED** (interactive) |
| Admin dashboard UI | **NOT TESTED** |
| User registration / login / logout | **NOT TESTED** (rate-limit + auth code reviewed) |
| Password change | **NOT TESTED** |
| Customer / employee / pet management | **NOT TESTED** |
| Booking create/update / schedule slots | **NOT TESTED** |
| Stripe test PaymentIntent + card confirm | **NOT TESTED** (no live Stripe calls) |
| Stripe webhooks | **NOT TESTED** / **N/A** (no webhook handler in app) |
| Mobile API auth | **NOT TESTED** (JWT middleware returns JSON 401 for `/api/*`) |
| Image uploads across UI flows | **NOT TESTED** (handlers hardened; manual QA required) |
| Responsive layouts | **NOT TESTED** |
| Production `next start` under PM2 | **NOT TESTED** |

### What *was* verified in tooling

- Production **build compiles** all App Router routes.
- TypeScript project check passes.
- `npm ci` reproducible install.
- Framework versions: `next@16.5.1`, `react@19.2.9`, `react-dom@19.2.9`.
- Static malware keyword scan of source: **no matches**.

## Changes that may affect existing functionality

1. **Uploads** rejecting non-image binary content even if extension/MIME look valid (magic-byte check).
2. **Stripe invoice submit** requires a real succeeded PaymentIntent matching invoice/user/amount when `modeOfPayment=stripe`.
3. **User profile GET** no longer returns another user’s profile (ownership restored).
4. **API JWT failures** return JSON 401 instead of redirecting to `/admin/login`.
5. **Removed unused** `swiper` and `@shadcn/ui` packages (no app imports found).
6. **Login rate limiting** may return HTTP 429 under abuse.

## Remaining manual verification before cutover

1. Full UI regression on staging with a **copy** of production data.  
2. Stripe **test mode** end-to-end card payment through invoice flow.  
3. Confirm admin login + mobile Bearer auth after JWT secret rotation.  
4. Confirm image uploads for pets/employees/profiles still succeed with real JPEGs/PNGs.  
5. Host rebuild + credential rotation per `CREDENTIAL_ROTATION.md` / `SECURE_DEPLOYMENT.md`.  

## Honest limitations

- This report does **not** claim the production VPS is clean.  
- This report does **not** claim every API authorization path was re-proven with automated IDOR suites.  
- Prisma transitive highs remain until a controlled Prisma 7 upgrade.  
