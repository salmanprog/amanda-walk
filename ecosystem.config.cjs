/**
 * PM2 ecosystem for Amanda Walk — run as non-root user `amanda-app`.
 * Do not put secrets here; load them from a root-owned, mode-600 env file.
 *
 * IMPORTANT: Start PM2 under the amanda-app account (never root), e.g.:
 *   sudo -u amanda-app -H bash -lc 'cd /var/www/amanda-walk && pm2 start ecosystem.config.cjs --env production'
 *
 * Bind address is loopback only; Nginx terminates TLS and proxies to 127.0.0.1:1207.
 * Set TRUST_PROXY=true in the env file so login rate limits use Nginx X-Real-IP.
 */
module.exports = {
  apps: [
    {
      name: "amanda-walk",
      cwd: "/var/www/amanda-walk",
      script: "node_modules/next/dist/bin/next",
      args: "start -H 127.0.0.1 -p 1207",
      instances: 1,
      exec_mode: "fork",
      // Enforce non-root on Linux hosts where PM2 supports uid/gid switching
      uid: "amanda-app",
      gid: "amanda-app",
      autorestart: true,
      max_restarts: 10,
      min_uptime: "10s",
      max_memory_restart: "512M",
      watch: false,
      time: true,
      env: {
        NODE_ENV: "production",
        PORT: 1207,
        HOSTNAME: "127.0.0.1",
        TRUST_PROXY: "true",
      },
      // Prefer: pm2 start ... --env-file /etc/amanda-walk/amanda-walk.env
      error_file: "/var/log/amanda-walk/err.log",
      out_file: "/var/log/amanda-walk/out.log",
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",
      merge_logs: true,
    },
  ],
};
