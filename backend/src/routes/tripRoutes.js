/* ─────────────────────────────────────────────────────────
 *  tripRoutes.js — /api/trip
 *
 *  POST   /api/trip/start   → Start a new trip
 *  POST   /api/trip/end     → End the active trip
 *  GET    /api/trip/status   → Get current trip status
 *  GET    /api/trip/history  → Last 20 trips
 * ───────────────────────────────────────────────────────── */

const express = require("express");
const router = express.Router();
const tripManager = require("../services/tripManager");
const { sanitizeTrip } = require("../utils/sanitize");
const { sendWhatsAppMessage } = require("../services/messageService");
const mongoose = require("mongoose");

/* ── Start Trip ───────────────────────────────────────── */
router.post("/start", async (req, res, next) => {
  try {
    const { radiusKm, friendLat, friendLng, friendNumber } = req.body;

    const trip = await tripManager.startTrip({
      ...(radiusKm && { radiusKm: parseFloat(radiusKm) }),
      ...(friendLat && { friendLat: parseFloat(friendLat) }),
      ...(friendLng && { friendLng: parseFloat(friendLng) }),
      // friendNumber is intentionally NOT accepted from the client —
      // the backend reads it from stored settings to prevent leakage.
    });

    // Send "trip started" WhatsApp message if configured
    let tripStartSent = false;
    if (trip.friendNumber) {
      try {
        // Read the tripStartMessage from stored settings
        let tripStartMsg = "Hey! I just started my trip. On my way! 🚗";
        const useMongo = () => mongoose.connection.readyState === 1;
        if (useMongo()) {
          const Settings = require("../models/Settings");
          const saved = await Settings.findOne({ key: "default" }).lean();
          if (saved && saved.tripStartMessage) tripStartMsg = saved.tripStartMessage;
        } else if (req.body.tripStartMessage) {
          // In-memory mode: accept tripStartMessage from the request
          tripStartMsg = req.body.tripStartMessage;
        }
        await sendWhatsAppMessage(trip.friendNumber, tripStartMsg);
        tripStartSent = true;
        console.log("\u2705  Trip-start notification sent!");
      } catch (msgErr) {
        console.error("\u274c  Failed to send trip-start WhatsApp:", msgErr.message);
        // Don't fail trip start — trip is still active
      }
    }

    res.json({ success: true, trip: sanitizeTrip(trip), tripStartSent });
  } catch (err) {
    next(err);
  }
});

/* ── End Trip ─────────────────────────────────────────── */
router.post("/end", async (_req, res, next) => {
  try {
    const trip = await tripManager.endTrip();
    if (!trip) return res.status(404).json({ error: "No active trip" });
    res.json({ success: true, trip: sanitizeTrip(trip) });
  } catch (err) {
    next(err);
  }
});

/* ── Trip Status ──────────────────────────────────────── */
router.get("/status", async (_req, res, next) => {
  try {
    const trip = await tripManager.getActiveTrip();
    res.json({ active: !!trip, trip: sanitizeTrip(trip) });
  } catch (err) {
    next(err);
  }
});

/* ── Trip History ─────────────────────────────────────── */
router.get("/history", async (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit) || 20;
    const trips = await tripManager.getTripHistory(limit);
    res.json({ trips: trips.map(sanitizeTrip) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
