/* ─────────────────────────────────────────────────────────
 *  geofence.js — Haversine distance + geofence check
 *
 *  Pure utility module — no side-effects, easy to unit-test.
 * ───────────────────────────────────────────────────────── */

/**
 * Convert degrees → radians.
 */
function toRad(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Calculate the great-circle distance between two lat/lng
 * points using the Haversine formula.
 *
 * @param {number} lat1 - Latitude of point A  (degrees)
 * @param {number} lng1 - Longitude of point A (degrees)
 * @param {number} lat2 - Latitude of point B  (degrees)
 * @param {number} lng2 - Longitude of point B (degrees)
 * @returns {number}  Distance in **kilometres**
 */
function haversineDistance(lat1, lng1, lat2, lng2) {
  const R = 6371; // Earth's mean radius in km

  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c; // km
}

/**
 * Check whether the current position falls inside the geofence
 * surrounding a target point.
 *
 * @param {{ lat: number, lng: number }} current  - Current GPS position
 * @param {{ lat: number, lng: number }} target   - Destination centre
 * @param {number} radiusKm - Geofence radius in km (default 1)
 * @returns {{ inside: boolean, distanceKm: number }}
 */
function checkGeofence(current, target, radiusKm = 1) {
  const distanceKm = haversineDistance(
    current.lat,
    current.lng,
    target.lat,
    target.lng
  );

  return {
    inside: distanceKm <= radiusKm,
    distanceKm: Math.round(distanceKm * 1000) / 1000, // 3 decimal places
  };
}

module.exports = { haversineDistance, checkGeofence };
