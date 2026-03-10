/* ─────────────────────────────────────────────────────────
 *  settingsRoutes.js — /api/settings
 *
 *  GET    /api/settings       → Retrieve saved settings
 *  PUT    /api/settings       → Upsert settings
 * ───────────────────────────────────────────────────────── */

const express = require("express");
const router = express.Router();
const mongoose = require("mongoose");
const { sanitizeSettings, isValidWhatsAppNumber } = require("../utils/sanitize");

/* In-memory fallback when no DB */
let memSettings = null;

function getDefaultSettings() {
  return {
    myHome: {
      lat: parseFloat(process.env.MY_HOME_LAT) || 0,
      lng: parseFloat(process.env.MY_HOME_LNG) || 0,
      label: "My Home",
    },
    friendHome: {
      lat: parseFloat(process.env.FRIEND_HOME_LAT) || 0,
      lng: parseFloat(process.env.FRIEND_HOME_LNG) || 0,
      label: "Friend's Home",
    },
    radiusKm: parseFloat(process.env.DEFAULT_RADIUS_KM) || 1,
    friendNumber: process.env.FRIEND_WHATSAPP_NUMBER || "whatsapp:+919876543210",
    customMessage: "",
    tripStartMessage: "",
  };
}

const useMongo = () => mongoose.connection.readyState === 1;

/* ── GET /api/settings ────────────────────────────────── */
router.get("/", async (_req, res, next) => {
  try {
    if (useMongo()) {
      const Settings = require("../models/Settings");
      let doc = await Settings.findOne({ key: "default" }).lean();
      if (!doc) doc = getDefaultSettings();
      return res.json({ settings: sanitizeSettings(doc) });
    }
    res.json({ settings: sanitizeSettings(memSettings || getDefaultSettings()) });
  } catch (err) {
    next(err);
  }
});

/* ── PUT /api/settings ────────────────────────────────── */
router.put("/", async (req, res, next) => {
  try {
    const { myHome, friendHome, radiusKm, friendNumber, customMessage, tripStartMessage } = req.body;

    // Validate phone number if provided
    if (friendNumber) {
      if (!isValidWhatsAppNumber(friendNumber)) {
        return res.status(400).json({ error: "Invalid WhatsApp number. Use format: whatsapp:+919876543210" });
      }
    }

    const data = {
      ...(myHome && { myHome }),
      ...(friendHome && { friendHome }),
      ...(radiusKm != null && { radiusKm: parseFloat(radiusKm) }),
      ...(friendNumber && { friendNumber }),
      ...(customMessage != null && { customMessage }),
      ...(tripStartMessage != null && { tripStartMessage }),
    };

    if (useMongo()) {
      const Settings = require("../models/Settings");
      const doc = await Settings.findOneAndUpdate(
        { key: "default" },
        { ...data, key: "default" },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      ).lean();
      return res.json({ success: true, settings: sanitizeSettings(doc) });
    }

    memSettings = { ...(memSettings || getDefaultSettings()), ...data };
    res.json({ success: true, settings: sanitizeSettings(memSettings) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
