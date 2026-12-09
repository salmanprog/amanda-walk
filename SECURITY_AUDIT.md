# SECURITY_AUDIT.md — Amanda Walk

**Branch:** `security/react2shell-remediation`  
**Date:** 2026-12-09 (final pre-production verification)  
**Application:** amanda-walk `2.0.2`

## Executive summary

The production VPS showed evidence of remote code execution (RCE), cryptocurrency mining, and root-level persistence. The local application was running a vulnerable Next.js canary (`16.0.2-canary.5`) with React `19.0.0`, which is in the affected range for **React2Shell** (CVE-2025-55182 / CVE-2025-66478).

This remediation upgrades the framework to patched releases, hardens authentication/uploads/headers/deployment configuration, and documents mandatory credential rotation. **Patching the app does not prove the production VPS is clean** — redeploy only to a verified-clean server.

## Original vulnerabilities

| ID | Component | Severity | Notes |
|----|-----------|----------|-------|
| CVE-2025-55182 | React Server Components | Critical (CVSS 10.0) | Upstream RCE in RSC Flight protocol |
| CVE-2025-66478 | Next.js App Router | Critical | Downstream impact of React2Shell |
| CVE-2025-55184 / CVE-2025-67779 | React/Next RSC DoS | High | Follow-on DoS after React2Shell research |
| CVE-2025-55183 | React/Next RSC | Medium | Server Function source disclosure |

### Official advisory references

- https://nextjs.org/blog/CVE-2025-66478
- https://nextjs.org/blog/security-update-2025-12-11
- https://react.dev/blog/2025/12/03/critical-security-vulnerability-in-react-server-components
- https://vercel.com/kb/bulletin/react2shell
- https://vercel.com/kb/bulletin/security-bulletin-cve-2025-55184-and-cve-2025-55183

## Affected → patched dependency versions

| Package | Before | After |
|---------|--------|-------|
| `next` | `^16.0.2-canary.5` | `16.5.1` (exact) |
| `react` | `^19.0.0` | `19.2.9` (exact) |
| `react-dom` | `^19.0.0` | `19.2.9` (exact) |
| `eslint-config-next` | `15.1.3` | `16.5.1` (exact) |

**Framework advisory verification (final):**

- Next.js `16.5.1` is **later than** the React2Shell fix line (`16.0.7` / `16.0.10`) and the Dec 11, 2025 follow-on patches for CVE-2025-55184 / CVE-2025-55183 / CVE-2025-67779 on the 16.0.x line. Installed `16.5.1` matches the current npm `next` latest at verification time.
- React `19.2.9` is the recommended current 19.2-line release that includes CVE-2025-55182 fixes (first fixed in 19.2.1) and subsequent RSC hardening. Registry also publishes `19.3.1`; staying on `19.2.9` avoids an unnecessary major-line jump while remaining patched.

Overrides verified on npm registry: `cross-spawn@7.1.2`, `jws@3.2.3`, `nanoid@3.3.20`, `lodash@4.18.1`.

## Remaining npm audit findings — investigation

At the start of final verification, `npm audit --omit=dev` reported **7** issues (6 high + 1 critical). Investigation and disposition:

| # | Package | Severity | CVE / GHSA | Production exploitability | Fix | Disposition |
|---|---------|----------|------------|---------------------------|-----|-------------|
| 1 | `swiper` `11.2.x` | **Critical** | GHSA-hmx5-qpq5-p643 (prototype pollution) | **None in this app** — no TS/JS import of `swiper`; only unused CSS class names | Major bump to `14.5.0` or remove | **Removed unused dependency** |
| 2 | `zod` (via `@shadcn/ui`) | High | GHSA-mrhx-c7xc-m3w5 | **None** — `@shadcn/ui` is a CLI scaffold package; UI uses local `@/components/ui` | No compatible fix under `@shadcn/ui` | **Removed unused `@shadcn/ui`** |
| 3 | `@shadcn/ui` | High | (pulls vulnerable `zod`) | **None** — unused at runtime | Remove | **Removed** |
| 4 | `deepmerge-ts` `<8` | High | CVE-2026-40345 / GHSA-ggr8-5vv4-36mx | **Low** — transitive via Prisma CLI/`@prisma/config`; requires recursive object graphs (not plain JSON). Not on a public request path in app code | Force Prisma 7 | **Accepted risk** (Prisma 6 retained) |
| 5 | `effect` `<=3.22.0` | High | CVE-2026-121707 / GHSA-7589-6fvf-x4pw | **Low** — ReDoS in Effect Schema templates used by Prisma tooling, not Amanda Walk request handlers | Force Prisma 7 | **Accepted risk** |
| 6 | `@prisma/config` | High | (depends on #4/#5) | Same as Prisma tooling | Prisma 7 | **Accepted risk** |
| 7 | `prisma` | High | (depends on #4/#5) | CLI/config-time; keep Prisma 6 for schema stability | Prisma 7 | **Accepted risk** |

**After safe remediation:** `npm audit --omit=dev` → **4 high** (Prisma `deepmerge-ts` / `effect` chain only). No critical. `npm audit fix --force` was **not** used.

## Suspicious / malware indicator scan

Searched application source for:

- `child_process`, `exec`, `execSync`, `spawn`, `eval`, `Function(`
- Infection indicators: `kworker-helper`, `kworker-cpuhp`, `.guard.sh`, `.clean.sh`, `catbox.moe`, `cetyuf.bin`, `pakchoi`, `RCE_OUT`, `/var/tmp/`, `/dev/shm/`

**Result:** No matches in application TypeScript/JavaScript source. No malware binaries under `public/`.

**Interpretation:** Prior compromise was consistent with **framework RCE (React2Shell)** leading to host-level persistence, not committed malware in this repository.

## Application security issues found and fixed

| Severity | Issue | Fix |
|----------|-------|-----|
| Critical | Vulnerable Next canary / React 19.0.0 (RCE) | Upgrade to Next `16.5.1` + React `19.2.9` |
| High | Hardcoded JWT fallback `supersecret` | Require `JWT_SECRET`; algorithms restricted to HS256 |
| High | JWT verify without algorithm allow-list | `jose` / `jsonwebtoken` enforce `HS256` only |
| High | Stripe invoice paid without PaymentIntent verification | Server retrieves PI; checks `succeeded`, metadata invoice/user, amount, idempotency |
| High | Profile `beforeShow` ownership check commented out (IDOR) | Re-enabled ownership enforcement |
| Medium | Upload filenames path tricks; MIME-only checks | `saveSafeUploadedImage` + **magic-byte** signature detection |
| Medium | API errors returned raw `error.message` | `publicErrorMessage` + sanitized catch blocks |
| Medium | Employee list/show leaked `apiTokens` | Removed from `EmployeeResource` |
| Medium | Login rate limit trusted client `X-Forwarded-For` | Only `X-Real-IP` when `TRUST_PROXY=true`; otherwise ignore forwarded headers |
| Medium | Incomplete proxy JWT coverage / wrong nginx auth paths | Expanded `proxy.ts`; nginx matches `/api/*/login` |
| Medium | Unused critical/high deps (`swiper`, `@shadcn/ui`) | Removed |
| Medium | Weak security headers | CSP / Permissions-Policy / HSTS (prod) / `poweredByHeader: false` |
| Low | Production start bound all interfaces | `127.0.0.1:1207` + PM2 `uid/gid: amanda-app` |

## Files modified or created (security remediation)

### Created

- `src/lib/env.ts`
- `src/lib/security/safeUpload.ts`
- `src/lib/security/publicError.ts`
- `src/lib/security/rateLimit.ts`
- `ecosystem.config.cjs`
- `deploy/nginx-amanda-walk.conf`
- `app/admin/default.tsx`
- `app/admin/login/page.tsx`
- `tests/security/smoke.security.test.ts`
- `SECURITY_AUDIT.md`, `SECURE_DEPLOYMENT.md`, `CREDENTIAL_ROTATION.md`, `SECURITY_TEST_REPORT.md`

### Updated (high signal)

- `package.json` / `package-lock.json` (framework upgrade; removed unused vulns)
- `next.config.ts`, `proxy.ts`, `src/middleware/jwtMiddleware.ts`
- `src/utils/jwt.ts`, `src/lib/auth.ts`, `src/lib/stripe.ts`
- `src/core/RestController.ts`, `src/core/Controller.ts`
- `src/controllers/UsersInvoiceController.ts`, `src/controllers/UsersController.ts`
- `src/resources/EmployeeResource.ts`
- All multipart upload API handlers under `app/api/**`
- Login routes with rate limiting

## Remaining risks

1. **Production VPS may still be compromised** — rebuild on a clean host.
2. **Prisma 6 transitive highs** (`deepmerge-ts` / `effect`) — deferred until Prisma 7 migration.
3. **No dedicated Stripe webhook route** — payment confirmation is PaymentIntent retrieve-on-invoice-PATCH (test-mode logic verified in code; live webhook not implemented).
4. **Login responses still return API tokens** (mobile/web auth contract). Rotate after redeploy.
5. **In-memory rate limits** are per process; Nginx edge limits remain required.
6. **Admin parallel routes** use `deprecated.looseRouteMatching`.

## Severity classification legend

- **Critical:** Remote code execution / full compromise
- **High:** Credential theft, auth bypass, serious integrity impact
- **Medium:** Hardening gaps that aid attackers
- **Low:** Defense-in-depth / configuration
