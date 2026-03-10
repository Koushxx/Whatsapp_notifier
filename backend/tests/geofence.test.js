/* ─────────────────────────────────────────────────────────
 *  geofence.test.js — Unit tests for the Haversine utility
 * ───────────────────────────────────────────────────────── */

const { haversineDistance, checkGeofence } = require("../src/services/geofence");

describe("haversineDistance", () => {
  test("same point → 0 km", () => {
    expect(haversineDistance(28.6139, 77.209, 28.6139, 77.209)).toBeCloseTo(0, 5);
  });

  test("New Delhi to Gurgaon ≈ 28 km", () => {
    // India Gate (28.6129, 77.2295) → Cyber City Gurgaon (28.4945, 77.0887)
    const d = haversineDistance(28.6129, 77.2295, 28.4945, 77.0887);
    expect(d).toBeGreaterThan(18);
    expect(d).toBeLessThan(22);
  });

  test("London to Paris ≈ 340 km", () => {
    const d = haversineDistance(51.5074, -0.1278, 48.8566, 2.3522);
    expect(d).toBeGreaterThan(330);
    expect(d).toBeLessThan(350);
  });
});

describe("checkGeofence", () => {
  const friend = { lat: 28.6139, lng: 77.209 };

  test("inside 1 km radius", () => {
    // ~0.5 km away
    const current = { lat: 28.618, lng: 77.209 };
    const result = checkGeofence(current, friend, 1);
    expect(result.inside).toBe(true);
    expect(result.distanceKm).toBeLessThan(1);
  });

  test("outside 1 km radius", () => {
    // ~5 km away
    const current = { lat: 28.66, lng: 77.209 };
    const result = checkGeofence(current, friend, 1);
    expect(result.inside).toBe(false);
    expect(result.distanceKm).toBeGreaterThan(1);
  });

  test("custom radius", () => {
    const current = { lat: 28.63, lng: 77.209 };
    const result = checkGeofence(current, friend, 5);
    expect(result.inside).toBe(true);
  });
});
