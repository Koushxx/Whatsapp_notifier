/* ─────────────────────────────────────────────────────────
 *  locationRoutes.js — /api/location
 *
 *  POST   /api/location/update  → Receive a GPS ping from
 *         the frontend, run geofence check, and trigger
 *         WhatsApp if inside the radius.
 * ───────────────────────────────────────────────────────── */

const express = require("express");
const router = express.Router();
const { checkGeofence } = require("../services/geofence");
const { sendArrivalNotification } = require("../services/messageService");
const tripManager = require("../services/tripManager");

router.post("/update", async (req, res, next) => {
  try {
    const { lat, lng } = req.body;

    if (lat == null || lng == null) {
      return res.status(400).json({ error: "lat and lng are required" });
    }

    /* 1.  Is there an active trip? */
    const trip = await tripManager.getActiveTrip();
    if (!trip) {
      return res.status(400).json({ error: "No active trip. Start a trip first." });
    }

    /* 2.  Save latest location */
    await tripManager.updateLocation(parseFloat(lat), parseFloat(lng));

    /* 3.  Run geofence check */
    const target = { lat: trip.friendLat, lng: trip.friendLng };
    const { inside, distanceKm } = checkGeofence(
      { lat: parseFloat(lat), lng: parseFloat(lng) },
      target,
      trip.radiusKm
    );

    /* 4.  If inside geofence AND message not yet sent → notify */
    let messageSent = trip.messageSent;
    if (inside && !trip.messageSent) {
      try {
        await sendArrivalNotification(trip.friendNumber);
        await tripManager.markMessageSent();
        messageSent = true;
        console.log("✅  Arrival notification sent!");
      } catch (msgErr) {
        console.error("❌  Failed to send WhatsApp:", msgErr.message);
        // Don't fail the whole request — caller still gets distance info
      }
    }

    res.json({
      success: true,
      distanceKm,
      insideGeofence: inside,
      messageSent,
      radiusKm: trip.radiusKm,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
