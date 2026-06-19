/**
 * database/db.js
 * ──────────────────────────────────────────────────────────────
 * SQLite database setup and helper functions for logging every
 * appointment check result (timestamp, status, errors, etc.)
 * ──────────────────────────────────────────────────────────────
 */

'use strict';

const path = require('path');
const sqlite3 = require('sqlite3').verbose();

// Store the database file at the project root for easy access
const DB_PATH = path.join(__dirname, '..', 'vfs_checks.db');

// Open (or create) the SQLite database file
const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) {
    console.error('[DB] Failed to open database:', err.message);
    process.exit(1);
  }
  console.log('[DB] Connected to SQLite database at', DB_PATH);
});

/**
 * initDB()
 * Creates the `checks` table if it doesn't already exist.
 * Call this once at app startup before any logging happens.
 */
function initDB() {
  return new Promise((resolve, reject) => {
    const sql = `
      CREATE TABLE IF NOT EXISTS checks (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        checked_at  TEXT    NOT NULL,          -- ISO timestamp of when the check ran
        status      TEXT    NOT NULL,          -- "found" | "not_found" | "error"
        message     TEXT,                      -- human-readable description
        screenshot  TEXT,                      -- relative path to screenshot file (if any)
        error       TEXT                       -- error message if status = "error"
      )
    `;

    db.run(sql, (err) => {
      if (err) {
        console.error('[DB] Failed to create table:', err.message);
        return reject(err);
      }
      console.log('[DB] Table `checks` is ready.');
      resolve();
    });
  });
}

/**
 * logCheck({ status, message, screenshot, error })
 * Inserts one row into the `checks` table.
 *
 * @param {object} data
 * @param {string} data.status      - "found" | "not_found" | "error"
 * @param {string} [data.message]   - what the bot observed on the page
 * @param {string} [data.screenshot]- filename of the saved screenshot
 * @param {string} [data.error]     - error message if something went wrong
 * @returns {Promise<number>}       - the new row's ID
 */
function logCheck({ status, message = '', screenshot = null, error = null }) {
  return new Promise((resolve, reject) => {
    const sql = `
      INSERT INTO checks (checked_at, status, message, screenshot, error)
      VALUES (?, ?, ?, ?, ?)
    `;
    const now = new Date().toISOString();

    db.run(sql, [now, status, message, screenshot, error], function (err) {
      if (err) {
        console.error('[DB] Failed to insert check log:', err.message);
        return reject(err);
      }
      console.log(`[DB] Logged check #${this.lastID} — status: ${status}`);
      resolve(this.lastID);
    });
  });
}

/**
 * getLastCheck()
 * Returns the most recent row from the `checks` table.
 * Used by the /status Express endpoint to show the latest result.
 *
 * @returns {Promise<object|null>}
 */
function getLastCheck() {
  return new Promise((resolve, reject) => {
    const sql = `SELECT * FROM checks ORDER BY id DESC LIMIT 1`;

    db.get(sql, (err, row) => {
      if (err) {
        console.error('[DB] Failed to fetch last check:', err.message);
        return reject(err);
      }
      resolve(row || null);
    });
  });
}

/**
 * getRecentChecks(limit)
 * Returns the N most recent check rows, newest first.
 *
 * @param {number} [limit=20]
 * @returns {Promise<object[]>}
 */
function getRecentChecks(limit = 20) {
  return new Promise((resolve, reject) => {
    const sql = `SELECT * FROM checks ORDER BY id DESC LIMIT ?`;

    db.all(sql, [limit], (err, rows) => {
      if (err) {
        console.error('[DB] Failed to fetch recent checks:', err.message);
        return reject(err);
      }
      resolve(rows);
    });
  });
}

// ── Exports ────────────────────────────────────────────────────
module.exports = { initDB, logCheck, getLastCheck, getRecentChecks };
