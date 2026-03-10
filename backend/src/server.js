/* ─────────────────────────────────────────────────────────
 *  server.js — Express application entry-point
 *
 *  Responsibilities:
 *    • Load environment variables
 *    • Connect to MongoDB
 *    • Mount middleware (CORS, Helmet, Morgan, Rate-Limit)
 *    • Register API routes
 *    • Start listening
 * ───────────────────────────────────────────────────────── */

require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");
const mongoose = require("mongoose");

const tripRoutes = require("./routes/tripRoutes");
const locationRoutes = require("./routes/locationRoutes");
const settingsRoutes = require("./routes/settingsRoutes");

const app = express();
const PORT = process.env.PORT || 3000;

/* ── Middleware ────────────────────────────────────────── */
app.use(helmet());
// Use 'tiny' log format to avoid logging request bodies or sensitive query params
app.use(morgan("tiny"));
app.use(express.json());

// CORS — only allow configured frontend origin
const allowedOrigin = process.env.FRONTEND_URL || "http://localhost:5500";
app.use(
  cors({
    origin: allowedOrigin,
    methods: ["GET", "POST", "PUT"],
    credentials: false,
  })
);

// Basic rate-limit: 100 requests per minute per IP
const limiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

/* ── Routes ───────────────────────────────────────────── */
app.use("/api/trip", tripRoutes);
app.use("/api/location", locationRoutes);
app.use("/api/settings", settingsRoutes);

// Health-check
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", uptime: process.uptime() });
});

/* ── Global Error Handler ─────────────────────────────── */
app.use((err, _req, res, _next) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ error: "Internal server error" });
});

/* ── Database & Start ─────────────────────────────────── */
const MONGODB_URI = process.env.MONGODB_URI;

async function start() {
  try {
    if (MONGODB_URI) {
      await mongoose.connect(MONGODB_URI);
      console.log("✅  Connected to MongoDB");
    } else {
      console.warn("⚠️  MONGODB_URI not set — running without database (in-memory state only)");
    }

    app.listen(PORT, () => {
      console.log(`🚀  Backend listening on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error("Failed to start:", err);
    process.exit(1);
  }
}

start();

module.exports = app; // for testing
