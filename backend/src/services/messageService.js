/* ─────────────────────────────────────────────────────────
 *  messageService.js — Twilio WhatsApp integration
 *
 *  Wraps the Twilio SDK so the rest of the app never
 *  touches Twilio internals directly.
 * ───────────────────────────────────────────────────────── */

const twilio = require("twilio");

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const fromNumber = process.env.TWILIO_WHATSAPP_NUMBER; // e.g. whatsapp:+14155238886

let client = null;

/**
 * Lazy-init the Twilio client so missing env vars don't
 * crash the server at import time.
 */
function getClient() {
  if (!client) {
    if (!accountSid || !authToken) {
      throw new Error(
        "Twilio credentials are missing. Set TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN."
      );
    }
    client = twilio(accountSid, authToken);
  }
  return client;
}

/**
 * Send a WhatsApp message via the Twilio API.
 *
 * @param {string} to   - Recipient in E.164 format WITH "whatsapp:" prefix
 *                         e.g. "whatsapp:+919876543210"
 * @param {string} body - Message text
 * @returns {Promise<object>} Twilio message resource
 */
async function sendWhatsAppMessage(to, body) {
  const twilioClient = getClient();

  const message = await twilioClient.messages.create({
    from: fromNumber,
    to,
    body,
  });

  // Log SID only — never log the recipient number
  console.log(`📩  WhatsApp message sent  SID=${message.sid}`);
  return message;
}

/**
 * Convenience wrapper that sends the arrival notification
 * with the default message text. The caller can also supply
 * a custom message.
 */
async function sendArrivalNotification(
  recipientNumber,
  customMessage = null
) {
  const body =
    customMessage || "Hey, I'm near your home. Please be ready. 🚗";
  return sendWhatsAppMessage(recipientNumber, body);
}

module.exports = { sendWhatsAppMessage, sendArrivalNotification };
