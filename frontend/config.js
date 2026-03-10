/* ─────────────────────────────────────────────────────────
 *  config.js — Frontend configuration
 *
 *  No external API key needed! Uses free OpenStreetMap tiles
 *  via Leaflet.js.
 * ───────────────────────────────────────────────────────── */

const CONFIG = {
  // Backend API base URL (no trailing slash)
  API_BASE: "http://localhost:3000",

  // How often (ms) to send location updates to the backend
  UPDATE_INTERVAL_MS: 10_000,

  // Default map zoom level
  MAP_ZOOM: 14,

  // Default geofence radius (km) — overridden by settings
  DEFAULT_RADIUS_KM: 1,
};
