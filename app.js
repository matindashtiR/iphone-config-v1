/* ============================================================
 * iPhone Profile Generator — Optimized for Stability
 * Version: 6.0
 *
 * Key Features:
 * - Persistent, per-device unique UUIDs (via localStorage)
 * - Apple-compliant Cellular payload (APNs + AttachAPN)
 * - Dual-stack IPv4/IPv6 support
 * - No extraneous VPN/Proxy payloads to cause conflicts
 * ============================================================ */

// ---------- Operator Data ----------
const OPERATORS = {
  mci: { name: "همراه اول", apn: "mcinet", auth: "CHAP" },
  irancell: { name: "ایرانسل", apn: "mtnirancell", auth: "PAP" },
  rightel: { name: "رایتل", apn: "rightel", auth: "PAP" },
  shatel: { name: "شاتل موبایل", apn: "shatelmobile", auth: "PAP" },
  samantel: { name: "سامان‌تل", apn: "samantel", auth: "PAP" },
  aptel: { name: "آپتل", apn: "aptel", auth: "PAP" },
};

const APP_PREFIX = "com.netprofile.cell";
const STORAGE_KEY = "netprofile.ids.v6"; // Use a new key for the improved version

// ---------- Helper Functions ----------
function randomHex(nBytes) {
  const arr = new Uint8Array(nBytes);
  crypto.getRandomValues(arr);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function xmlEscape(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// ---------- Persistent Device Identifier ----------
// Ensures the same device reuses its UUID, preventing duplicate profiles
// and making the identifier stable for a given browser/device combo.
function getOrCreateDeviceId(opId) {
  let store = {};
  try {
    store = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch (e) {
    /* localStorage may be unavailable or corrupted */
  }

  if (!store[opId]) {
    store[opId] = {
      cellUuid: crypto.randomUUID(),
      profileUuid: crypto.randomUUID(),
      rand: randomHex(8),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch (e) {
      /* ignore quota errors */
    }
  }
  return store[opId];
}

// ---------- Profile Builder (Apple-Compliant) ----------
function buildProfileXML(opId, op) {
  const id = getOrCreateDeviceId(opId);

  const cellId = `${APP_PREFIX}.${opId}.${id.rand}.cell`;
  const profileId = `${APP_PREFIX}.${opId}.${id.rand}.profile`;
  const apn = xmlEscape(op.apn);
  const auth = xmlEscape(op.auth);

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <!-- APNs dictionary for data connections -->
      <key>APNs</key>
      <array>
        <dict>
          <key>Name</key><string>${apn}</string>
          <key>AuthenticationType</key><string>${auth}</string>
          <key>AllowedProtocolMask</key><integer>3</integer>
          <key>AllowedProtocolMaskInRoaming</key><integer>3</integer>
          <key>AllowedProtocolMaskInDomesticRoaming</key><integer>3</integer>
          <key>EnableXLAT464</key><true/>
        </dict>
      </array>
      <!-- AttachAPN dictionary for network attachment -->
      <key>AttachAPN</key>
      <dict>
        <key>Name</key><string>${apn}</string>
        <key>AuthenticationType</key><string>${auth}</string>
        <key>AllowedProtocolMask</key><integer>3</integer>
      </dict>
      <!-- Required Payload Metadata -->
      <key>PayloadType</key><string>com.apple.cellular</string>
      <key>PayloadVersion</key><integer>1</integer>
      <key>PayloadIdentifier</key><string>${cellId}</string>
      <key>PayloadUUID</key><string>${id.cellUuid}</string>
      <key>PayloadDisplayName</key><string>Cellular Network</string>
    </dict>
  </array>
  <!-- Profile Metadata -->
  <key>PayloadDisplayName</key><string>Network Profile</string>
  <key>PayloadDescription</key><string>Cellular network settings</string>
  <key>PayloadIdentifier</key><string>${profileId}</string>
  <key>PayloadUUID</key><string>${id.profileUuid}</string>
  <key>PayloadVersion</key><integer>1</integer>
  <key>PayloadType</key><string>Configuration</string>
  <key>PayloadOrganization</key><string>Network</string>
  <key>PayloadRemovalDisallowed</key><false/>
</dict>
</plist>`;
}

// ---------- App State & UI Logic ----------
const profiles = new Map();
const $ = (id) => document.getElementById(id);
const opSelect = $("operator");
const form = $("genForm");
const btn = $("genBtn");
const statusEl = $("status");

function setStatus(msg, kind = "") {
  statusEl.className = "status" + (kind ? " " + kind : "");
  statusEl.innerHTML = msg;
}

function setReady(ready) {
  btn.disabled = !ready;
  btn.innerHTML = ready
    ? '<i class="fa-solid fa-bolt"></i><span>ساخت پروفایل</span>'
    : '<i class="fa-solid fa-spinner fa-spin"></i><span>آماده‌سازی…</span>';
}

function init() {
  for (const [id, op] of Object.entries(OPERATORS)) {
    const opt = document.createElement("option");
    opt.value = id;
    opt.textContent = op.name;
    opSelect.appendChild(opt);
  }

  setReady(false);
  try {
    for (const [id, op] of Object.entries(OPERATORS)) {
      const xml = buildProfileXML(id, op);
      profiles.set(id, xml);
    }
    setReady(true);
    setStatus(
      '<i class="fa-solid fa-circle-check"></i>آماده است — یک اپراتور انتخاب کنید',
      "success",
    );
    setTimeout(() => setStatus(""), 2500);
  } catch (err) {
    console.error(err);
    setStatus(
      '<i class="fa-solid fa-circle-xmark"></i>خطا در آماده‌سازی: ' +
        err.message,
      "error",
    );
  }
}

function triggerInstall(xml) {
  const blob = new Blob([xml], { type: "application/x-apple-aspen-config" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "profile.mobileconfig";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const opId = opSelect.value;
  if (!opId) {
    setStatus(
      '<i class="fa-solid fa-triangle-exclamation"></i>اپراتور را انتخاب کنید',
      "error",
    );
    return;
  }
  const xml = profiles.get(opId);
  if (!xml) {
    setStatus(
      '<i class="fa-solid fa-circle-xmark"></i>پروفایل آماده نیست',
      "error",
    );
    return;
  }
  triggerInstall(xml);
  setStatus(
    '<i class="fa-solid fa-circle-check"></i>دانلود شد — Allow بزنید و در Settings نصب کنید',
    "success",
  );
});

init();
