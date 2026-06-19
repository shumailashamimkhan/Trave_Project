/**
 * bot/checkSlots.js
 * ──────────────────────────────────────────────────────────────
 * VFS Global Pakistan — Netherlands Schengen Visa slot checker.
 *
 * Screenshot mein dekha gaya exact "no slots" message:
 *   "We are sorry but no appointment slots are currently available.
 *    New slots open at regular intervals, please try again later"
 *
 * Jab ye message GAYAB ho ya slots wala message aaye —
 * WhatsApp alert bhejta hai.
 * ──────────────────────────────────────────────────────────────
 */

'use strict';

require('dotenv').config();

const { chromium }           = require('playwright');
const { login, randomDelay } = require('./login');
const { navigateToAppointmentPage, fillAppointmentForm } = require('./formFill');
const { captureScreenshot }  = require('./screenshot');
const { sendSlotAlert, sendErrorAlert } = require('../notifications/whatsapp');
const { initDB, logCheck }   = require('../database/db');

// ══════════════════════════════════════════════════════════════
//  KEYWORDS — VFS Pakistan portal se liye gaye exact phrases
// ══════════════════════════════════════════════════════════════

/**
 * SLOT AVAILABLE hone ki nishaniyan:
 * Jab in mein se koi bhi page pe mile → WhatsApp alert bhejo!
 */
const AVAILABLE_KEYWORDS = [
  // Appointment calendar ya date picker dikhta hai
  'Select Date',
  'Select a Date',
  'Choose Date',
  'Pick a Date',
  'Available Dates',
  'Calendar',
  // Booking ke buttons
  'Book Appointment',
  'Confirm Appointment',
  'Schedule Appointment',
  'Proceed to Book',
  // Generic availability signals
  'appointment slot',
  'slots available',
  'available slot',
  'appointment available',
];

/**
 * SLOT UNAVAILABLE hone ki nishaniyan:
 * Screenshot mein yahi exact message tha — is ko priority deni hai.
 */
const UNAVAILABLE_KEYWORDS = [
  // ← EXACT text from the screenshot
  'no appointment slots are currently available',
  'New slots open at regular intervals',
  'please try again later',
  // Other variations VFS uses
  'No slots available',
  'no slots',
  'no appointment',
  'fully booked',
  'currently unavailable',
  'not available at this time',
];

// ══════════════════════════════════════════════════════════════
//  DETECTION LOGIC
// ══════════════════════════════════════════════════════════════

/**
 * detectAvailability(pageText)
 * Page ka text scan karta hai aur batata hai:
 *   - available: true/false
 *   - matchedKeyword: jo keyword mila
 *   - confidence: 'high' | 'low'
 *
 * @param {string} pageText
 * @returns {{ available: boolean, matchedKeyword: string|null, confidence: string }}
 */
function detectAvailability(pageText) {
  const lowerText = pageText.toLowerCase();

  // Pehle "not available" check karo — ye highest priority hai
  for (const keyword of UNAVAILABLE_KEYWORDS) {
    if (lowerText.includes(keyword.toLowerCase())) {
      return {
        available: false,
        matchedKeyword: keyword,
        confidence: 'high',
      };
    }
  }

  // Phir "available" check karo
  for (const keyword of AVAILABLE_KEYWORDS) {
    if (lowerText.includes(keyword.toLowerCase())) {
      return {
        available: true,
        matchedKeyword: keyword,
        confidence: 'high',
      };
    }
  }

  // Kuch match nahi hua — page shayad theek se load nahi hua
  return {
    available: false,
    matchedKeyword: null,
    confidence: 'low',   // page content unclear hai
  };
}

// ══════════════════════════════════════════════════════════════
//  MAIN CHECK FUNCTION
// ══════════════════════════════════════════════════════════════

/**
 * checkSlots()
 * Pura check cycle chalaata hai:
 * Browser launch → Login → Form fill → Page read → Alert (if slot found)
 *
 * @returns {Promise<{ status: string, message: string, screenshot: string|null }>}
 */
async function checkSlots() {
  await initDB();

  console.log('\n═══════════════════════════════════════════════');
  console.log('[CheckSlots] Check shuru ho raha hai…', new Date().toISOString());
  console.log(`             Centre   : ${process.env.VFS_CENTRE      || 'Netherlands Lahore'}`);
  console.log(`             Category : ${process.env.VFS_CATEGORY    || 'Schengen Visa'}`);
  console.log(`             Sub-Cat  : ${process.env.VFS_SUBCATEGORY || 'Tourism'}`);
  console.log('═══════════════════════════════════════════════\n');

  // ── Browser launch ──────────────────────────────────────────
  const browser = await chromium.launch({
    headless: false,   // headed mode — CAPTCHA solve karne ke liye zaruri
    slowMo: 50,
    args: [
      '--no-sandbox',
      '--disable-blink-features=AutomationControlled',
      '--disable-infobars',
      '--window-size=1280,900',
    ],
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ' +
      'AppleWebKit/537.36 (KHTML, like Gecko) ' +
      'Chrome/124.0.0.0 Safari/537.36',
    locale:     'en-GB',           // Pakistan VFS portal typically uses en-GB
    timezoneId: 'Asia/Karachi',   // Pakistan timezone
  });

  const page = await context.newPage();
  let result = { status: 'error', message: 'Unknown error', screenshot: null };

  try {
    // ── Step 1: Login ─────────────────────────────────────────
    await login(page);

    // ── Step 2: Appointment page pe jao ──────────────────────
    await navigateToAppointmentPage(page);

    // ── Step 3: Teeno dropdowns fill karo ────────────────────
    //    Centre → Category → Sub-category (exact order matters)
    await fillAppointmentForm(page);

    // ── Step 4: Page content padho ───────────────────────────
    // Thoda extra wait — VFS Angular app ko result render karne mein time lagta hai
    await randomDelay(3000, 5000);

    const pageText   = await page.innerText('body');
    const pageTitle  = await page.title();
    const currentUrl = page.url();

    console.log('[CheckSlots] Page title   :', pageTitle);
    console.log('[CheckSlots] Current URL  :', currentUrl);
    console.log('[CheckSlots] Page snippet :', pageText.slice(0, 400).replace(/\n+/g, ' '));

    // ── Step 5: Availability detect karo ─────────────────────
    const { available, matchedKeyword, confidence } = detectAvailability(pageText);

    console.log(`[CheckSlots] Available    : ${available}`);
    console.log(`[CheckSlots] Keyword      : "${matchedKeyword}"`);
    console.log(`[CheckSlots] Confidence   : ${confidence}`);

    if (available) {
      // ════════════════════════════════════════════════════════
      //  🎉 SLOT MIL GAYA!
      // ════════════════════════════════════════════════════════
      console.log('\n🎉🎉🎉 [CheckSlots] SLOT AVAILABLE! Foran book karo! 🎉🎉🎉\n');

      // Screenshot lo — evidence ke liye
      const screenshot = await captureScreenshot(page, 'SLOT_FOUND');

      // WhatsApp alert bhejo
      try {
        await sendSlotAlert({
          pageText:    pageText.slice(0, 500),
          url:         currentUrl,
          centre:      process.env.VFS_CENTRE      || 'Netherlands Lahore',
          category:    process.env.VFS_CATEGORY    || 'Schengen Visa',
          subCategory: process.env.VFS_SUBCATEGORY || 'Tourism',
        });
        console.log('[CheckSlots] ✅ WhatsApp alert bhej diya!');
      } catch (alertErr) {
        console.error('[CheckSlots] ❌ WhatsApp alert fail ho gaya:', alertErr.message);
      }

      const message = `SLOT AVAILABLE! Centre: ${process.env.VFS_CENTRE || 'Netherlands Lahore'} | Category: ${process.env.VFS_CATEGORY || 'Schengen Visa'} | Sub: ${process.env.VFS_SUBCATEGORY || 'Tourism'} | Keyword: "${matchedKeyword}" | URL: ${currentUrl}`;
      result = { status: 'found', message, screenshot };
      await logCheck({ status: 'found', message, screenshot });

    } else if (confidence === 'low') {
      // ════════════════════════════════════════════════════════
      //  ⚠️  Page theek se load nahi hua — retry karein
      // ════════════════════════════════════════════════════════
      const screenshot = await captureScreenshot(page, 'low_confidence');
      const msg = `Page content unclear — koi bhi known keyword nahi mila. Manual check karein. URL: ${currentUrl}`;
      console.warn('[CheckSlots] ⚠️ ', msg);
      result = { status: 'error', message: msg, screenshot };
      await logCheck({ status: 'error', message: msg, screenshot, error: 'low_confidence' });

    } else {
      // ════════════════════════════════════════════════════════
      //  😔  Abhi slots nahi hain
      // ════════════════════════════════════════════════════════
      const msg = `Slot nahi mila. "${matchedKeyword}" message dikh raha hai. Agli check ${process.env.CHECK_INTERVAL_MINUTES || 5} minutes mein.`;
      console.log('[CheckSlots]', msg);
      result = { status: 'not_found', message: msg, screenshot: null };
      await logCheck({ status: 'not_found', message: msg });
    }

  } catch (err) {
    // ════════════════════════════════════════════════════════
    //  ❌ Error — log karo aur agli check ka wait karo
    // ════════════════════════════════════════════════════════
    console.error('\n❌ [CheckSlots] Error:', err.message);

    let errorScreenshot = null;
    try { errorScreenshot = await captureScreenshot(page, 'error'); } catch (_) {}

    result = { status: 'error', message: err.message, screenshot: errorScreenshot };
    await logCheck({
      status:     'error',
      message:    'Bot error during check',
      screenshot: errorScreenshot,
      error:      err.message,
    });

    // Error alerts — uncomment karo agar chahte ho har error pe WhatsApp mile
    // await sendErrorAlert(err.message);

  } finally {
    await browser.close();
    console.log('[CheckSlots] Browser band ho gaya.\n');
  }

  return result;
}

// ── Direct run support ──────────────────────────────────────────
if (require.main === module) {
  checkSlots()
    .then((result) => {
      console.log('\n[CheckSlots] Final result:', result);
      process.exit(0);
    })
    .catch((err) => {
      console.error('[CheckSlots] Fatal:', err);
      process.exit(1);
    });
}

module.exports = { checkSlots, detectAvailability };
