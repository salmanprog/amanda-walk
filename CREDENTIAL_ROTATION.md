# CREDENTIAL_ROTATION.md — Amanda Walk

**Rotate every credential that may have been exposed during the VPS compromise.**  
React2Shell advisories explicitly recommend rotating secrets after unpatched exposure.

Never paste real secrets into Git, tickets, or chat.

## Priority order

1. SSH host keys / user SSH keys  
2. MySQL passwords  
3. JWT secret (invalidates sessions)  
4. Stripe secret + publishable + webhook secrets  
5. Any SMTP / GitHub / cloud tokens  
6. Application API tokens stored in DB  

## MySQL

1. Create a new strong password for `amanda_app@127.0.0.1`.
2. Update `/etc/amanda-walk/amanda-walk.env` `DATABASE_URL`.
3. Restart PM2.
4. Drop old compromised users/passwords.
5. Confirm app DB connectivity.

## JWT secret

1. Generate a new secret (example):

```bash
openssl rand -base64 48
```

2. Set `JWT_SECRET` in the env file (32+ characters; not `supersecret` / previous defaults).
3. Restart the app.
4. **Effect:** Existing JWT/session cookies and stored API tokens signed with the old secret become invalid.
5. Users/employees/admins must log in again.
6. Optionally delete rows in the API token table so old bearer tokens cannot be replayed even if still present.

## Session / API token invalidation

After JWT rotation:

```sql
-- Example only — adjust table/column names to your schema
-- DELETE FROM user_api_tokens;
```

Or invalidate via admin tooling if available.

## Stripe

1. In Stripe Dashboard, roll/reveal new **secret** and **publishable** keys (use test keys for staging).
2. Update `STRIPE_SECRET_KEY` and `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`.
3. Recreate webhook endpoint pointing at `https://YOUR_DOMAIN/...` and set `STRIPE_WEBHOOK_SECRET`.
4. Disable/delete old keys after cutover.
5. Verify PaymentIntent creation with a **test** card only (`4242…`).

## SSH

1. Generate new key pairs for operators.
2. Replace `authorized_keys` on the clean server.
3. Disable password SSH auth.
4. Revoke old keys from the compromised host (after isolation).

## GitHub / CI tokens

1. Revoke PATs and deploy keys that may have touched the compromised host.
2. Create new fine-grained tokens with least privilege.
3. Update CI secrets.

## SMTP / other integrations

Rotate any mail, SMS, analytics, or storage credentials present in old `.env` files.

## Post-rotation checklist

- [ ] App starts with new env  
- [ ] Admin login works  
- [ ] Customer login works  
- [ ] Mobile auth works (new tokens issued)  
- [ ] Stripe test payment works  
- [ ] No old secrets remain in backups that are internet-accessible  
- [ ] `.env` permissions remain `640` root:amanda-app  
