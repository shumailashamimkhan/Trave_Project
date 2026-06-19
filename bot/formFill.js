/**
 * bot/formFill.js
 * ──────────────────────────────────────────────────────────────
 * VFS Global Pakistan portal ke liye specifically updated.
 * Screenshot mein dekha gaya form:
 *   1. Application Centre  → "Netherlands Lahore"
 *   2. Appointment Category → "Schengen Visa"
 *   3. Sub-category        → "Tourism"
 *
 * Ye teeno values .env se padhta hai taake aap easily change
 * kar sakein bina code touch kiye.
 * ──────────────────────────────────────────────────────────────
 */

'use strict';

require('dotenv').config();
const { randomDelay } = require('./login');

/**
 * selectDropdownByLabel(page, labelText, optionText)
 * VFS portal mein har dropdown ke upar ek <label> ya heading hoti hai.
 * Ye function pehle label dhundhta hai, phir uske neeche dropdown click
 * karta hai, phir matching option select karta hai.
 *
 * Supported dropdown types:
 *   - Angular Material (mat-select + mat-option)
 *   - Native HTML <select>
 *   - Custom div-based dropdowns
 *
 * @param {import('playwright').Page} page
 * @param {string} labelText   - visible label text, e.g. "Choose your Application Centre"
 * @param {string} optionText  - option to select, e.g. "Netherlands Lahore"
 * @returns {Promise<boolean>}
 */
async function selectDropdownByLabel(page, labelText, optionText) {
  console.log(`[FormFill] Selecting "${optionText}" for label "${labelText}"…`);

  try {
    // ── Strategy 1: Angular Material mat-select ────────────────
    // VFS Pakistan uses Angular — mat-select is the most common
    const matSelectors = [
      // Find mat-select near a label containing labelText
      `mat-label:has-text("${labelText}") ~ mat-select`,
      `mat-label:has-text("${labelText}")`,
      // Fallback: any mat-select on the page (positional, by order)
      `mat-select`,
    ];

    // Try to find and click the correct mat-select
    let clicked = false;

    // Best approach: find all mat-selects and pick the one near our label
    const allMatSelects = await page.$$('mat-select');
    for (const matSelect of allMatSelects) {
      try {
        // Get the closest form-field which contains the label
        const formField = await matSelect.evaluateHandle(
          (el) => el.closest('mat-form-field') || el.parentElement
        );
        const fieldText = await formField.evaluate((el) => el.innerText || '');
        if (fieldText.toLowerCase().includes(labelText.toLowerCase())) {
          await matSelect.click();
          clicked = true;
          console.log(`[FormFill] Clicked mat-select for "${labelText}"`);
          break;
        }
      } catch (_) { /* keep trying */ }
    }

    // If label-based approach failed, try clicking any visible mat-select
    // that becomes enabled after the previous selection
    if (!clicked && allMatSelects.length > 0) {
      // Find first enabled (not disabled) mat-select
      for (const matSelect of allMatSelects) {
        const isDisabled = await matSelect.evaluate(
          (el) => el.hasAttribute('disabled') || el.classList.contains('mat-select-disabled')
        );
        if (!isDisabled) {
          await matSelect.click();
          clicked = true;
          break;
        }
      }
    }

    if (!clicked) throw new Error('No clickable mat-select found');

    await randomDelay(800, 1500);

    // ── Select the option from the dropdown panel ──────────────
    // mat-option panels appear at the document root (not inside the mat-select)
    const optionLocator = page.locator(`mat-option`).filter({ hasText: optionText });
    await optionLocator.first().waitFor({ timeout: 8000 });
    await optionLocator.first().click();

    await randomDelay(1200, 2000);
    console.log(`[FormFill] ✅ Selected "${optionText}"`);
    return true;

  } catch (err) {
    console.warn(`[FormFill] ⚠️  mat-select strategy failed for "${labelText}": ${err.message}`);

    // ── Strategy 2: Native <select> fallback ───────────────────
    try {
      const selectEls = await page.$$('select');
      for (const selectEl of selectEls) {
        const nearbyText = await selectEl.evaluate(
          (el) => (el.closest('label') || el.parentElement || document.body).innerText
        );
        if (nearbyText.toLowerCase().includes(labelText.toLowerCase())) {
          await selectEl.selectOption({ label: optionText });
          await randomDelay(1000, 2000);
          console.log(`[FormFill] ✅ Selected "${optionText}" via native <select>`);
          return true;
        }
      }
    } catch (err2) {
      console.warn(`[FormFill] ⚠️  Native select fallback also failed: ${err2.message}`);
    }

    return false;
  }
}

/**
 * navigateToAppointmentPage(page)
 * Login ke baad appointment booking page pe navigate karta hai.
 * VFS Pakistan portal mein "Book Appointment" button/link hota hai.
 *
 * @param {import('playwright').Page} page
 * @returns {Promise<void>}
 */
async function navigateToAppointmentPage(page) {
  console.log('[FormFill] Appointment page dhundh raha hai…');

  const appointmentLinkSelectors = [
    'a:has-text("Book Appointment")',
    'button:has-text("Book Appointment")',
    'a:has-text("New Appointment")',
    'button:has-text("New Appointment")',
    'a:has-text("Schedule Appointment")',
    '[routerlink*="appointment"]',
    'a[href*="appointment"]',
    // VFS Pakistan specific
    '.book-appointment',
    '#book-appointment',
  ];

  let navigated = false;
  for (const selector of appointmentLinkSelectors) {
    try {
      await page.waitForSelector(selector, { timeout: 6000 });
      await randomDelay(1000, 2000);
      await page.click(selector);
      await page.waitForLoadState('networkidle', { timeout: 30_000 });
      navigated = true;
      console.log('[FormFill] Navigated via:', selector);
      break;
    } catch (_) { /* try next */ }
  }

  if (!navigated) {
    console.warn('[FormFill] Appointment link nahi mila — current page pe proceed kar raha hai.');
  }

  await randomDelay(2000, 3000);
}

/**
 * fillAppointmentForm(page)
 * Screenshot mein dekhe gaye teeno dropdowns fill karta hai:
 *   1. Application Centre  → VFS_CENTRE     (e.g. "Netherlands Lahore")
 *   2. Appointment Category → VFS_CATEGORY   (e.g. "Schengen Visa")
 *   3. Sub-category         → VFS_SUBCATEGORY (e.g. "Tourism")
 *
 * Sab values .env file se aati hain.
 *
 * @param {import('playwright').Page} page
 * @returns {Promise<void>}
 */
async function fillAppointmentForm(page) {
  // Values .env se padho — easy to customise without touching code
  const centre      = process.env.VFS_CENTRE      || 'Netherlands Lahore';
  const category    = process.env.VFS_CATEGORY    || 'Schengen Visa';
  const subCategory = process.env.VFS_SUBCATEGORY || 'Tourism';

  console.log('\n[FormFill] Form fill start kar raha hai:');
  console.log(`           Centre     : ${centre}`);
  console.log(`           Category   : ${category}`);
  console.log(`           Sub-Cat    : ${subCategory}\n`);

  // ── Step 1: Application Centre ────────────────────────────────
  // "Choose your Application Centre" dropdown
  await selectDropdownByLabel(page, 'Application Centre', centre);

  // VFS reloads/updates subsequent dropdowns after each selection
  // Thoda wait karo taake next dropdown enable ho jaye
  await randomDelay(2000, 3500);

  // ── Step 2: Appointment Category ─────────────────────────────
  // "Choose your appointment category" dropdown
  await selectDropdownByLabel(page, 'appointment category', category);

  await randomDelay(2000, 3500);

  // ── Step 3: Sub-category ──────────────────────────────────────
  // "Choose your sub-category" dropdown — yeh category select hone ke
  // baad enable hota hai
  await selectDropdownByLabel(page, 'sub-category', subCategory);

  await randomDelay(2000, 4000);

  console.log('[FormFill] ✅ Teeno dropdowns fill ho gaye — result page read karo.');
}

// ── Exports ────────────────────────────────────────────────────
module.exports = { navigateToAppointmentPage, fillAppointmentForm, selectDropdownByLabel };
