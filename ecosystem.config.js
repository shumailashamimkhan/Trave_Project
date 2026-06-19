/**
 * ecosystem.config.js
 * ──────────────────────────────────────────────────────────────
 * PM2 ecosystem file — starts both the scheduler and the Express
 * server as separate managed processes.
 *
 * Usage:
 *   pm2 start ecosystem.config.js    # start all apps
 *   pm2 save                          # persist across reboots
 *   pm2 startup                       # generate OS startup script
 *   pm2 logs vfs-checker             # stream scheduler logs
 *   pm2 logs vfs-server              # stream server logs
 *   pm2 monit                         # interactive dashboard
 * ──────────────────────────────────────────────────────────────
 */

module.exports = {
  apps: [
    {
      // ── Scheduler process ──────────────────────────────────
      name:           'vfs-checker',
      script:         './scheduler.js',
      instances:      1,           // only ONE instance — prevents duplicate checks
      autorestart:    true,        // restart automatically on crash
      watch:          false,       // don't watch for file changes in production
      max_memory_restart: '500M',  // restart if memory exceeds 500 MB
      restart_delay:  5000,        // wait 5s between restarts
      env: {
        NODE_ENV: 'production',
      },
      // Logs
      out_file:  './logs/scheduler-out.log',
      error_file:'./logs/scheduler-err.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
    {
      // ── Express API server process ─────────────────────────
      name:           'vfs-server',
      script:         './server.js',
      instances:      1,
      autorestart:    true,
      watch:          false,
      max_memory_restart: '200M',
      env: {
        NODE_ENV: 'production',
        PORT:     '3000',
      },
      out_file:  './logs/server-out.log',
      error_file:'./logs/server-err.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
  ],
};
