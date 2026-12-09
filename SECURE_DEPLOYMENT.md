# SECURE_DEPLOYMENT.md — Amanda Walk

Deploy only to a **verified-clean** Ubuntu server. Do **not** reuse the previously compromised VPS without a full OS reinstall.

Preserve production port **1207** behind Nginx; never expose it publicly.

## 1. Clean Ubuntu server preparation

```bash
# Fresh Ubuntu 22.04/24.04 LTS install recommended
sudo apt update && sudo apt upgrade -y
sudo apt install -y nginx ufw git curl build-essential
```

## 2. Supported Node.js LTS

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
node -v   # v20.x LTS
npm -v
```

## 3. Dedicated non-root application user

```bash
sudo adduser --system --group --home /var/www/amanda-walk amanda-app
sudo mkdir -p /var/www/amanda-walk /var/log/amanda-walk /etc/amanda-walk
sudo chown amanda-app:amanda-app /var/www/amanda-walk /var/log/amanda-walk
sudo chmod 750 /var/www/amanda-walk /var/log/amanda-walk
```

Do **not** grant `amanda-app` passwordless sudo.

## 4. Secure MySQL application account

```sql
CREATE DATABASE amanda_walk CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'amanda_app'@'127.0.0.1' IDENTIFIED BY 'GENERATE_A_STRONG_PASSWORD';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, INDEX, ALTER, REFERENCES
  ON amanda_walk.* TO 'amanda_app'@'127.0.0.1';
FLUSH PRIVILEGES;
```

Do not use MySQL `root` for the application.

Import a **known-good backup** of the database. Do not run destructive Prisma resets.

## 5. Environment file setup

```bash
sudo cp /var/www/amanda-walk/.env.example /etc/amanda-walk/amanda-walk.env
sudo nano /etc/amanda-walk/amanda-walk.env   # fill real secrets AFTER rotation
sudo chown root:amanda-app /etc/amanda-walk/amanda-walk.env
sudo chmod 640 /etc/amanda-walk/amanda-walk.env
```

Required keys (placeholders only in repo `.env.example`):

- `DATABASE_URL`
- `JWT_SECRET` (32+ random chars)
- `STRIPE_SECRET_KEY`
- `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_APP_URL` (https public URL)
- `STRIPE_WEBHOOK_SECRET` (if webhooks enabled)

## 6. Application install

```bash
sudo -u amanda-app -H bash
cd /var/www/amanda-walk
git clone <YOUR_CLEAN_REPO_URL> .
git checkout security/react2shell-remediation   # or merged main after review
cp /etc/amanda-walk/amanda-walk.env .env       # or use PM2 --env-file
npm ci
npx prisma generate
# Do NOT: prisma migrate reset, db push --force-reset, seed against production
npm run build
```

## 7. PM2 (non-root)

```bash
sudo npm install -g pm2
# as amanda-app:
cd /var/www/amanda-walk
pm2 start ecosystem.config.cjs --env production --env-file /etc/amanda-walk/amanda-walk.env
pm2 save
pm2 startup systemd -u amanda-app --hp /var/www/amanda-walk
```

Confirm process user:

```bash
ps aux | grep next
# must NOT be root
```

App listens on `127.0.0.1:1207`.

## 8. Nginx

```bash
sudo cp deploy/nginx-amanda-walk.conf /etc/nginx/sites-available/amanda-walk
sudo nano /etc/nginx/sites-available/amanda-walk   # set YOUR_DOMAIN + SSL paths
sudo ln -s /etc/nginx/sites-available/amanda-walk /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

## 9. SSL

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d YOUR_DOMAIN
```

## 10. Firewall

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
# Do NOT open 1207/tcp publicly
sudo ufw enable
```

## 11. Deployment verification

```bash
curl -I https://YOUR_DOMAIN
curl -I http://127.0.0.1:1207   # from host only
pm2 status
pm2 logs amanda-walk --lines 100
```

Check:

- Admin login / customer login
- Booking create
- Stripe **test** payment
- Uploads
- No secrets in logs

## 12. Backup and rollback

- Daily DB dumps + off-host copy
- Keep previous `pm2` release directory or git tag for rollback
- Rollback: `git checkout <previous-tag> && npm ci && npx prisma generate && npm run build && pm2 restart amanda-walk`

## 13. What not to do

- Do not run the app as root
- Do not expose port 1207 to the internet
- Do not commit `.env`
- Do not reuse compromised SSH keys, JWT secrets, Stripe keys, or DB passwords
- Do not treat WAF/Nginx alone as a substitute for the framework patch
