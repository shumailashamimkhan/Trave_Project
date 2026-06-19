/**
 * scheduler.js
 * ──────────────────────────────────────────────────────────────
 * Runs the VFS appointment check on a fixed cron schedule
 * (default: every 5 minutes) using node-cron.
 *
 * Also prunes old screenshots once per day to avoid disk bloat.
 *
 * Start with:
 *   node scheduler.js         (development)
 *   pm2 start scheduler.js --name vfs-checker   (production)
 * ──────────────────────────────────────────────────────────────
 */

'use strict';

require('dotenv').config();

const cron                     = require('node-cron');
const { checkSlots }           = require('./bot/checkSlots');
const { pruneOldScreenshots }  = require('./bot/screenshot');
const { initDB }               = require('./database/db');

// ── State shared with server.js ─────────────────────────────────
// These are exported so the Express server can display current status
const state = {
  lastCheckTime:   null,    // ISO string of last completed check
  lastCheckResult: null,    // { status, message, screenshot }
  isRunning:       false,   // prevents overlapping checks
  totalChecks:     0,
  foundCount:      0,
  startedAt:       new Date().toISOString(),
};

/**
 * runCheck()
 * Wrapper around checkSlots() that updates shared state and
 * prevents two checks from running simultaneously.
 */
async function runCheck() {
  if (state.isRunning) {
    console.log('[Scheduler] Previous check still running — skipping this tick.');
    return;
  }

  state.isRunning = true;
  console.log('\n[Scheduler] ⏰ Triggered check at', new Date().toISOString());

  try {
    const result = await checkSlots();
    state.lastCheckTime   = new Date().toISOString();
    state.lastCheckResult = result;
    state.totalChecks++;
    if (result.status === 'found') state.foundCount++;
  } catch (err) {
    console.error('[Scheduler] Unhandled error in runCheck:', err.message);
    state.lastCheckResult = { status: 'error', message: err.message };
  } finally {
    state.isRunning = false;
  }
}

/**
 * buildCronExpression(intervalMinutes)
 * Converts a plain minute interval to a cron expression.
 * e.g. 5  → "* /5 * * * *"   (every 5 minutes)
 *      10 → "* /10 * * * *"
 *
 * @param {number} intervalMinutes
 * @returns {string}
 */
function buildCronExpression(intervalMinutes) {
  const mins = Math.max(1, Math.floor(intervalMinutes));
  return `*/${mins} * * * *`;
}

/**
 * start()
 * Initialises the database, runs one immediate check, then
 * schedules recurring checks via node-cron.
 */
async function start() {
  console.log('╔═══════════════════════════════════════════════╗');
  console.log('║       VFS Global Appointment Checker          ║');
  console.log('╚═══════════════════════════════════════════════╝\n');

  // Initialise SQLite (creates table if not present)
  await initDB();

  const intervalMinutes = parseInt(process.env.CHECK_INTERVAL_MINUTES || '5', 10);
  const cronExpr = buildCronExpression(intervalMinutes);

  console.log(`[Scheduler] Check interval : every ${intervalMinutes} minute(s)`);
  console.log(`[Scheduler] Cron expression: ${cronExpr}`);
  console.log(`[Scheduler] Started at     : ${state.startedAt}\n`);

  // Run one check immediately on startup so you don't wait for the first tick
  console.log('[Scheduler] Running initial check on startup…');
  await runCheck();

  // Schedule recurring checks
  cron.schedule(cronExpr, async () => {
    await runCheck();
  });

  // Prune screenshots older than 7 days — runs once at midnight every day
  cron.schedule('0 0 * * *', async () => {
    console.log('[Scheduler] Running daily screenshot cleanup…');
    await pruneOldScreenshots(7);
  });

  console.log(`\n[Scheduler] ✅ Cron job scheduled. Next check in ${intervalMinutes} minute(s).`);
  console.log('[Scheduler] Press Ctrl+C to stop.\n');
}

// ── Boot ────────────────────────────────────────────────────────
start().catch((err) => {
  console.error('[Scheduler] Fatal startup error:', err);
  process.exit(1);
});

// ── Exports ────────────────────────────────────────────────────
// server.js imports `state` to power the /status endpoint
module.exports = { state };
