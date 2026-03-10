/* ─────────────────────────────────────────────────────────
 *  Trip.js — Mongoose model for a trip record.
 * ───────────────────────────────────────────────────────── */

const mongoose = require("mongoose");

const tripSchema = new mongoose.Schema(
  {
    active:       { type: Boolean, default: true },
    messageSent:  { type: Boolean, default: false },
    startedAt:    { type: Date, default: Date.now },
    endedAt:      { type: Date, default: null },

    lastLat:      { type: Number, default: null },
    lastLng:      { type: Number, default: null },

    radiusKm:     { type: Number, default: 1 },
    friendLat:    { type: Number, required: true },
    friendLng:    { type: Number, required: true },
    friendNumber: { type: String, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Trip", tripSchema);
