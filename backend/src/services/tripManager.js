/* ─────────────────────────────────────────────────────────
 *  tripManager.js — In-memory + optional MongoDB trip state
 *
 *  Tracks whether a trip is active and whether the arrival
 *  message has already been sent (to prevent duplicates).
 * ───────────────────────────────────────────────────────── */

const mongoose = require("mongoose");
const Trip = require("../models/Trip");

/* ── In-memory fallback (when MongoDB is unavailable) ──── */
let memoryTrip = null;

function newTripObject(overrides = {}) {
  return {
    active: true,
    messageSent: false,
    startedAt: new Date(),
    endedAt: null,
    lastLat: null,
    lastLng: null,
    radiusKm: parseFloat(process.env.DEFAULT_RADIUS_KM) || 1,
    friendLat: parseFloat(process.env.FRIEND_HOME_LAT) || 0,
    friendLng: parseFloat(process.env.FRIEND_HOME_LNG) || 0,
    friendNumber:
      process.env.FRIEND_WHATSAPP_NUMBER || "whatsapp:+919876543210",
    ...overrides,
  };
}

const useMongo = () => mongoose.connection.readyState === 1;

/* ── Public API ───────────────────────────────────────── */

/**
 * Start a new trip. Reads friendNumber from stored settings
 * so it never needs to come from the client.
 */
async function startTrip(options = {}) {
  // Pull friendNumber from persisted settings (not from client request)
  let storedNumber = process.env.FRIEND_WHATSAPP_NUMBER || "";
  if (useMongo()) {
    try {
      const Settings = require("../models/Settings");
      const saved = await Settings.findOne({ key: "default" }).lean();
      if (saved && saved.friendNumber) storedNumber = saved.friendNumber;
    } catch { /* fall back to env */ }
  }

  const data = newTripObject({
    ...options,
    friendNumber: storedNumber,
  });

  if (useMongo()) {
    await Trip.updateMany({ active: true }, { active: false, endedAt: new Date() });
    const trip = await Trip.create(data);
    return trip.toObject();
  }

  memoryTrip = { _id: "in-memory", ...data };
  return memoryTrip;
}

/**
 * Get the currently active trip (or null).
 */
async function getActiveTrip() {
  if (useMongo()) {
    return Trip.findOne({ active: true }).lean();
  }
  return memoryTrip && memoryTrip.active ? memoryTrip : null;
}

/**
 * Update the trip with the latest GPS coords.
 */
async function updateLocation(lat, lng) {
  if (useMongo()) {
    return Trip.findOneAndUpdate(
      { active: true },
      { lastLat: lat, lastLng: lng },
      { new: true }
    ).lean();
  }

  if (memoryTrip && memoryTrip.active) {
    memoryTrip.lastLat = lat;
    memoryTrip.lastLng = lng;
    return memoryTrip;
  }
  return null;
}

/**
 * Mark that the arrival message has been sent.
 */
async function markMessageSent() {
  if (useMongo()) {
    return Trip.findOneAndUpdate(
      { active: true },
      { messageSent: true },
      { new: true }
    ).lean();
  }

  if (memoryTrip) {
    memoryTrip.messageSent = true;
    return memoryTrip;
  }
  return null;
}

/**
 * End the current trip.
 */
async function endTrip() {
  if (useMongo()) {
    return Trip.findOneAndUpdate(
      { active: true },
      { active: false, endedAt: new Date() },
      { new: true }
    ).lean();
  }

  if (memoryTrip) {
    memoryTrip.active = false;
    memoryTrip.endedAt = new Date();
    const ended = { ...memoryTrip };
    memoryTrip = null;
    return ended;
  }
  return null;
}

/**
 * Return recent trip history (last 20 trips).
 */
async function getTripHistory(limit = 20) {
  if (useMongo()) {
    return Trip.find().sort({ startedAt: -1 }).limit(limit).lean();
  }
  return memoryTrip ? [memoryTrip] : [];
}

module.exports = {
  startTrip,
  getActiveTrip,
  updateLocation,
  markMessageSent,
  endTrip,
  getTripHistory,
};
