// ─────────────────────────────────────────────────────────────
// Playroom configuration — the ONLY file you edit to deploy.
// Replace every "YOUR_..." value (see README).
//
// • The Firebase browser config is NOT a secret. Security comes from
//   Anonymous Auth + database.rules.json.
// • NEVER put the Cloudinary API key/secret here. They live ONLY in
//   Google Apps Script → Project Settings → Script Properties.
// • Any service left as "YOUR_..." is treated as "not configured" and
//   the related feature is disabled gracefully.
// ─────────────────────────────────────────────────────────────
export const CONFIG = {
  firebase: {
    apiKey: "YOUR_API_KEY",
    authDomain: "YOUR_PROJECT.firebaseapp.com",
    databaseURL: "YOUR_DATABASE_URL",
    projectId: "YOUR_PROJECT_ID",
    appId: "YOUR_APP_ID"
  },

  cloudinary: {
    cloudName: "YOUR_CLOUD_NAME",
    uploadPreset: "YOUR_UNSIGNED_PRESET",
    rootFolder: "Playroom"          // photos go to Playroom/rooms/<ROOM>/...
  },

  appsScript: {
    cleanupEndpoint: "YOUR_APPS_SCRIPT_WEB_APP_URL"
  },

  // Google Sheets → File → Share → Publish to web → (tab) → CSV
  sheets: {
    mostLikely:     "YOUR_CSV_URL",
    wheelTasks:     "YOUR_CSV_URL",
    movieEmoji:     "YOUR_CSV_URL",
    movieClues:     "YOUR_CSV_URL",
    movieRapidFire: "YOUR_CSV_URL",
    truthDare:      "YOUR_CSV_URL",
    guessFriend:    "YOUR_CSV_URL",
    thisOrThat:     "YOUR_CSV_URL",
    impostorWords:  "YOUR_CSV_URL",
    roastCompliment:"YOUR_CSV_URL"
  },

  // Optional: force the base URL used in invite links,
  // e.g. "https://your-username.github.io/Playroom/". Leave "" to auto-detect.
  appUrl: "",

  // Practical limits that keep usage inside free tiers.
  limits: {
    maxPlayers: 12,
    minPlayers: 2,
    maxRounds: 30,
    maxHistory: 20,              // history entries kept per room
    roomTTLHours: 24,            // rooms idle longer than this are treated as expired
    hostGraceMs: 35000,          // host offline this long → another player takes over
    playerRemoveMs: 5 * 60000,   // players offline this long are removed by the host
    heartbeatMs: 5 * 60000,      // host refreshes lastActivityAt this often
    reactionCooldownMs: 1500,
    maxRoomsPerHour: 6,          // per browser, client-side
    photoMaxBytes: 2 * 1024 * 1024,
    photoSize: 400
  }
};

export const isSet = v => typeof v === 'string' && v.trim() !== '' && !v.trim().startsWith('YOUR_');

export const FEATURES = Object.freeze({
  firebase: isSet(CONFIG.firebase.apiKey) && isSet(CONFIG.firebase.databaseURL) && isSet(CONFIG.firebase.projectId),
  cloudinary: isSet(CONFIG.cloudinary.cloudName) && isSet(CONFIG.cloudinary.uploadPreset),
  cleanup: isSet(CONFIG.appsScript.cleanupEndpoint)
});
