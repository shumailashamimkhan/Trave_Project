/**
 * notifications/whatsapp.js
 * ──────────────────────────────────────────────────────────────
 * Sends a WhatsApp message via the Twilio API whenever a VFS
 * appointment slot is detected as available.
 *
 * For sandbox testing:
 *   1. Go to console.twilio.com → Messaging → Try it Out → WhatsApp
 *   2. Send "join <your-code>" to +1 415 523 8886 on WhatsApp
 *   3. Keep TWILIO_WHATSAPP_FROM=+14155238886 in your .env
 *
 * For production:
 *   Replace TWILIO_WHATSAPP_FROM with your approved WhatsApp sender.
 * ──────────────────────────────────────────────────────────────
 */

'use strict';

require('dotenv').config();

// Initialise the Twilio client with credentials from environment variables
const twilio = require('twilio');
const client = twilio(
  process.env.TWILIO_SID,
  process.env.TWILIO_AUTH_TOKEN
);

/**
 * sendSlotAlert(details)
 * Fires a WhatsApp message to the configured recipient number.
 *
 * @param {object} [details={}]
 * @param {string} [details.pageText]  - snippet of page text for context
 * @param {string} [details.url]       - the appointment URL where slot was found
 * @returns {Promise<string>}          - Twilio message SID on success
 */
async function sendSlotAlert(details = {}) {
  const {
    pageText    = '',
    url         = process.env.VFS_URL,
    centre      = process.env.VFS_CENTRE      || 'Netherlands Lahore',
    category    = process.env.VFS_CATEGORY    || 'Schengen Visa',
    subCategory = process.env.VFS_SUBCATEGORY || 'Tourism',
  } = details;

  // Pakistan timezone mein time dikhao
  const timestamp = new Date().toLocaleString('en-PK', { timeZone: 'Asia/Karachi' });

  const body = [
    '🚨 *VFS APPOINTMENT SLOT KHUL GAYA!*',
    '━━━━━━━━━━━━━━━━━━━━━━━',
    `⏰ Time: ${timestamp} (PKT)`,
    '',
    `🏢 Centre     : ${centre}`,
    `📋 Category   : ${category}`,
    `📁 Sub-Cat    : ${subCategory}`,
    '',
    `🔗 Foran book karo:`,
    `${url}`,
    '━━━━━━━━━━━━━━━━━━━━━━━',
    '⚡ Jaldi karo — slots jaldi bharr jaate hain!',
  ].join('\n');

  console.log('[WhatsApp] Sending alert to', process.env.TWILIO_WHATSAPP_TO);

  try {
    const message = await client.messages.create({
      from: 'whatsapp:' + process.env.TWILIO_WHATSAPP_FROM,
      to:   'whatsapp:' + process.env.TWILIO_WHATSAPP_TO,
      body,
    });

    console.log('[WhatsApp] Alert sent successfully. SID:', message.sid);
    return message.sid;
  } catch (err) {
    // Log the full error but don't crash the bot — a missed WhatsApp message
    // is bad, but it shouldn't stop the next scheduled check from running.
    console.error('[WhatsApp] Failed to send alert:', err.message);
    throw err; // re-throw so the caller can log it to the DB
  }
}

/**
 * sendErrorAlert(errorMessage)
 * Optional: sends a WhatsApp notification when the bot encounters a
 * critical error (e.g. login failure) so you're not in the dark.
 *
 * @param {string} errorMessage
 * @returns {Promise<string>}
 */
async function sendErrorAlert(errorMessage) {
  const timestamp = new Date().toLocaleString('en-SG', { timeZone: 'Asia/Singapore' });
  const body = [
    '⚠️ *VFS Checker — Bot Error*',
    '',
    `⏰ Time: ${timestamp}`,
    `❌ Error: ${errorMessage.slice(0, 300)}`,
    '',
    'The bot will retry on the next scheduled interval.',
  ].join('\n');

  try {
    const message = await client.messages.create({
      from: 'whatsapp:' + process.env.TWILIO_WHATSAPP_FROM,
      to:   'whatsapp:' + process.env.TWILIO_WHATSAPP_TO,
      body,
    });

    console.log('[WhatsApp] Error alert sent. SID:', message.sid);
    return message.sid;
  } catch (err) {
    // If even the error alert fails, just log it — don't cascade failures
    console.error('[WhatsApp] Could not send error alert:', err.message);
  }
}

// ── Exports ────────────────────────────────────────────────────
module.exports = { sendSlotAlert, sendErrorAlert };
