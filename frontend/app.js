/* ─────────────────────────────────────────────────────────
 *  app.js — Main frontend logic  (Leaflet + OpenStreetMap)
 *
 *  Features:
 *    • Interactive map — click to set My Home / Friend's Home
 *    • Draggable markers — reposition by dragging
 *    • Geofence circle around friend's home
 *    • Real-time GPS tracking during trips
 *    • Polyline path drawn as you move
 *    • Backend pings every 10 s for geofence checks
 * ───────────────────────────────────────────────────────── */

/* ── DOM References ───────────────────────────────────── */
const $map           = document.getElementById("map");
const $statusDot     = document.getElementById("statusDot");
const $statusText    = document.getElementById("statusText");
const $distValue     = document.getElementById("distValue");
const $radiusValue   = document.getElementById("radiusValue");
const $msgStatus     = document.getElementById("msgStatus");
const $btnStart      = document.getElementById("btnStart");
const $btnStop       = document.getElementById("btnStop");
const $btnSettings   = document.getElementById("btnSettings");
const $btnSetMyHome  = document.getElementById("btnSetMyHome");
const $btnSetFriend  = document.getElementById("btnSetFriend");
const $btnLocateMe   = document.getElementById("btnLocateMe");
const $myHomeCoords  = document.getElementById("myHomeCoords");
const $friendCoords  = document.getElementById("friendCoords");
const $settingsModal = document.getElementById("settingsModal");
const $btnSave       = document.getElementById("btnSaveSettings");
const $btnClose      = document.getElementById("btnCloseSettings");
const $toast         = document.getElementById("toast");
const $searchInput   = document.getElementById("searchInput");
const $btnSearch     = document.getElementById("btnSearch");
const $searchResults = document.getElementById("searchResults");

/* ── State ────────────────────────────────────────────── */
let searchDebounce   = null;
let searchMarker     = null;   // temporary pin for search result
let map             = null;
let myHomeMarker    = null;
let friendMarker    = null;
let currentMarker   = null;   // blue GPS dot during trip
let geofenceCircle  = null;
let pathLine        = null;
let watchId         = null;
let updateTimer     = null;
let latestPosition  = null;
let tripActive      = false;
let pathCoords      = [];
let pickMode        = null;   // null | "myHome" | "friend"

let settings = {
  myHomeLat:     0,
  myHomeLng:     0,
  friendLat:     0,
  friendLng:     0,
  friendNumber:  "",
  radiusKm:      CONFIG.DEFAULT_RADIUS_KM,
  customMessage: "",
  tripStartMessage: "",
};

/* ── Custom Leaflet Icons ─────────────────────────────── */
function createIcon(color, emoji) {
  return L.divIcon({
    className: "",
    html: `<div style="
      display:flex; align-items:center; justify-content:center;
      width:36px; height:36px; border-radius:50%;
      background:${color}; color:#fff; font-size:18px;
      border:3px solid #fff; box-shadow:0 2px 8px rgba(0,0,0,0.3);
    ">${emoji}</div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    popupAnchor: [0, -20],
  });
}

const ICONS = {
  myHome:  createIcon("#4285F4", "🏠"),
  friend:  createIcon("#e74c3c", "🏠"),
  current: createIcon("#25d366", "📍"),
};

/* ═══════════════════════════════════════════════════════
 *  MAP INITIALISATION  (Leaflet + OpenStreetMap)
 * ═══════════════════════════════════════════════════════ */
function initMap(centerLat, centerLng) {
  map = L.map("map", {
    center: [centerLat, centerLng],
    zoom: CONFIG.MAP_ZOOM,
    zoomControl: true,
  });

  // Free OpenStreetMap tile layer — no API key needed
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  }).addTo(map);

  // ── Map click handler for setting locations ──
  map.on("click", onMapClick);
}

/* ═══════════════════════════════════════════════════════
 *  MARKER MANAGEMENT
 * ═══════════════════════════════════════════════════════ */

/** Place or move the "My Home" marker (blue) */
function placeMyHomeMarker(lat, lng) {
  if (myHomeMarker) {
    myHomeMarker.setLatLng([lat, lng]);
  } else {
    myHomeMarker = L.marker([lat, lng], {
      icon: ICONS.myHome,
      draggable: true,
      title: "My Home",
    }).addTo(map);

    myHomeMarker.bindPopup("<b>🏠 My Home</b><br>Drag to reposition");

    myHomeMarker.on("dragend", () => {
      const pos = myHomeMarker.getLatLng();
      settings.myHomeLat = pos.lat;
      settings.myHomeLng = pos.lng;
      updateCoordDisplay();
      saveSettingsToBackend();
      toast("My Home location updated!");
    });
  }

  settings.myHomeLat = lat;
  settings.myHomeLng = lng;
  updateCoordDisplay();
}

/** Place or move the "Friend's Home" marker (red) + geofence circle */
function placeFriendMarker(lat, lng) {
  if (friendMarker) {
    friendMarker.setLatLng([lat, lng]);
  } else {
    friendMarker = L.marker([lat, lng], {
      icon: ICONS.friend,
      draggable: true,
      title: "Friend's Home",
    }).addTo(map);

    friendMarker.bindPopup("<b>🏠 Friend's Home</b><br>Drag to reposition");

    friendMarker.on("dragend", () => {
      const pos = friendMarker.getLatLng();
      settings.friendLat = pos.lat;
      settings.friendLng = pos.lng;
      placeGeofenceCircle(pos.lat, pos.lng);
      updateCoordDisplay();
      saveSettingsToBackend();
      toast("Friend's Home location updated!");
    });
  }

  settings.friendLat = lat;
  settings.friendLng = lng;
  placeGeofenceCircle(lat, lng);
  updateCoordDisplay();
}

/** Draw / update the geofence circle around friend's home */
function placeGeofenceCircle(lat, lng) {
  const radiusMetres = settings.radiusKm * 1000;

  if (geofenceCircle) {
    geofenceCircle.setLatLng([lat, lng]);
    geofenceCircle.setRadius(radiusMetres);
  } else {
    geofenceCircle = L.circle([lat, lng], {
      radius: radiusMetres,
      color: "#128c7e",
      fillColor: "#25d366",
      fillOpacity: 0.12,
      weight: 2,
    }).addTo(map);
  }
}

/** Place / move the blue GPS "current position" dot */
function placeCurrentMarker(lat, lng) {
  if (currentMarker) {
    currentMarker.setLatLng([lat, lng]);
  } else {
    currentMarker = L.marker([lat, lng], {
      icon: ICONS.current,
      zIndexOffset: 1000,
    }).addTo(map);
    currentMarker.bindPopup("<b>📍 You are here</b>");
  }
}

/* ═══════════════════════════════════════════════════════
 *  LOCATION SEARCH  (Nominatim — free, no API key)
 * ═══════════════════════════════════════════════════════ */

/**
 * Query the Nominatim geocoding API and return results.
 * Rate-limit: 1 request/sec (we debounce at 500 ms).
 */
async function searchLocation(query) {
  if (!query || query.trim().length < 2) return [];

  const url = `https://nominatim.openstreetmap.org/search?` +
    `format=json&q=${encodeURIComponent(query)}&limit=6&addressdetails=1` +
    `&countrycodes=in&viewbox=74.0,18.5,78.5,11.5&bounded=0`;

  const res = await fetch(url, {
    headers: { "Accept-Language": "en" },
  });
  if (!res.ok) return [];
  return res.json();
}

/** Render search results into the dropdown */
function renderSearchResults(results) {
  $searchResults.innerHTML = "";

  if (results.length === 0) {
    $searchResults.innerHTML = `<li class="search-no-results">No results found</li>`;
    $searchResults.classList.remove("hidden");
    return;
  }

  results.forEach((r) => {
    const li = document.createElement("li");
    li.innerHTML = `
      <span class="result-icon">📍</span>
      <span class="result-text">
        ${r.display_name.split(",").slice(0, 2).join(",")}
        <small>${r.display_name}</small>
      </span>
    `;
    li.addEventListener("click", () => onSearchResultClick(r));
    $searchResults.appendChild(li);
  });

  $searchResults.classList.remove("hidden");
}

/** When a search result is clicked, jump to it on the map */
function onSearchResultClick(result) {
  const lat = parseFloat(result.lat);
  const lng = parseFloat(result.lon);

  // Close dropdown
  $searchResults.classList.add("hidden");
  $searchInput.value = result.display_name.split(",").slice(0, 3).join(",");

  // Place a temporary search marker
  if (searchMarker) map.removeLayer(searchMarker);
  searchMarker = L.marker([lat, lng], {
    icon: L.divIcon({
      className: "",
      html: `<div style="
        display:flex; align-items:center; justify-content:center;
        width:32px; height:32px; border-radius:50%;
        background:#f39c12; color:#fff; font-size:16px;
        border:3px solid #fff; box-shadow:0 2px 8px rgba(0,0,0,0.3);
      ">📌</div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    }),
  }).addTo(map);

  searchMarker.bindPopup(
    `<b>${result.display_name.split(",").slice(0, 2).join(",")}</b><br>` +
    `<button onclick="window._setSearchAsMyHome()" style="margin:4px 2px;padding:4px 10px;border:none;border-radius:6px;background:#4285F4;color:#fff;cursor:pointer;font-size:0.8rem;">Set as My Home</button>` +
    `<button onclick="window._setSearchAsFriend()" style="margin:4px 2px;padding:4px 10px;border:none;border-radius:6px;background:#e74c3c;color:#fff;cursor:pointer;font-size:0.8rem;">Set as Friend's</button>`
  ).openPopup();

  // Store for popup button callbacks
  window._searchResult = { lat, lng };

  map.setView([lat, lng], 16);
}

/** Popup button: set search result as My Home */
window._setSearchAsMyHome = function () {
  const { lat, lng } = window._searchResult;
  placeMyHomeMarker(lat, lng);
  saveSettingsToBackend();
  if (searchMarker) { map.removeLayer(searchMarker); searchMarker = null; }
  toast(`My Home set: ${lat.toFixed(5)}, ${lng.toFixed(5)}`);
  fitBothMarkers();
};

/** Popup button: set search result as Friend's Home */
window._setSearchAsFriend = function () {
  const { lat, lng } = window._searchResult;
  placeFriendMarker(lat, lng);
  saveSettingsToBackend();
  if (searchMarker) { map.removeLayer(searchMarker); searchMarker = null; }
  toast(`Friend's Home set: ${lat.toFixed(5)}, ${lng.toFixed(5)}`);
  fitBothMarkers();
};

/** Trigger a search */
async function doSearch() {
  const query = $searchInput.value.trim();
  if (!query) return;

  $searchResults.innerHTML = `<li class="search-no-results">Searching…</li>`;
  $searchResults.classList.remove("hidden");

  try {
    const results = await searchLocation(query);
    renderSearchResults(results);
  } catch (err) {
    $searchResults.innerHTML = `<li class="search-no-results">Search failed — try again</li>`;
    console.error("Search error:", err);
  }
}

/* ═══════════════════════════════════════════════════════
 *  MAP CLICK — LOCATION PICKING
 * ═══════════════════════════════════════════════════════ */
function onMapClick(e) {
  const { lat, lng } = e.latlng;

  if (pickMode === "myHome") {
    placeMyHomeMarker(lat, lng);
    exitPickMode();
    saveSettingsToBackend();
    toast(`My Home set: ${lat.toFixed(5)}, ${lng.toFixed(5)}`);
    fitBothMarkers();
  } else if (pickMode === "friend") {
    placeFriendMarker(lat, lng);
    exitPickMode();
    saveSettingsToBackend();
    toast(`Friend's Home set: ${lat.toFixed(5)}, ${lng.toFixed(5)}`);
    fitBothMarkers();
  }
  // If pickMode is null, clicking the map does nothing special
}

function enterPickMode(mode) {
  pickMode = mode;
  $map.classList.add("pick-mode");

  // Highlight the active button
  $btnSetMyHome.classList.toggle("active", mode === "myHome");
  $btnSetFriend.classList.toggle("active-friend", mode === "friend");

  if (mode === "myHome") {
    setStatus("idle", "👆 Tap the map to set YOUR home location");
  } else {
    setStatus("idle", "👆 Tap the map to set FRIEND'S home location");
  }
}

function exitPickMode() {
  pickMode = null;
  $map.classList.remove("pick-mode");
  $btnSetMyHome.classList.remove("active");
  $btnSetFriend.classList.remove("active-friend");

  if (!tripActive) {
    setStatus("idle", "Idle — press Start Trip");
  }
}

/** Zoom to fit both markers in view */
function fitBothMarkers() {
  const markers = [];
  if (myHomeMarker) markers.push(myHomeMarker.getLatLng());
  if (friendMarker) markers.push(friendMarker.getLatLng());

  if (markers.length === 2) {
    map.fitBounds(L.latLngBounds(markers).pad(0.3));
  } else if (markers.length === 1) {
    map.setView(markers[0], CONFIG.MAP_ZOOM);
  }
}

/* ═══════════════════════════════════════════════════════
 *  COORDINATE DISPLAY
 * ═══════════════════════════════════════════════════════ */
function updateCoordDisplay() {
  if (settings.myHomeLat && settings.myHomeLng) {
    $myHomeCoords.textContent = `${settings.myHomeLat.toFixed(5)}, ${settings.myHomeLng.toFixed(5)}`;
  } else {
    $myHomeCoords.textContent = 'Not set — tap "Set My Home"';
  }

  if (settings.friendLat && settings.friendLng) {
    $friendCoords.textContent = `${settings.friendLat.toFixed(5)}, ${settings.friendLng.toFixed(5)}`;
  } else {
    $friendCoords.textContent = 'Not set — tap "Set Friend\'s Home"';
  }
}

/* ═══════════════════════════════════════════════════════
 *  GEOLOCATION (GPS)
 * ═══════════════════════════════════════════════════════ */
function startWatching() {
  if (!navigator.geolocation) {
    toast("Geolocation not supported by this browser.");
    return;
  }

  watchId = navigator.geolocation.watchPosition(
    (pos) => {
      latestPosition = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
      };

      placeCurrentMarker(latestPosition.lat, latestPosition.lng);

      // Path polyline
      pathCoords.push([latestPosition.lat, latestPosition.lng]);
      if (pathLine) {
        pathLine.setLatLngs(pathCoords);
      } else {
        pathLine = L.polyline(pathCoords, {
          color: "#4285F4",
          weight: 4,
          opacity: 0.7,
        }).addTo(map);
      }

      map.panTo([latestPosition.lat, latestPosition.lng]);
    },
    (err) => {
      console.error("Geolocation error:", err);
      setStatus("error", `GPS error: ${err.message}`);
    },
    {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 15000,
    }
  );
}

function stopWatching() {
  if (watchId !== null) {
    navigator.geolocation.clearWatch(watchId);
    watchId = null;
  }
}

/* ═══════════════════════════════════════════════════════
 *  GPS → LOCATE ME
 * ═══════════════════════════════════════════════════════ */
function locateMe() {
  if (!navigator.geolocation) {
    toast("Geolocation not supported.");
    return;
  }

  toast("Getting your location…");

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      map.setView([lat, lng], CONFIG.MAP_ZOOM);
      placeCurrentMarker(lat, lng);
      toast(`Located: ${lat.toFixed(5)}, ${lng.toFixed(5)}`);
    },
    (err) => {
      toast(`GPS error: ${err.message}`);
    },
    { enableHighAccuracy: true, timeout: 10000 }
  );
}

/* ═══════════════════════════════════════════════════════
 *  BACKEND COMMUNICATION
 * ═══════════════════════════════════════════════════════ */
async function api(path, method = "GET", body = null) {
  const opts = {
    method,
    headers: { "Content-Type": "application/json" },
  };
  if (body) opts.body = JSON.stringify(body);

  const res = await fetch(`${CONFIG.API_BASE}${path}`, opts);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

async function sendLocationUpdate() {
  if (!latestPosition || !tripActive) return;

  try {
    const data = await api("/api/location/update", "POST", latestPosition);

    $distValue.textContent = `${data.distanceKm.toFixed(2)} km`;

    if (data.messageSent) {
      $msgStatus.textContent = "✅ Sent!";
      setStatus("sent", "Message sent to your friend!");
      toast("🎉 WhatsApp message sent!");
    }
  } catch (err) {
    console.error("Location update failed:", err);
  }
}

/** Save current settings to backend (silent, non-blocking)
 *  @param {boolean} includeNumber - only send friendNumber when user explicitly changed it
 */
async function saveSettingsToBackend(includeNumber = false) {
  try {
    const payload = {
      myHome: { lat: settings.myHomeLat, lng: settings.myHomeLng },
      friendHome: { lat: settings.friendLat, lng: settings.friendLng },
      radiusKm: settings.radiusKm,
      customMessage: settings.customMessage,
      tripStartMessage: settings.tripStartMessage,
    };
    // Only include the phone number when the user explicitly provided a new one
    if (includeNumber && settings.friendNumber) {
      payload.friendNumber = settings.friendNumber;
    }
    await api("/api/settings", "PUT", payload);
  } catch {
    console.warn("Could not save settings to backend.");
  }
}

/* ═══════════════════════════════════════════════════════
 *  TRIP LIFECYCLE
 * ═══════════════════════════════════════════════════════ */
async function startTrip() {
  if (!settings.friendLat || !settings.friendLng) {
    toast("⚠️ Set your friend's home location first!");
    return;
  }

  try {
    const data = await api("/api/trip/start", "POST", {
      radiusKm: settings.radiusKm,
      friendLat: settings.friendLat,
      friendLng: settings.friendLng,
      tripStartMessage: settings.tripStartMessage,
      // friendNumber is NOT sent — backend reads it from stored settings
    });

    tripActive = true;
    pathCoords = [];
    if (pathLine) { map.removeLayer(pathLine); pathLine = null; }

    startWatching();

    // Periodic backend pings
    updateTimer = setInterval(sendLocationUpdate, CONFIG.UPDATE_INTERVAL_MS);

    $btnStart.classList.add("hidden");
    $btnStop.classList.remove("hidden");
    setStatus("tracking", "Tracking your location…");

    if (data.tripStartSent) {
      toast("Trip started! WhatsApp sent to your friend 🚗💬");
    } else {
      toast("Trip started! 🚗");
    }
  } catch (err) {
    toast(`Error: ${err.message}`);
  }
}

async function stopTrip() {
  try {
    await api("/api/trip/end", "POST");
  } catch {
    // may already be ended
  }

  tripActive = false;
  stopWatching();
  clearInterval(updateTimer);

  $btnStop.classList.add("hidden");
  $btnStart.classList.remove("hidden");
  $distValue.textContent = "—";
  $msgStatus.textContent = "Not sent";
  setStatus("idle", "Idle — press Start Trip");
  toast("Trip ended.");
}

/* ═══════════════════════════════════════════════════════
 *  SETTINGS MODAL
 * ═══════════════════════════════════════════════════════ */
async function loadSettings() {
  try {
    const data = await api("/api/settings");
    const s = data.settings;
    if (s) {
      settings.myHomeLat     = s.myHome?.lat ?? 0;
      settings.myHomeLng     = s.myHome?.lng ?? 0;
      settings.friendLat     = s.friendHome?.lat ?? 0;
      settings.friendLng     = s.friendHome?.lng ?? 0;
      settings.friendNumber  = s.friendNumber ?? "";
      settings.friendNumberMasked = s.friendNumberMasked ?? "";
      settings.radiusKm      = s.radiusKm ?? CONFIG.DEFAULT_RADIUS_KM;
      settings.customMessage = s.customMessage ?? "";
      settings.tripStartMessage = s.tripStartMessage ?? "";
    }
  } catch {
    console.warn("Could not load settings from backend, using defaults.");
  }

  $radiusValue.textContent = `${settings.radiusKm} km`;
}

function openSettings() {
  document.getElementById("setMyLat").value      = settings.myHomeLat || "";
  document.getElementById("setMyLng").value      = settings.myHomeLng || "";
  document.getElementById("setFriendLat").value  = settings.friendLat || "";
  document.getElementById("setFriendLng").value  = settings.friendLng || "";
  // Show masked number as placeholder — field is empty so user only fills it to change
  const numInput = document.getElementById("setFriendNum");
  numInput.value = "";
  numInput.placeholder = settings.friendNumberMasked || "whatsapp:+919876543210";
  document.getElementById("setRadius").value     = settings.radiusKm;
  document.getElementById("setTripStartMsg").value = settings.tripStartMessage;
  document.getElementById("setMessage").value    = settings.customMessage;
  $settingsModal.classList.remove("hidden");
}

function closeSettings() {
  $settingsModal.classList.add("hidden");
}

async function saveSettings() {
  const myLat      = parseFloat(document.getElementById("setMyLat").value);
  const myLng      = parseFloat(document.getElementById("setMyLng").value);
  const friendLat  = parseFloat(document.getElementById("setFriendLat").value);
  const friendLng  = parseFloat(document.getElementById("setFriendLng").value);
  const friendNum     = document.getElementById("setFriendNum").value.trim();
  const radiusKm      = parseFloat(document.getElementById("setRadius").value);
  const tripStartMsg  = document.getElementById("setTripStartMsg").value.trim();
  const customMsg     = document.getElementById("setMessage").value.trim();

  // Validate phone number format if a new one was entered
  if (friendNum && !/^whatsapp:\+[1-9]\d{6,14}$/.test(friendNum)) {
    toast("Invalid number format. Use: whatsapp:+91XXXXXXXXXX");
    return;
  }

  if (isNaN(radiusKm) || radiusKm <= 0) {
    toast("Enter a valid radius.");
    return;
  }

  // Update settings object
  if (!isNaN(myLat) && !isNaN(myLng)) {
    settings.myHomeLat = myLat;
    settings.myHomeLng = myLng;
    placeMyHomeMarker(myLat, myLng);
  }
  if (!isNaN(friendLat) && !isNaN(friendLng)) {
    settings.friendLat = friendLat;
    settings.friendLng = friendLng;
    placeFriendMarker(friendLat, friendLng);
  }

  // Only send friendNumber if user entered a new value (not empty = keep existing)
  settings.friendNumber  = friendNum || settings.friendNumber;
  settings.radiusKm      = radiusKm;
  settings.customMessage = customMsg;
  settings.tripStartMessage = tripStartMsg;

  // Update geofence circle radius
  if (geofenceCircle) {
    geofenceCircle.setRadius(radiusKm * 1000);
  }

  $radiusValue.textContent = `${radiusKm} km`;
  updateCoordDisplay();
  fitBothMarkers();

  await saveSettingsToBackend(!!friendNum);
  closeSettings();
  toast("Settings saved! ✅");
}

/* ═══════════════════════════════════════════════════════
 *  UI HELPERS
 * ═══════════════════════════════════════════════════════ */
function setStatus(state, text) {
  $statusDot.className = "status-dot";
  if (state === "tracking") $statusDot.classList.add("tracking");
  else if (state === "sent") $statusDot.classList.add("sent");
  else if (state === "error") $statusDot.classList.add("error");
  $statusText.textContent = text;
}

let toastTimer = null;
function toast(msg) {
  clearTimeout(toastTimer);
  $toast.textContent = msg;
  $toast.classList.remove("hidden");
  $toast.classList.add("show");
  toastTimer = setTimeout(() => {
    $toast.classList.remove("show");
    setTimeout(() => $toast.classList.add("hidden"), 300);
  }, 3000);
}

/* ═══════════════════════════════════════════════════════
 *  BOOT
 * ═══════════════════════════════════════════════════════ */
(async function boot() {
  // 1. Load settings from backend
  await loadSettings();

  // 2. Determine initial map centre
  let startLat = settings.friendLat || settings.myHomeLat || 12.9716;
  let startLng = settings.friendLng || settings.myHomeLng || 77.5946;

  // Try GPS for a better initial centre
  if (navigator.geolocation) {
    try {
      const pos = await new Promise((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 6000,
        })
      );
      startLat = pos.coords.latitude;
      startLng = pos.coords.longitude;
    } catch {
      console.warn("Initial geolocation failed, using saved/default centre.");
    }
  }

  // 3. Create the Leaflet map
  initMap(startLat, startLng);

  // 4. Restore saved markers
  if (settings.myHomeLat && settings.myHomeLng) {
    placeMyHomeMarker(settings.myHomeLat, settings.myHomeLng);
  }
  if (settings.friendLat && settings.friendLng) {
    placeFriendMarker(settings.friendLat, settings.friendLng);
  }

  updateCoordDisplay();
  fitBothMarkers();

  // 5. Wire up UI
  $btnStart.addEventListener("click", startTrip);
  $btnStop.addEventListener("click", stopTrip);
  $btnSettings.addEventListener("click", openSettings);
  $btnClose.addEventListener("click", closeSettings);
  $btnSave.addEventListener("click", saveSettings);

  $btnSetMyHome.addEventListener("click", () => {
    if (pickMode === "myHome") { exitPickMode(); return; }
    enterPickMode("myHome");
  });
  $btnSetFriend.addEventListener("click", () => {
    if (pickMode === "friend") { exitPickMode(); return; }
    enterPickMode("friend");
  });
  $btnLocateMe.addEventListener("click", locateMe);

  // ── Search bar events ──
  $btnSearch.addEventListener("click", doSearch);

  $searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); doSearch(); }
  });

  // Auto-search as you type (debounced 500ms)
  $searchInput.addEventListener("input", () => {
    clearTimeout(searchDebounce);
    const q = $searchInput.value.trim();
    if (q.length < 3) { $searchResults.classList.add("hidden"); return; }
    searchDebounce = setTimeout(doSearch, 500);
  });

  // Close search dropdown when clicking outside
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".search-bar")) {
      $searchResults.classList.add("hidden");
    }
  });

  // Close modal on overlay click
  $settingsModal.addEventListener("click", (e) => {
    if (e.target === $settingsModal) closeSettings();
  });

  // ESC to exit pick mode or close search
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      $searchResults.classList.add("hidden");
      if (pickMode) exitPickMode();
      else closeSettings();
    }
  });
})();
