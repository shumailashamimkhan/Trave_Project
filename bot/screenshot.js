/**
 * bot/screenshot.js
 * ──────────────────────────────────────────────────────────────
 * Captures full-page screenshots and saves them to the
 * /screenshots/ folder with a timestamped filename.
 *
 * Screenshots are taken whenever:
 *   - A slot is found (for proof and quick booking reference)
 *   - An unexpected error occurs (for debugging)
 * ──────────────────────────────────────────────────────────────
 */

'use strict';

const path = require('path');
const fs   = require('fs');

// Absolute path to the screenshots directory at the project root
const SCREENSHOTS_DIR = path.join(__dirname, '..', 'screenshots');

// Ensure the screenshots directory exists at module load time
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  console.log('[Screenshot] Created screenshots directory:', SCREENSHOTS_DIR);
}

/**
 * buildFilename(prefix)
 * Generates a timestamped filename for the screenshot.
 * Example: slot_found_2024-05-29T14-35-00.png
 *
 * @param {string} [prefix='check'] - label prepended to the filename
 * @returns {string} - full absolute path to the new file
 */
function buildFilename(prefix = 'check') {
  const timestamp = new Date()
    .toISOString()
    .replace(/:/g, '-')   // colons aren't safe in filenames on Windows
    .replace(/\..+/, ''); // strip milliseconds
  const filename = `${prefix}_${timestamp}.png`;
  return path.join(SCREENSHOTS_DIR, filename);
}

/**
 * captureScreenshot(page, prefix)
 * Takes a full-page screenshot and writes it to the screenshots folder.
 *
 * @param {import('playwright').Page} page - Playwright page object
 * @param {string} [prefix='check']        - filename prefix for context
 * @returns {Promise<string>}              - relative path to the saved file
 */
async function captureScreenshot(page, prefix = 'check') {
  const filePath = buildFilename(prefix);

  try {
    await page.screenshot({
      path:     filePath,
      fullPage: true,        // capture the entire scrollable page
      type:     'png',
    });

    // Return a relative path (relative to project root) for DB storage
    const relativePath = path.relative(
      path.join(__dirname, '..'),
      filePath
    );

    console.log('[Screenshot] Saved:', relativePath);
    return relativePath;
  } catch (err) {
    console.error('[Screenshot] Failed to capture screenshot:', err.message);
    // Return null rather than crashing the whole check cycle
    return null;
  }
}

/**
 * pruneOldScreenshots(maxAgeDays)
 * Deletes screenshots older than maxAgeDays to prevent disk bloat.
 * Safe to call periodically (e.g. once per day from the scheduler).
 *
 * @param {number} [maxAgeDays=7]
 * @returns {Promise<number>} - number of files deleted
 */
async function pruneOldScreenshots(maxAgeDays = 7) {
  const cutoffMs = Date.now() - maxAgeDays * 24 * 60 * 60 * 1000;
  let deleted = 0;

  try {
    const files = fs.readdirSync(SCREENSHOTS_DIR);
    for (const file of files) {
      if (!file.endsWith('.png')) continue;
      const filePath = path.join(SCREENSHOTS_DIR, file);
      const { mtimeMs } = fs.statSync(filePath);
      if (mtimeMs < cutoffMs) {
        fs.unlinkSync(filePath);
        deleted++;
        console.log('[Screenshot] Pruned old file:', file);
      }
    }
  } catch (err) {
    console.error('[Screenshot] Error during pruning:', err.message);
  }

  console.log(`[Screenshot] Pruned ${deleted} old screenshot(s).`);
  return deleted;
}

// ── Exports ────────────────────────────────────────────────────
module.exports = { captureScreenshot, pruneOldScreenshots };
