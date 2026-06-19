/**
 * server.js
 * ──────────────────────────────────────────────────────────────
 * Lightweight Express HTTP server that exposes monitoring
 * endpoints so you can see the checker's status without
 * tailing logs.
 *
 * Endpoints:
 *   GET /          → health check
 *   GET /status    → last check result + live runtime stats
 *   GET /history   → last 20 DB check records
 *   GET /run       → manually trigger one check immediately
 *
 * Start alongside the scheduler:
 *   pm2 start server.js --name vfs-server
 * Or run both together with ecosystem.config.js (see README).
 * ──────────────────────────────────────────────────────────────
 */

'use strict';

require('dotenv').config();

const express              = require('express');
const { initDB, getLastCheck, getRecentChecks } = require('./database/db');
const { checkSlots }       = require('./bot/checkSlots');

const app  = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

// ── Shared state (populated by scheduler.js when running together) ─
// When server.js runs standalone, this starts empty and is updated
// by the /run endpoint.
let serverState = {
  lastCheckTime:   null,
  lastCheckResult: null,
  isRunning:       false,
  startedAt:       new Date().toISOString(),
};

// ── Middleware ──────────────────────────────────────────────────
app.use(express.json());

// Simple request logger
app.use((req, _res, next) => {
  console.log(`[Server] ${req.method} ${req.path}`);
  next();
});

// ── Routes ──────────────────────────────────────────────────────

/**
 * GET /
 * Basic health check — confirms the server is up.
 */
app.get('/', (_req, res) => {
  res.json({
    service: 'VFS Appointment Checker',
    status:  'online',
    time:    new Date().toISOString(),
  });
});

/**
 * GET /status
 * Returns the most recent check result along with runtime statistics.
 * This is the primary monitoring endpoint.
 */
app.get('/status', async (_req, res) => {
  try {
    const lastCheck = await getLastCheck();

    res.json({
      service:         'VFS Global Appointment Checker',
      serverStartedAt: serverState.startedAt,
      currentTime:     new Date().toISOString(),
      isRunning:       serverState.isRunning,
      lastCheckTime:   serverState.lastCheckTime || lastCheck?.checked_at || null,
      lastResult:      serverState.lastCheckResult || (lastCheck
        ? {
            status:     lastCheck.status,
            message:    lastCheck.message,
            screenshot: lastCheck.screenshot,
          }
        : null),
      dbLastRecord:    lastCheck || null,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch status', detail: err.message });
  }
});

/**
 * GET /history?limit=20
 * Returns recent check log records from the SQLite database.
 */
app.get('/history', async (req, res) => {
  try {
    const limit  = Math.min(parseInt(req.query.limit || '20', 10), 100);
    const checks = await getRecentChecks(limit);
    res.json({ count: checks.length, checks });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch history', detail: err.message });
  }
});

/**
 * GET /run
 * Manually triggers one appointment check immediately.
 * Useful for testing or forcing a check outside the cron schedule.
 * Returns 409 if a check is already in progress.
 */
app.get('/run', async (_req, res) => {
  if (serverState.isRunning) {
    return res.status(409).json({
      error: 'A check is already in progress. Try again shortly.',
    });
  }

  // Respond immediately — don't wait for the check to complete
  res.json({
    message: 'Manual check triggered. Poll /status for results.',
    triggeredAt: new Date().toISOString(),
  });

  // Run the check asynchronously
  serverState.isRunning = true;
  try {
    const result = await checkSlots();
    serverState.lastCheckTime   = new Date().toISOString();
    serverState.lastCheckResult = result;
  } catch (err) {
    serverState.lastCheckResult = { status: 'error', message: err.message };
  } finally {
    serverState.isRunning = false;
  }
});

// ── 404 handler ─────────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({
    error:     'Not found',
    endpoints: ['GET /', 'GET /status', 'GET /history', 'GET /run'],
  });
});

// ── Start server ────────────────────────────────────────────────
async function startServer() {
  await initDB(); // Ensure DB is ready before accepting requests

  app.listen(PORT, () => {
    console.log(`[Server] ✅ VFS Checker API running at http://localhost:${PORT}`);
    console.log(`[Server] Endpoints:`);
    console.log(`         GET http://localhost:${PORT}/status`);
    console.log(`         GET http://localhost:${PORT}/history`);
    console.log(`         GET http://localhost:${PORT}/run`);
  });
}

startServer().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});

module.exports = app;
