/* ============================================================
 * iPhone Profile Generator — fully client-side
 * Version: 3.0 (cellular-only, AttachAPN structure)
 * ============================================================ */

// ---------- Operator data ----------
const OPERATORS = {
  mci: { name: "همراه اول", apn: "mcinet", auth: "PAP" },
  irancell: { name: "ایرانسل", apn: "mtnirancell", auth: "PAP" },
  rightel: { name: "رایتل", apn: "rightel", auth: "PAP" },
  shatel: { name: "شاتل موبایل", apn: "shatelmobile", auth: "PAP" },
  samantel: { name: "سامان‌تل", apn: "samantel", auth: "PAP" },
  aptel: { name: "آپتل", apn: "aptel", auth: "PAP" },
};

// Fixed namespace for deterministic UUIDv5. Never change after deployment.
const NAMESPACE_UUID = "3f6b2e8a-1c4d-4f7b-9e2a-8d5c1b4a7f3e";

// Fixed reverse-DNS prefix. Deliberately generic.
const APP_PREFIX = "com.sysprofile.net";

// ---------- Crypto helpers ----------
function uuidToBytes(uuid) {
  const hex = uuid.replace(/-/g, "");
  const out = new Uint8Array(16);
  for (let i = 0; i < 16; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

function bytesToUuid(bytes) {
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function uuidV5(name, namespaceUuid) {
  const ns = uuidToBytes(namespaceUuid);
  const nm = new TextEncoder().encode(name);
  const buf = new Uint8Array(ns.length + nm.length);
  buf.set(ns, 0);
  buf.set(nm, ns.length);

  const hash = await crypto.subtle.digest("SHA-1", buf);
  const bytes = new Uint8Array(hash).slice(0, 16);

  bytes[6] = (bytes[6] & 0x0f) | 0x50; // version 5
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 10
  return bytesToUuid(bytes);
}

function randomHex(nBytes) {
  const arr = new Uint8Array(nBytes);
  crypto.getRandomValues(arr);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// ---------- Per-device salt ----------
const SALT_KEY = "_iphone_profile_salt";

function getOrCreateSalt() {
  let s = localStorage.getItem(SALT_KEY);
  if (!s || s.length < 32) {
    s = randomHex(24);
    localStorage.setItem(SALT_KEY, s);
  }
  return s;
}

// ---------- XML helpers ----------
function xmlEscape(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// ---------- Profile builder (cellular only, AttachAPN structure) ----------
async function buildProfileXML(opId, op, salt) {
  const cellId = `${APP_PREFIX}.${opId}.cellular`;
  const profileId = `${APP_PREFIX}.${opId}.profile`;

  const cellUUID = await uuidV5(`${cellId}|${salt}`, NAMESPACE_UUID);
  const profileUUID = await uuidV5(`${profileId}|${salt}`, NAMESPACE_UUID);

  const apn = xmlEscape(op.apn);
  const auth = xmlEscape(op.auth);

  // Correct structure per Apple documentation:
  // https://developer.apple.com/documentation/devicemanagement/cellular
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>AttachAPN</key>
      <dict>
        <key>Name</key><string>${apn}</string>
        <key>AuthenticationType</key><string>${auth}</string>
      </dict>
      <key>PayloadType</key><string>com.apple.cellular</string>
      <key>PayloadVersion</key><integer>1</integer>
      <key>PayloadIdentifier</key><string>${cellId}</string>
      <key>PayloadUUID</key><string>${cellUUID}</string>
      <key>PayloadDisplayName</key><string>Cellular Network</string>
      <key>EnableXLAT464</key><true/>
      <key>Enable5G</key><true/>
      <key>Enable5GStandalone</key><false/>
    </dict>
  </array>
  <key>PayloadDisplayName</key><string>Network Profile</string>
  <key>PayloadDescription</key><string>Cellular network settings</string>
  <key>PayloadIdentifier</key><string>${profileId}</string>
  <key>PayloadUUID</key><string>${profileUUID}</string>
  <key>PayloadVersion</key><integer>1</integer>
  <key>PayloadType</key><string>Configuration</string>
  <key>PayloadOrganization</key><string>Network</string>
  <key>PayloadRemovalDisallowed</key><false/>
</dict>
</plist>`;
}

// ---------- App state ----------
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

// ---------- Init ----------
async function init() {
  for (const [id, op] of Object.entries(OPERATORS)) {
    const opt = document.createElement("option");
    opt.value = id;
    opt.textContent = op.name;
    opSelect.appendChild(opt);
  }

  setReady(false);
  try {
    const salt = getOrCreateSalt();
    for (const [id, op] of Object.entries(OPERATORS)) {
      const xml = await buildProfileXML(id, op, salt);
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

// ---------- Download ----------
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
