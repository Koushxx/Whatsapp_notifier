/* ─────────────────────────────────────────────────────────
 *  sanitize.js — Mask sensitive data before sending to clients
 * ───────────────────────────────────────────────────────── */

/**
 * Mask a phone number so only country code and last 2 digits are visible.
 * e.g. "whatsapp:+919876543210" → "whatsapp:+91******10"
 */
function maskPhoneNumber(number) {
  if (!number) return "";

  const prefix = number.startsWith("whatsapp:") ? "whatsapp:" : "";
  const digits = number.replace("whatsapp:", "");

  if (digits.length <= 4) return prefix + "****";

  // Show country-code prefix (+91) and last 2 digits
  const visible = digits.slice(0, 3) + "******" + digits.slice(-2);
  return prefix + visible;
}

/**
 * Validate a WhatsApp number string.
 * Must be in format: whatsapp:+<country><number> (E.164)
 */
function isValidWhatsAppNumber(number) {
  if (!number || typeof number !== "string") return false;
  return /^whatsapp:\+[1-9]\d{6,14}$/.test(number);
}

/**
 * Strip the friendNumber field from a settings object and replace
 * with a masked version.
 */
function sanitizeSettings(settings) {
  if (!settings) return settings;
  const { friendNumber, ...rest } = typeof settings.toObject === "function"
    ? settings.toObject()
    : { ...settings };
  return {
    ...rest,
    friendNumberMasked: maskPhoneNumber(friendNumber),
  };
}

/**
 * Strip the friendNumber field from a trip object and replace
 * with a masked version.
 */
function sanitizeTrip(trip) {
  if (!trip) return trip;
  const { friendNumber, ...rest } = typeof trip.toObject === "function"
    ? trip.toObject()
    : { ...trip };
  return {
    ...rest,
    friendNumberMasked: maskPhoneNumber(friendNumber),
  };
}

module.exports = {
  maskPhoneNumber,
  isValidWhatsAppNumber,
  sanitizeSettings,
  sanitizeTrip,
};
