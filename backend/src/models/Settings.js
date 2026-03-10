/* ─────────────────────────────────────────────────────────
 *  Settings.js — Mongoose model to persist user settings
 *  (locations, radius, contacts).
 * ───────────────────────────────────────────────────────── */

const mongoose = require("mongoose");

const settingsSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, required: true }, // e.g. "default"

    myHome: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
      label: { type: String, default: "My Home" },
    },

    friendHome: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
      label: { type: String, default: "Friend's Home" },
    },

    radiusKm: { type: Number, default: 1 },
    friendNumber: { type: String, required: true },
    customMessage: { type: String, default: "" },
    tripStartMessage: { type: String, default: "" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Settings", settingsSchema);
