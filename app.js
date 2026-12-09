/* ============================================================
 * iPhone Profile Generator — Production Grade
 * Version: 4.0 (randomized identifiers, AttachAPN + dual-stack)
 * Based on community best practices (TECSO, AiGptCode, etc.)
 * ============================================================ */

// ---------- داده اپراتورها ----------
const OPERATORS = {
  mci: { name: "همراه اول", apn: "mcinet", auth: "PAP" },
  irancell: { name: "ایرانسل", apn: "mtnirancell", auth: "PAP" },
  rightel: { name: "رایتل", apn: "rightel", auth: "PAP" },
  shatel: { name: "شاتل موبایل", apn: "shatelmobile", auth: "PAP" },
  samantel: { name: "سامان‌تل", apn: "samantel", auth: "PAP" },
  aptel: { name: "آپتل", apn: "aptel", auth: "PAP" },
};

// پیشوند ثابت reverse-DNS. عمداً عمومی است — هیچ نام شخصی یا برندی داخل XML نمی‌رود.
const APP_PREFIX = "com.netprofile.cell";

// ---------- توابع کمکی ----------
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

// ---------- ساخت XML پروفایل (کاملاً تصادفی، Dual-Stack) ----------
function buildProfileXML(opId, op) {
  // ۱. شناسه‌ها هر بار کاملاً تصادفی تولید می‌شوند.
  const randomPart = randomHex(8); // ۱۶ کاراکتر هگز

  const cellId = `${APP_PREFIX}.${opId}.${randomPart}.cell`;
  const profileId = `${APP_PREFIX}.${opId}.${randomPart}.profile`;

  // ۲. UUID کاملاً تصادفی (v4) — نه قطعی.
  const cellUUID = crypto.randomUUID();
  const profileUUID = crypto.randomUUID();

  const apn = xmlEscape(op.apn);
  const auth = xmlEscape(op.auth);

  // ۳. ساختار دقیقاً مطابق مستندات اپل.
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
        <key>AllowedProtocolMask</key><integer>3</integer>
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

// ---------- وضعیت برنامه ----------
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

// ---------- راه‌اندازی: از قبل همه پروفایل‌ها را می‌سازیم ----------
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

// ---------- دانلود (همگام داخل کلیک) ----------
function triggerInstall(xml) {
  // این MIME type است که پنجره نصب پروفایل را در iOS باز می‌کند.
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

  // همه چیز اینجا همگام است — سافاری آن را بخشی از کلیک کاربر می‌بیند.
  triggerInstall(xml);
  setStatus(
    '<i class="fa-solid fa-circle-check"></i>دانلود شد — Allow بزنید و در Settings نصب کنید',
    "success",
  );
});

init();
