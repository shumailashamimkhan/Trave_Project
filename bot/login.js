/**
 * bot/login.js
 * ──────────────────────────────────────────────────────────────
 * Automates the VFS Global login flow:
 *   1. Opens the VFS login page
 *   2. Types the email + password with human-like delays
 *   3. Pauses 30 seconds for you to manually solve the CAPTCHA
 *   4. Clicks the Sign In button and waits for navigation
 *
 * The browser runs in headed mode (headless: false) so you can
 * see the page and interact with the CAPTCHA during the pause.
 * ──────────────────────────────────────────────────────────────
 */

'use strict';

require('dotenv').config();

/**
 * randomDelay(min, max)
 * Returns a promise that resolves after a random number of ms
 * between min and max. Used to mimic human browsing pace.
 */
function randomDelay(min = 2000, max = 5000) {
  const ms = Math.floor(Math.random() * (max - min + 1)) + min;
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * login(page)
 * Navigates to the VFS login URL, fills credentials, and waits
 * for the user to complete any CAPTCHA before submitting.
 *
 * @param {import('playwright').Page} page - Playwright page object
 * @returns {Promise<void>}
 */
async function login(page) {
  const loginUrl = process.env.VFS_URL || 'https://visa.vfsglobal.com/';

  console.log('[Login] Navigating to VFS login page…');
  await page.goto(loginUrl, { waitUntil: 'networkidle', timeout: 60_000 });

  // Brief pause to let dynamic JS finish rendering after network idle
  await randomDelay(2000, 4000);

  // ── Fill Email ──────────────────────────────────────────────
  console.log('[Login] Filling email field…');
  // VFS uses different selectors across regions — try common ones
  const emailSelectors = [
    'input[type="email"]',
    'input[name="email"]',
    'input[id*="email"]',
    'input[placeholder*="email" i]',
    'input[placeholder*="Email" i]',
  ];

  let emailFilled = false;
  for (const selector of emailSelectors) {
    try {
      await page.waitForSelector(selector, { timeout: 5000 });
      await page.click(selector);
      await randomDelay(500, 1000);
      // Type character-by-character to mimic human typing
      await page.type(selector, process.env.VFS_EMAIL, {
        delay: Math.floor(Math.random() * 40) + 80, // 80–120ms per character
      });
      emailFilled = true;
      console.log('[Login] Email entered using selector:', selector);
      break;
    } catch (_) {
      // Try the next selector
    }
  }

  if (!emailFilled) {
    throw new Error('[Login] Could not find the email input field. Check the page structure.');
  }

  await randomDelay(1000, 2000);

  // ── Fill Password ───────────────────────────────────────────
  console.log('[Login] Filling password field…');
  const passwordSelectors = [
    'input[type="password"]',
    'input[name="password"]',
    'input[id*="password"]',
    'input[placeholder*="password" i]',
    'input[placeholder*="Password" i]',
  ];

  let passwordFilled = false;
  for (const selector of passwordSelectors) {
    try {
      await page.waitForSelector(selector, { timeout: 5000 });
      await page.click(selector);
      await randomDelay(500, 1000);
      await page.type(selector, process.env.VFS_PASSWORD, {
        delay: Math.floor(Math.random() * 40) + 80, // 80–120ms per character
      });
      passwordFilled = true;
      console.log('[Login] Password entered using selector:', selector);
      break;
    } catch (_) {
      // Try the next selector
    }
  }

  if (!passwordFilled) {
    throw new Error('[Login] Could not find the password input field. Check the page structure.');
  }

  await randomDelay(1000, 2000);

  // ── CAPTCHA Pause ───────────────────────────────────────────
  // VFS Global uses reCAPTCHA which cannot be solved automatically.
  // The bot pauses here so you can manually solve it in the browser window.
  const captchaPauseSeconds = 30;
  console.log(`\n⚠️  [Login] CAPTCHA detected — you have ${captchaPauseSeconds} seconds to solve it manually in the browser window.`);
  console.log('   Once solved, the bot will automatically continue.\n');

  await new Promise((resolve) => setTimeout(resolve, captchaPauseSeconds * 1000));

  // ── Submit Form ─────────────────────────────────────────────
  console.log('[Login] Submitting login form…');
  const submitSelectors = [
    'button[type="submit"]',
    'input[type="submit"]',
    'button:has-text("Sign In")',
    'button:has-text("Login")',
    'button:has-text("Log In")',
    '[data-testid="login-button"]',
  ];

  let submitted = false;
  for (const selector of submitSelectors) {
    try {
      await page.waitForSelector(selector, { timeout: 5000 });
      await page.click(selector);
      submitted = true;
      console.log('[Login] Submit button clicked using selector:', selector);
      break;
    } catch (_) {
      // Try the next selector
    }
  }

  if (!submitted) {
    throw new Error('[Login] Could not find the submit button. Check the page structure.');
  }

  // Wait for navigation to complete after login
  await page.waitForLoadState('networkidle', { timeout: 60_000 });
  await randomDelay(2000, 4000);

  // Quick sanity check — if we're still on a login-looking page, bail out
  const currentUrl = page.url();
  if (currentUrl.includes('login') || currentUrl.includes('signin')) {
    throw new Error(`[Login] Login may have failed — still on: ${currentUrl}`);
  }

  console.log('[Login] Login successful. Current URL:', currentUrl);
}

// ── Exports ────────────────────────────────────────────────────
module.exports = { login, randomDelay };
