(() => {
  // src/lib/shims/node_crypto.mjs
  var K = new Uint32Array([
    1116352408,
    1899447441,
    3049323471,
    3921009573,
    961987163,
    1508970993,
    2453635748,
    2870763221,
    3624381080,
    310598401,
    607225278,
    1426881987,
    1925078388,
    2162078206,
    2614888103,
    3248222580,
    3835390401,
    4022224774,
    264347078,
    604807628,
    770255983,
    1249150122,
    1555081692,
    1996064986,
    2554220882,
    2821834349,
    2952996808,
    3210313671,
    3336571891,
    3584528711,
    113926993,
    338241895,
    666307205,
    773529912,
    1294757372,
    1396182291,
    1695183700,
    1986661051,
    2177026350,
    2456956037,
    2730485921,
    2820302411,
    3259730800,
    3345764771,
    3516065817,
    3600352804,
    4094571909,
    275423344,
    430227734,
    506948616,
    659060556,
    883997877,
    958139571,
    1322822218,
    1537002063,
    1747873779,
    1955562222,
    2024104815,
    2227730452,
    2361852424,
    2428436474,
    2756734187,
    3204031479,
    3329325298
  ]);
  function rotr(x, n) {
    return x >>> n | x << 32 - n;
  }
  function sha256Bytes(data) {
    const bytes = data instanceof Uint8Array ? data : new TextEncoder().encode(String(data ?? ""));
    const bitLen = bytes.length * 8;
    const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
    const padded = new Uint8Array(paddedLen);
    padded.set(bytes);
    padded[bytes.length] = 128;
    const view = new DataView(padded.buffer);
    const highBits = Math.floor(bitLen / 4294967296);
    const lowBits = bitLen >>> 0;
    view.setUint32(paddedLen - 8, highBits, false);
    view.setUint32(paddedLen - 4, lowBits, false);
    let h0 = 1779033703;
    let h1 = 3144134277;
    let h2 = 1013904242;
    let h3 = 2773480762;
    let h4 = 1359893119;
    let h5 = 2600822924;
    let h6 = 528734635;
    let h7 = 1541459225;
    const w = new Uint32Array(64);
    for (let offset = 0; offset < paddedLen; offset += 64) {
      for (let i = 0; i < 16; i++) {
        w[i] = view.getUint32(offset + i * 4, false);
      }
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ w[i - 15] >>> 3;
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ w[i - 2] >>> 10;
        w[i] = w[i - 16] + s0 + w[i - 7] + s1 >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = e & f ^ ~e & g;
        const temp1 = h + S1 + ch + K[i] + w[i] >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = a & b ^ a & c ^ b & c;
        const temp2 = S0 + maj >>> 0;
        h = g;
        g = f;
        f = e;
        e = d + temp1 >>> 0;
        d = c;
        c = b;
        b = a;
        a = temp1 + temp2 >>> 0;
      }
      h0 = h0 + a >>> 0;
      h1 = h1 + b >>> 0;
      h2 = h2 + c >>> 0;
      h3 = h3 + d >>> 0;
      h4 = h4 + e >>> 0;
      h5 = h5 + f >>> 0;
      h6 = h6 + g >>> 0;
      h7 = h7 + h >>> 0;
    }
    return [h0, h1, h2, h3, h4, h5, h6, h7].map((v) => v.toString(16).padStart(8, "0")).join("");
  }
  function randomUUID() {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
      return globalThis.crypto.randomUUID();
    }
    const bytes = new Uint8Array(16);
    if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === "function") {
      globalThis.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    bytes[6] = bytes[6] & 15 | 64;
    bytes[8] = bytes[8] & 63 | 128;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  function createHash(_alg) {
    const chunks = [];
    return {
      update(data) {
        chunks.push(data instanceof Uint8Array ? data : new TextEncoder().encode(String(data ?? "")));
        return this;
      },
      digest(enc) {
        const total = chunks.reduce((sum, c) => sum + c.length, 0);
        const merged = new Uint8Array(total);
        let offset = 0;
        for (const c of chunks) {
          merged.set(c, offset);
          offset += c.length;
        }
        const hex = sha256Bytes(merged);
        if (enc === "hex" || !enc) return hex;
        if (enc === "base64") {
          const bytes = new Uint8Array(hex.match(/.{2}/g).map((h) => parseInt(h, 16)));
          let bin = "";
          for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
          return btoa(bin);
        }
        return hex;
      }
    };
  }

  // src/lib/domain.mjs
  var STATUSES = ["Available", "Checked out", "In repair", "Broken", "Lost", "Retired", "Disposed", "Sold"];
  var STAFF_STATUSES = ["Active", "Offboarded"];
  var DEFAULT_SETTINGS = {
    sites: ["Demo Office A", "Demo Office B", "Demo Office C", "Remote Hub"],
    categories: ["Laptop", "Mac", "Monitor", "PC", "Workstation", "Server", "Audio", "Peripheral", "Other"],
    departments: ["Design", "Engineering", "Operations", "IT", "Finance", "People", "Marketing", "Sales"],
    locations: ["Demo Office A - Floor 3", "Demo Office A - IT Cage", "Demo Office B - Studio", "Demo Office C - Hub", "Remote / Home"]
  };
  var DEFAULT_HARDWARE = {
    roles: [],
    policies: {},
    titleMappings: {},
    titleDepartmentMappings: {},
    seniorityMappings: {},
    staffMappings: {},
    assessments: {},
    physicalConditions: {},
    deviceSpecifications: {},
    workContexts: {},
    upgrades: {},
    journalEntries: {},
    requests: []
  };
  var JOURNAL_KINDS = ["note", "upgrade"];
  var JOURNAL_LIMIT = 100;
  var DomainError = class extends Error {
    constructor(code, status = 400) {
      super(code);
      this.code = code;
      this.status = status;
    }
  };
  var bad = (code, status) => {
    throw new DomainError(code, status);
  };
  var plain = (v) => v && typeof v === "object" && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
  var exact = (v, keys) => {
    if (!plain(v) || Object.keys(v).some((k) => !keys.includes(k)) || keys.some((k) => !(k in v))) {
      bad("INVALID_INPUT");
    }
  };
  var string = (v, max = 120, required = true) => {
    if (typeof v !== "string" || v.length > max || /[\u0000-\u001f\u007f]/.test(v)) bad("INVALID_INPUT");
    const s = v.trim();
    if (required && !s) bad("REQUIRED_FIELD");
    return s;
  };
  var multiline = (v, max = 2e3, required = false) => {
    if (typeof v !== "string" || v.length > max || v.includes("\0")) bad("INVALID_INPUT");
    const s = v.trim();
    if (required && !s) bad("REQUIRED_FIELD");
    return s;
  };
  var dateString = (v) => {
    if (typeof v !== "string" || v.length > 10 || /[\u0000-\u001f\u007f]/.test(v)) bad("INVALID_INPUT");
    const s = v.trim();
    if (!s) return "";
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) bad("INVALID_DATE");
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() + 1 !== mo || dt.getUTCDate() !== d) {
      bad("INVALID_DATE");
    }
    return s;
  };
  var costValue = (v) => {
    if (v === null || v === "") return null;
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1e9) {
      bad("INVALID_NUMBER");
    }
    return Object.is(v, -0) ? 0 : v;
  };
  var perfRateValue = (v) => {
    if (v === null || v === "") return null;
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 100) {
      bad("INVALID_NUMBER");
    }
    return Object.is(v, -0) ? 0 : v;
  };
  var norm = (s) => s.trim().toLowerCase();
  function normalizeTag(raw) {
    return String(raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  }
  var pick = (list, idVal, code) => {
    const x = list.find((r) => r.id === idVal);
    if (!x) bad(code, 404);
    return x;
  };
  var uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  var id = (v) => {
    if (typeof v !== "string" || !uuid.test(v)) bad("INVALID_ID");
    return v;
  };
  var enumValue = (v, values) => {
    if (!values.includes(v)) bad("INVALID_STATUS");
    return v;
  };
  var email = (v, required = true) => {
    const s = string(v, 254, required).toLowerCase();
    if (!s) return "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) bad("INVALID_EMAIL");
    return s;
  };
  var active = (s) => s.assets.filter((a) => !a.deletedAt);
  var SERIAL_EXEMPT_STATUSES = /* @__PURE__ */ new Set(["Sold", "Disposed", "Retired"]);
  function checkAssetUnique(s, a, existing = null, restoreOpts = null) {
    const targetTag = normalizeTag(a.tag);
    if (!targetTag) bad("INVALID_TAG");
    const tagChanged = !existing || normalizeTag(existing.tag) !== targetTag;
    const serialChanged = !existing || norm(existing.serial || "") !== norm(a.serial || "");
    const deletedAtMs = restoreOpts?.deletedAt ? Date.parse(restoreOpts.deletedAt) : NaN;
    const allowLegacyTag = Boolean(restoreOpts?.allowLegacyTag);
    const allowLegacySerial = Boolean(restoreOpts?.allowLegacySerial);
    for (const other of active(s)) {
      if (other.id === a.id) continue;
      const otherPreExisted = Number.isFinite(deletedAtMs) && Number.isFinite(Date.parse(other.updatedAt)) && Date.parse(other.updatedAt) <= deletedAtMs;
      if (tagChanged && normalizeTag(other.tag) === targetTag) {
        if (!(allowLegacyTag || otherPreExisted)) bad("DUPLICATE_TAG", 409);
      }
      if (serialChanged && a.serial && other.serial && !SERIAL_EXEMPT_STATUSES.has(a.status) && !SERIAL_EXEMPT_STATUSES.has(other.status) && norm(other.serial) === norm(a.serial)) {
        if (!(allowLegacySerial || otherPreExisted)) bad("DUPLICATE_SERIAL", 409);
      }
    }
  }
  function checkStaffUnique(s, staff) {
    for (const other of s.staff) {
      if (other.id === staff.id) continue;
      if (norm(other.email) === norm(staff.email)) bad("DUPLICATE_EMAIL", 409);
      if (staff.staffCode && other.staffCode && norm(other.staffCode) === norm(staff.staffCode)) {
        bad("DUPLICATE_STAFF_CODE", 409);
      }
    }
  }
  var assetFields = [
    "tag",
    "serial",
    "category",
    "brand",
    "model",
    "site",
    "location",
    "department",
    "status",
    "purchaseDate",
    "cost",
    "condition",
    "verifyRequired",
    "replacementFixing",
    "eventDates",
    "eventDueDate",
    "lastDeviceHealthCheckDate",
    "performanceRate",
    "deviceHealthCheckNote",
    "notes"
  ];
  function assetData(v) {
    exact(v, assetFields);
    const tag = string(v.tag, 80);
    if (!normalizeTag(tag)) bad("INVALID_TAG");
    return {
      tag,
      serial: string(v.serial, 120, false),
      category: string(v.category, 80),
      brand: string(v.brand, 80, false),
      model: string(v.model, 160),
      site: string(v.site, 80),
      location: string(v.location, 120, false),
      department: string(v.department, 120, false),
      status: enumValue(v.status, STATUSES),
      purchaseDate: dateString(v.purchaseDate),
      cost: costValue(v.cost),
      condition: string(v.condition, 80, false),
      verifyRequired: string(v.verifyRequired, 80, false),
      replacementFixing: string(v.replacementFixing, 160, false),
      eventDates: string(v.eventDates, 80, false),
      eventDueDate: dateString(v.eventDueDate),
      lastDeviceHealthCheckDate: dateString(v.lastDeviceHealthCheckDate),
      performanceRate: perfRateValue(v.performanceRate),
      deviceHealthCheckNote: multiline(v.deviceHealthCheckNote, 1e3, false),
      notes: multiline(v.notes, 2e3, false)
    };
  }
  var staffFields = [
    "name",
    "email",
    "staffCode",
    "site",
    "department",
    "title",
    "employmentType",
    "level",
    "seniority",
    "reportingManager",
    "managerEmail",
    "region",
    "status"
  ];
  function staffData(v) {
    exact(v, staffFields);
    return {
      name: string(v.name, 160),
      email: email(v.email, true),
      staffCode: string(v.staffCode, 40, false),
      site: string(v.site, 80),
      department: string(v.department, 120, false),
      title: string(v.title, 120, false),
      employmentType: string(v.employmentType, 80, false),
      level: string(v.level, 80, false),
      seniority: string(v.seniority, 80, false),
      reportingManager: string(v.reportingManager, 160, false),
      managerEmail: email(v.managerEmail, false),
      region: string(v.region, 80, false),
      status: enumValue(v.status, STAFF_STATUSES)
    };
  }
  function dedupeVocab(list) {
    if (!Array.isArray(list) || list.length > 100) bad("INVALID_INPUT");
    const seen = /* @__PURE__ */ new Set();
    const out = [];
    for (const item of list) {
      const clean = string(item, 80, true);
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(clean);
      }
    }
    return out;
  }
  function mergeVocab(base, extraValues) {
    const seen = /* @__PURE__ */ new Set();
    const out = [];
    for (const raw of [...base, ...extraValues]) {
      if (typeof raw !== "string") continue;
      const clean = raw.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(clean);
      }
    }
    return out;
  }
  function capChangeProposals(list, limit = 500) {
    const cleaned = (Array.isArray(list) ? list : []).filter((p) => p && p.status !== "Purged");
    if (cleaned.length <= limit) return cleaned;
    const isProtected = (p) => p.status === "Pending Review" || p.status === "Conflict - Needs Reconciliation";
    const kept = [];
    let nonProtectedKept = 0;
    const protectedCount = cleaned.filter(isProtected).length;
    const nonProtectedBudget = Math.max(0, limit - protectedCount);
    for (const p of cleaned) {
      if (isProtected(p)) {
        kept.push(p);
      } else if (nonProtectedKept < nonProtectedBudget) {
        kept.push(p);
        nonProtectedKept += 1;
      }
    }
    return kept;
  }
  function normalizeState(raw) {
    const s = structuredClone(raw);
    const assets = (s.assets || []).map((a) => ({
      department: "",
      purchaseDate: "",
      cost: null,
      condition: "",
      verifyRequired: "",
      replacementFixing: "",
      eventDates: "",
      eventDueDate: "",
      lastDeviceHealthCheckDate: "",
      performanceRate: null,
      deviceHealthCheckNote: "",
      journal: [],
      ...a,
      journal: Array.isArray(a.journal) ? a.journal : []
    }));
    const staff = (s.staff || []).map((st) => ({
      staffCode: "",
      employmentType: "",
      level: "",
      seniority: "",
      reportingManager: "",
      managerEmail: "",
      region: "",
      ...st
    }));
    const settings = s.settings && plain(s.settings) ? {
      sites: Array.isArray(s.settings.sites) ? s.settings.sites : [...DEFAULT_SETTINGS.sites],
      categories: Array.isArray(s.settings.categories) ? s.settings.categories : [...DEFAULT_SETTINGS.categories],
      departments: Array.isArray(s.settings.departments) ? s.settings.departments : [...DEFAULT_SETTINGS.departments],
      locations: Array.isArray(s.settings.locations) ? s.settings.locations : [...DEFAULT_SETTINGS.locations]
    } : {
      sites: mergeVocab(DEFAULT_SETTINGS.sites, [...assets.map((a) => a.site), ...staff.map((st) => st.site)]),
      categories: mergeVocab(DEFAULT_SETTINGS.categories, assets.map((a) => a.category)),
      departments: mergeVocab(DEFAULT_SETTINGS.departments, [...assets.map((a) => a.department), ...staff.map((st) => st.department)]),
      locations: mergeVocab(DEFAULT_SETTINGS.locations, assets.map((a) => a.location))
    };
    return {
      schema: 3,
      revision: s.revision,
      assets,
      staff,
      activity: Array.isArray(s.activity) ? s.activity : [],
      receipts: Array.isArray(s.receipts) ? s.receipts : [],
      settings,
      changeProposals: capChangeProposals(s.changeProposals, 500),
      staffChangeLogs: Array.isArray(s.staffChangeLogs) ? s.staffChangeLogs.slice(0, 500) : [],
      assetNotes: Array.isArray(s.assetNotes) ? s.assetNotes.slice(0, 500) : [],
      actionLogs: Array.isArray(s.actionLogs) ? s.actionLogs.slice(0, 500) : [],
      specialLogs: Array.isArray(s.specialLogs) ? s.specialLogs.slice(0, 500) : [],
      logVersions: Array.isArray(s.logVersions) ? s.logVersions.slice(0, 500) : [],
      dismissedNotifications: Array.isArray(s.dismissedNotifications) ? s.dismissedNotifications.slice(0, 500) : [],
      recycleBin: Array.isArray(s.recycleBin) ? s.recycleBin.slice(0, 200) : [],
      reconciliationSessions: Array.isArray(s.reconciliationSessions) ? s.reconciliationSessions.slice(0, 5) : [],
      importProfiles: Array.isArray(s.importProfiles) ? s.importProfiles : [],
      staffImportSessions: Array.isArray(s.staffImportSessions) ? s.staffImportSessions.slice(0, 10) : [],
      arianeImportSessions: Array.isArray(s.arianeImportSessions) ? s.arianeImportSessions.slice(0, 10) : [],
      hardware: plain(s.hardware) ? { ...structuredClone(DEFAULT_HARDWARE), ...s.hardware } : structuredClone(DEFAULT_HARDWARE)
    };
  }
  function computeLifecycle(asset, asOf = /* @__PURE__ */ new Date()) {
    const cat = String(asset?.category || "").toLowerCase();
    let usefulLifeYears = 3;
    if (/monitor|display/.test(cat)) usefulLifeYears = 5;
    else if (/server|workstation/.test(cat)) usefulLifeYears = 4;
    else if (/audio|peripheral/.test(cat)) usefulLifeYears = 2;
    if (!asset?.purchaseDate || asset.cost === null || asset.cost === void 0) {
      return { usefulLifeYears, ageYears: null, bookValue: null, stage: "Unknown" };
    }
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(asset.purchaseDate);
    if (!m) return { usefulLifeYears, ageYears: null, bookValue: null, stage: "Unknown" };
    const purchaseMs = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const rawAge = (asOf.getTime() - purchaseMs) / (365.25 * 24 * 60 * 60 * 1e3);
    const ageYears = Math.max(0, Number(rawAge.toFixed(2)));
    const accum = Math.min(asset.cost, asset.cost * (ageYears / usefulLifeYears));
    const bookValue = Math.max(0, Number((asset.cost - accum).toFixed(2)));
    const stage = ageYears >= usefulLifeYears ? "End of Life" : ageYears < 1 ? "New" : "Active";
    return { usefulLifeYears, ageYears, bookValue, stage };
  }
  function assignmentInvariant(a) {
    if (a.staffId !== null !== (a.status === "Checked out")) bad("ASSIGNMENT_STATUS_CONFLICT", 409);
  }
  function canonical(v) {
    if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
    if (plain(v)) return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canonical(v[k])).join(",") + "}";
    return JSON.stringify(v);
  }
  function validateEnvelope(v) {
    exact(v, ["requestId", "expectedRevision", "command"]);
    id(v.requestId);
    if (!Number.isSafeInteger(v.expectedRevision) || v.expectedRevision < 1) bad("INVALID_REVISION");
    exact(v.command, ["type", "data"]);
    if (typeof v.command.type !== "string" || !plain(v.command.data)) bad("INVALID_INPUT");
    return v;
  }
  function publicState(s) {
    return {
      revision: s.revision,
      assets: s.assets,
      staff: s.staff,
      activity: s.activity,
      settings: s.settings
    };
  }
  function receiptFor(s, requestId) {
    return s.receipts.find((r) => r.id === requestId) || null;
  }
  function diffRecords(prev, next, fields) {
    const changes = [];
    for (const [key, label] of fields) {
      const oldVal = prev?.[key] ?? "";
      const newVal = next?.[key] ?? "";
      if (String(oldVal) !== String(newVal)) {
        changes.push({ field: label, oldValue: String(oldVal), newValue: String(newVal) });
      }
    }
    return changes;
  }
  var ASSET_DIFF_FIELDS = [
    ["tag", "Asset Tag ID"],
    ["serial", "Serial No"],
    ["category", "Category"],
    ["brand", "Brand"],
    ["model", "Description / Model"],
    ["site", "Site"],
    ["location", "Location"],
    ["department", "Department"],
    ["status", "Status"],
    ["purchaseDate", "Purchase Date"],
    ["cost", "Cost (NZD)"],
    ["condition", "Condition"],
    ["verifyRequired", "Verify Required"],
    ["replacementFixing", "Replacement/Fixing"],
    ["eventDates", "Event Dates"],
    ["eventDueDate", "Event Due Date"],
    ["lastDeviceHealthCheckDate", "Last Device Health Check Date"],
    ["performanceRate", "Performance Rate (%)"],
    ["deviceHealthCheckNote", "Device Health Check Note"],
    ["notes", "Notes"]
  ];
  var STAFF_DIFF_FIELDS = [
    ["name", "Name"],
    ["email", "Email"],
    ["staffCode", "Staff Code"],
    ["site", "Site"],
    ["department", "Department"],
    ["title", "Title"],
    ["employmentType", "Employment Type"],
    ["level", "Level"],
    ["seniority", "Seniority"],
    ["reportingManager", "Reporting Manager"],
    ["managerEmail", "Manager Email"],
    ["region", "Region"],
    ["status", "Status"]
  ];
  function appendAssetAuditLog(s, asset, reason, rawChanges, beforeSnapshot, now, skip = false) {
    if (skip || !asset) return;
    const fieldsModified = rawChanges.map((c) => c.field).join(", ") || reason;
    const diffSummary = rawChanges.length ? rawChanges.map((c) => `${c.field}: ${c.oldValue || "\u2014"} \u2192 ${c.newValue || "\u2014"}`).join("; ") : `${reason}: ${asset.tag}`;
    let leanBefore = null;
    if (beforeSnapshot) {
      const { journal: _j, ...rest } = beforeSnapshot;
      leanBefore = structuredClone(rest);
    }
    const entry = {
      logId: `CL-${randomUUID().slice(0, 8).toUpperCase()}`,
      assetId: asset.id,
      assetTag: asset.tag,
      deviceName: asset.model || asset.brand || "Hardware Asset",
      site: asset.site || "Global",
      reason,
      status: "Confirmed & Applied",
      timestamp: now,
      confirmedAt: now,
      requestedBy: "Admin",
      confirmedBy: "Admin",
      diffSummary,
      fieldsModified,
      rawChanges,
      beforeSnapshot: leanBefore,
      thread: [],
      threadCount: 0
    };
    s.changeProposals.unshift(entry);
    s.changeProposals = s.changeProposals.slice(0, 500);
  }
  function appendStaffAuditLog(s, staff, action, rawChanges, summary, now) {
    if (!staff) return;
    const diffSummary = rawChanges.length ? rawChanges.map((c) => `${c.field}: ${c.oldValue || "\u2014"} \u2192 ${c.newValue || "\u2014"}`).join("; ") : summary;
    const entry = {
      logId: `SCL-${randomUUID().slice(0, 8).toUpperCase()}`,
      staffId: staff.id,
      staffName: staff.name || "",
      email: staff.email || "",
      staffCode: staff.staffCode || "",
      site: staff.site || "",
      department: staff.department || "",
      action,
      rawChanges,
      changes: rawChanges,
      diffSummary,
      summary: diffSummary,
      timestamp: now,
      performedBy: "Admin",
      actor: "Admin"
    };
    s.staffChangeLogs.unshift(entry);
    s.staffChangeLogs = s.staffChangeLogs.slice(0, 500);
  }
  function chooseMutation(state, envelope, now = (/* @__PURE__ */ new Date()).toISOString(), opts = {}) {
    const v = validateEnvelope(envelope);
    const skipAudit = Boolean(opts?.skipAuditLog);
    const digest = createHash("sha256").update(canonical({ expectedRevision: v.expectedRevision, command: v.command })).digest("hex");
    const previous = receiptFor(state, v.requestId);
    if (previous) {
      if (previous.digest !== digest) bad("REQUEST_ID_REUSED", 409);
      return { state: normalizeState(state), receipt: previous, replay: true };
    }
    if (v.expectedRevision !== state.revision) bad("REVISION_CONFLICT", 409);
    if (state.revision >= Number.MAX_SAFE_INTEGER) bad("REVISION_EXHAUSTED", 409);
    const s = normalizeState(state);
    const d = v.command.data;
    let entity = null;
    let label = "";
    switch (v.command.type) {
      case "asset.create": {
        const a = { id: randomUUID(), ...assetData(d), staffId: null, deletedAt: null, journal: [], updatedAt: now };
        assignmentInvariant(a);
        checkAssetUnique(s, a);
        s.assets.push(a);
        appendAssetAuditLog(
          s,
          a,
          "Direct Asset Registration",
          [{ field: "Asset Tag ID", oldValue: "", newValue: a.tag }, { field: "Status", oldValue: "", newValue: a.status }],
          null,
          now,
          skipAudit
        );
        entity = a.id;
        label = a.tag;
        break;
      }
      case "asset.edit": {
        exact(d, ["id", "fields"]);
        const a = pick(active(s), id(d.id), "ASSET_NOT_FOUND");
        const before = structuredClone(a);
        const next = { ...a, ...assetData(d.fields), updatedAt: now };
        if (a.staffId) {
          const owner = s.staff.find((st) => st.id === a.staffId);
          if (owner) next.department = owner.department;
        }
        assignmentInvariant(next);
        checkAssetUnique(s, next, a);
        Object.assign(a, next);
        const changes = diffRecords(before, a, ASSET_DIFF_FIELDS);
        if (changes.length > 0) {
          appendAssetAuditLog(s, a, "Direct Asset Edit", changes, before, now, skipAudit);
        }
        entity = a.id;
        label = a.tag;
        break;
      }
      case "asset.saveDirect": {
        exact(d, ["id", "fields", "hasStaffChange", "targetStaffId"]);
        if (typeof d.hasStaffChange !== "boolean") bad("INVALID_INPUT");
        if (d.targetStaffId !== null && typeof d.targetStaffId !== "string") bad("INVALID_INPUT");
        const a = pick(active(s), id(d.id), "ASSET_NOT_FOUND");
        const before = structuredClone(a);
        const prevOwner = a.staffId ? s.staff.find((st) => st.id === a.staffId) : null;
        const next = { ...a, ...assetData(d.fields), updatedAt: now };
        let nextOwner = prevOwner;
        if (d.hasStaffChange) {
          const cleanStaffId = d.targetStaffId ? id(d.targetStaffId) : null;
          if (!cleanStaffId) {
            next.staffId = null;
            nextOwner = null;
          } else {
            const staff = pick(s.staff, cleanStaffId, "STAFF_NOT_FOUND");
            if (staff.status !== "Active") bad("STAFF_OFFBOARDED", 409);
            if (!["Available", "Checked out"].includes(next.status)) bad("ASSET_NOT_ASSIGNABLE", 409);
            next.staffId = staff.id;
            next.status = "Checked out";
            next.department = staff.department;
            nextOwner = staff;
          }
        } else if (a.staffId && prevOwner) {
          next.department = prevOwner.department;
        }
        assignmentInvariant(next);
        checkAssetUnique(s, next, a);
        Object.assign(a, next);
        const changes = diffRecords(before, a, ASSET_DIFF_FIELDS);
        if (before.staffId !== a.staffId) {
          changes.unshift({ field: "Assigned to", oldValue: prevOwner?.name || "", newValue: nextOwner?.name || "" });
        }
        if (changes.length > 0) {
          const onlyAssignChanges = before.staffId !== a.staffId && changes.every((c) => ["Assigned to", "Status", "Department"].includes(c.field));
          const reason = onlyAssignChanges ? a.staffId ? "Direct Asset Assignment" : "Direct Asset Unassignment" : "Direct Asset Edit";
          appendAssetAuditLog(s, a, reason, changes, before, now, skipAudit);
        }
        entity = a.id;
        label = a.tag;
        break;
      }
      case "asset.assign": {
        exact(d, ["id", "staffId"]);
        const a = pick(active(s), id(d.id), "ASSET_NOT_FOUND");
        const staff = pick(s.staff, id(d.staffId), "STAFF_NOT_FOUND");
        if (staff.status !== "Active") bad("STAFF_OFFBOARDED", 409);
        if (!["Available", "Checked out"].includes(a.status)) bad("ASSET_NOT_ASSIGNABLE", 409);
        if (a.staffId === staff.id) bad("NO_CHANGE", 409);
        const before = structuredClone(a);
        const prevOwner = a.staffId ? s.staff.find((st) => st.id === a.staffId) : null;
        a.staffId = staff.id;
        a.status = "Checked out";
        a.department = staff.department;
        a.updatedAt = now;
        appendAssetAuditLog(
          s,
          a,
          "Direct Asset Assignment",
          [
            { field: "Assigned to", oldValue: prevOwner?.name || "", newValue: staff.name },
            { field: "Status", oldValue: before.status, newValue: "Checked out" }
          ],
          before,
          now,
          skipAudit
        );
        entity = a.id;
        label = a.tag;
        break;
      }
      case "asset.unassign": {
        exact(d, ["id"]);
        const a = pick(active(s), id(d.id), "ASSET_NOT_FOUND");
        if (!a.staffId) bad("NOT_ASSIGNED", 409);
        const before = structuredClone(a);
        const prevOwner = s.staff.find((st) => st.id === a.staffId);
        a.staffId = null;
        a.status = "Available";
        a.department = "";
        a.updatedAt = now;
        appendAssetAuditLog(
          s,
          a,
          "Direct Asset Unassignment",
          [
            { field: "Assigned to", oldValue: prevOwner?.name || "", newValue: "" },
            { field: "Status", oldValue: before.status, newValue: "Available" }
          ],
          before,
          now,
          skipAudit
        );
        entity = a.id;
        label = a.tag;
        break;
      }
      case "asset.delete": {
        exact(d, ["id"]);
        const a = pick(active(s), id(d.id), "ASSET_NOT_FOUND");
        if (a.staffId) bad("UNASSIGN_FIRST", 409);
        const before = structuredClone(a);
        const aNormTag = normalizeTag(a.tag);
        const aNormSer = a.serial ? norm(a.serial) : "";
        const others = active(s).filter((o) => o.id !== a.id);
        if (aNormTag && others.some((o) => normalizeTag(o.tag) === aNormTag)) {
          a.deletedWithDupTag = true;
        }
        if (aNormSer && !SERIAL_EXEMPT_STATUSES.has(a.status) && others.some((o) => o.serial && !SERIAL_EXEMPT_STATUSES.has(o.status) && norm(o.serial) === aNormSer)) {
          a.deletedWithDupSerial = true;
        }
        a.deletedAt = now;
        a.updatedAt = now;
        appendAssetAuditLog(
          s,
          a,
          "Direct Asset Soft-Delete",
          [{ field: "Deleted", oldValue: "Active", newValue: "Recycle Bin" }],
          before,
          now,
          skipAudit
        );
        entity = a.id;
        label = a.tag;
        break;
      }
      case "asset.restore": {
        exact(d, ["id"]);
        const a = pick(s.assets.filter((x) => x.deletedAt), id(d.id), "ASSET_NOT_FOUND");
        checkAssetUnique(s, a, null, {
          deletedAt: a.deletedAt,
          allowLegacyTag: Boolean(a.deletedWithDupTag),
          allowLegacySerial: Boolean(a.deletedWithDupSerial)
        });
        assignmentInvariant(a);
        a.deletedAt = null;
        delete a.deletedWithDupTag;
        delete a.deletedWithDupSerial;
        a.updatedAt = now;
        appendAssetAuditLog(
          s,
          a,
          "Recycle Bin Restore",
          [{ field: "Deleted", oldValue: "Recycle Bin", newValue: "Active" }],
          null,
          now,
          skipAudit
        );
        entity = a.id;
        label = a.tag;
        break;
      }
      case "asset.notes.set": {
        exact(d, ["id", "notes"]);
        const a = pick(active(s), id(d.id), "ASSET_NOT_FOUND");
        a.notes = multiline(d.notes, 2e3, false);
        a.updatedAt = now;
        entity = a.id;
        label = a.tag;
        break;
      }
      case "asset.journal.add": {
        exact(d, ["id", "kind", "text", "previousSpec", "newSpec", "reason"]);
        const a = pick(active(s), id(d.id), "ASSET_NOT_FOUND");
        if (a.journal.length >= JOURNAL_LIMIT) bad("JOURNAL_LIMIT_REACHED", 409);
        const kind = enumValue(d.kind, JOURNAL_KINDS);
        const text = multiline(d.text, 2e3, kind === "note");
        const previousSpec = string(d.previousSpec, 250, false);
        const newSpec = string(d.newSpec, 250, false);
        const reason = string(d.reason, 250, false);
        if (kind === "upgrade" && !newSpec && !text) bad("REQUIRED_FIELD");
        a.journal.unshift({ id: randomUUID(), at: now, kind, text, previousSpec, newSpec, reason });
        a.updatedAt = now;
        entity = a.id;
        label = a.tag;
        break;
      }
      case "staff.create": {
        const staff = { id: randomUUID(), ...staffData(d), updatedAt: now };
        if (staff.status !== "Active") bad("INVALID_STATUS");
        checkStaffUnique(s, staff);
        s.staff.push(staff);
        appendStaffAuditLog(
          s,
          staff,
          "CREATE",
          [
            { field: "Name", oldValue: "", newValue: staff.name },
            { field: "Email", oldValue: "", newValue: staff.email }
          ],
          `Created staff ${staff.name}`,
          now
        );
        entity = staff.id;
        label = staff.name;
        break;
      }
      case "staff.edit": {
        exact(d, ["id", "fields"]);
        const staff = pick(s.staff, id(d.id), "STAFF_NOT_FOUND");
        const before = structuredClone(staff);
        const prevDept = staff.department;
        const next = { ...staff, ...staffData(d.fields), updatedAt: now };
        if (next.status === "Offboarded" && active(s).some((a) => a.staffId === staff.id)) bad("STAFF_HAS_ASSETS", 409);
        checkStaffUnique(s, next);
        Object.assign(staff, next);
        if (staff.department !== prevDept) {
          for (const a of active(s)) {
            if (a.staffId === staff.id) {
              a.department = staff.department;
              a.updatedAt = now;
            }
          }
        }
        const changes = diffRecords(before, staff, STAFF_DIFF_FIELDS);
        if (changes.length > 0) {
          appendStaffAuditLog(s, staff, staff.status === "Offboarded" && before.status !== "Offboarded" ? "OFFBOARD" : "UPDATE", changes, `Updated staff ${staff.name}`, now);
        }
        entity = staff.id;
        label = staff.name;
        break;
      }
      case "reconciliation.save": {
        exact(d, ["session"]);
        if (!plain(d.session) || typeof d.session.sessionId !== "string" || !d.session.sessionId.trim()) bad("INVALID_INPUT");
        s.reconciliationSessions = [
          d.session,
          ...s.reconciliationSessions.filter((x) => x.sessionId !== d.session.sessionId)
        ].slice(0, 15);
        entity = d.session.sessionId;
        label = String(d.session.sourceFileName || d.session.sessionId);
        break;
      }
      case "reconciliation.delete": {
        exact(d, ["sessionId"]);
        const sessionId = string(d.sessionId, 128);
        const idx = s.reconciliationSessions.findIndex((x) => x.sessionId === sessionId);
        if (idx === -1) bad("SESSION_NOT_FOUND", 404);
        s.reconciliationSessions.splice(idx, 1);
        entity = sessionId;
        label = sessionId;
        break;
      }
      case "ariane.session.save": {
        exact(d, ["session"]);
        if (!plain(d.session) || typeof d.session.sessionId !== "string" || !d.session.sessionId.trim()) bad("INVALID_INPUT");
        const exp = Date.parse(d.session.expiresAtUtc);
        if (typeof d.session.expiresAtUtc !== "string" || !Number.isFinite(exp)) bad("INVALID_INPUT");
        s.arianeImportSessions = [
          d.session,
          ...s.arianeImportSessions.filter((x) => x.sessionId !== d.session.sessionId)
        ].slice(0, 15);
        entity = d.session.sessionId;
        label = "Ariane import preview";
        break;
      }
      case "ariane.identity.confirm": {
        exact(d, ["sessionId", "staffId", "employeeIdCode", "reason"]);
        const sessionId = string(d.sessionId, 128);
        const sess = s.arianeImportSessions.find((x) => x.sessionId === sessionId);
        const exp = Date.parse(sess?.expiresAtUtc);
        if (!sess || !Number.isFinite(exp) || exp <= Date.parse(now)) bad("SESSION_NOT_FOUND", 404);
        if (sess.claimed || sess.dbRevision !== s.revision) bad("STALE_SESSION", 409);
        const staff = pick(s.staff, id(d.staffId), "STAFF_NOT_FOUND");
        const code = string(d.employeeIdCode, 30).toUpperCase();
        if (staff.staffCode && norm(staff.staffCode) !== norm(code)) bad("CONFIRMED_CODE_OVERWRITE_BLOCKED", 409);
        if (s.staff.some((o) => o.id !== staff.id && o.staffCode && norm(o.staffCode) === norm(code))) {
          bad("DUPLICATE_STAFF_CODE", 409);
        }
        const prevCode = staff.staffCode || "";
        staff.staffCode = code;
        staff.updatedAt = now;
        sess.dbRevision = s.revision + 1;
        appendStaffAuditLog(
          s,
          staff,
          "IDENTITY_CONFIRM",
          [{ field: "Staff Code", oldValue: prevCode, newValue: code }],
          `Confirmed identity link for ${staff.name}`,
          now
        );
        entity = staff.id;
        label = staff.name;
        break;
      }
      case "ariane.commit": {
        exact(d, ["sessionId", "selectedRows"]);
        const sessionId = string(d.sessionId, 128);
        const sess = s.arianeImportSessions.find((x) => x.sessionId === sessionId);
        const exp = Date.parse(sess?.expiresAtUtc);
        if (!sess || !Number.isFinite(exp) || exp <= Date.parse(now)) bad("SESSION_NOT_FOUND", 404);
        if (sess.claimed || sess.dbRevision !== s.revision) bad("STALE_SESSION", 409);
        const selectedSet = Array.isArray(d.selectedRows) ? new Set(d.selectedRows.map(Number)) : null;
        const ar = sess.assignmentResults || {};
        let appliedCount = 0;
        let skippedCount = 0;
        for (const bucket of ["new_proposed", "proposed_reassignment"]) {
          for (const row of ar[bucket] || []) {
            if (selectedSet && !selectedSet.has(row.rowNum)) continue;
            const asset = active(s).find((a) => normalizeTag(a.tag) === normalizeTag(row.assetTag));
            const staff = s.staff.find((st) => st.id === row.staffId && st.status === "Active");
            if (!asset || !staff || !["Available", "Checked out"].includes(asset.status)) {
              skippedCount++;
              continue;
            }
            const before = structuredClone(asset);
            const prevOwner = asset.staffId ? s.staff.find((st) => st.id === asset.staffId) : null;
            asset.staffId = staff.id;
            asset.status = "Checked out";
            asset.department = staff.department;
            asset.updatedAt = now;
            appendAssetAuditLog(
              s,
              asset,
              "Ariane Assignment Commit",
              [
                { field: "Assigned to", oldValue: prevOwner?.name || "", newValue: staff.name },
                { field: "Status", oldValue: before.status, newValue: "Checked out" }
              ],
              before,
              now
            );
            appliedCount++;
          }
        }
        for (const row of ar.proposed_unassignment || []) {
          if (selectedSet && !selectedSet.has(row.rowNum)) continue;
          const asset = active(s).find((a) => normalizeTag(a.tag) === normalizeTag(row.assetTag));
          if (!asset || !asset.staffId) {
            skippedCount++;
            continue;
          }
          const before = structuredClone(asset);
          const prevOwner = s.staff.find((st) => st.id === asset.staffId);
          asset.staffId = null;
          asset.status = "Available";
          asset.department = "";
          asset.updatedAt = now;
          appendAssetAuditLog(
            s,
            asset,
            "Ariane Unassignment Commit",
            [
              { field: "Assigned to", oldValue: prevOwner?.name || "", newValue: "" },
              { field: "Status", oldValue: before.status, newValue: "Available" }
            ],
            before,
            now
          );
          appliedCount++;
        }
        sess.claimed = true;
        sess.committedAt = now;
        sess.commitSummary = { appliedCount, skippedCount };
        sess.identityResults = {};
        sess.assignmentResults = {};
        entity = sess.sessionId;
        label = `Ariane commit (${appliedCount} applied)`;
        break;
      }
      case "staff.delete": {
        exact(d, ["id"]);
        const staff = pick(s.staff, id(d.id), "STAFF_NOT_FOUND");
        if (active(s).some((a) => a.staffId === staff.id)) bad("STAFF_HAS_ASSETS", 409);
        s.staff = s.staff.filter((st) => st.id !== staff.id);
        appendStaffAuditLog(
          s,
          staff,
          "DELETE",
          [{ field: "Deleted", oldValue: staff.status, newValue: "Deleted" }],
          `Deleted staff ${staff.name}`,
          now
        );
        entity = staff.id;
        label = staff.name;
        break;
      }
      case "staff.importSession.save": {
        exact(d, ["sessionId", "fileName", "rows", "summary", "results", "expiresAtUtc"]);
        const sessionId = string(d.sessionId, 64);
        if (!/^[a-f0-9]{32}$/i.test(sessionId)) bad("INVALID_INPUT");
        if (!Array.isArray(d.rows) || d.rows.length > 500 || !plain(d.summary) || !Array.isArray(d.results) || d.results.length > 500) {
          bad("INVALID_INPUT");
        }
        s.staffImportSessions = [
          {
            sessionId,
            fileName: string(d.fileName, 160, false) || "staff_list.csv",
            rows: d.rows,
            summary: d.summary,
            results: d.results,
            expiresAtUtc: string(d.expiresAtUtc, 64)
          },
          ...s.staffImportSessions.filter((x) => x.sessionId !== sessionId)
        ].slice(0, 20);
        entity = sessionId;
        label = d.fileName || "staff_list.csv";
        break;
      }
      case "staff.importSession.consume": {
        exact(d, ["sessionId"]);
        const sessionId = string(d.sessionId, 64);
        s.staffImportSessions = s.staffImportSessions.filter((x) => x.sessionId !== sessionId);
        entity = sessionId;
        label = "Staff import commit";
        break;
      }
      case "proposal.create": {
        const allowedProposalKeys = ["assetId", "assetTag", "deviceName", "site", "reason", "diffSummary", "fieldsModified", "proposedAsset", "rawChanges", "requestedBy", "requestedEmail"];
        const requiredProposalKeys = ["assetTag", "deviceName", "site", "reason", "diffSummary", "fieldsModified", "proposedAsset", "rawChanges", "requestedBy", "requestedEmail"];
        if (!plain(d) || Object.keys(d).some((k) => !allowedProposalKeys.includes(k)) || requiredProposalKeys.some((k) => !(k in d))) {
          bad("INVALID_INPUT");
        }
        const assetIdVal = d.assetId ? string(d.assetId, 120, false) : null;
        const assetTag = string(d.assetTag, 80);
        if (!normalizeTag(assetTag)) bad("INVALID_TAG");
        const reason = string(d.reason, 120);
        if (reason === "New Asset Proposal") {
          const targetNorm = normalizeTag(assetTag);
          if (active(s).some((a) => normalizeTag(a.tag) === targetNorm)) bad("DUPLICATE_TAG", 409);
          const ser = typeof d.proposedAsset?.serial === "string" ? d.proposedAsset.serial.trim() : typeof d.proposedAsset?.serialNo === "string" ? d.proposedAsset.serialNo.trim() : "";
          const proposedStatus = typeof d.proposedAsset?.status === "string" && d.proposedAsset.status.trim() ? d.proposedAsset.status.trim() : "Available";
          if (ser && !SERIAL_EXEMPT_STATUSES.has(proposedStatus) && active(s).some((a) => a.serial && !SERIAL_EXEMPT_STATUSES.has(a.status) && norm(a.serial) === norm(ser))) {
            bad("DUPLICATE_SERIAL", 409);
          }
        }
        const logId = "AML-" + randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase();
        s.changeProposals.unshift({
          logId,
          ...assetIdVal ? { assetId: assetIdVal } : {},
          assetTag,
          deviceName: string(d.deviceName, 160, false) || assetTag,
          site: string(d.site, 80, false) || "Global",
          requestedBy: string(d.requestedBy, 160, false) || "Staff",
          requestedEmail: string(d.requestedEmail, 254, false),
          reason,
          status: "Pending Review",
          timestamp: now,
          diffSummary: string(d.diffSummary, 500, false),
          fieldsModified: string(d.fieldsModified, 250, false) || "All Fields",
          proposedAsset: plain(d.proposedAsset) ? d.proposedAsset : {},
          rawChanges: Array.isArray(d.rawChanges) ? d.rawChanges.slice(0, 50) : [],
          thread: [],
          threadCount: 0
        });
        s.changeProposals = capChangeProposals(s.changeProposals, 500);
        entity = logId;
        label = assetTag;
        break;
      }
      case "proposal.comment.add": {
        exact(d, ["logId", "author", "authorEmail", "role", "tag", "message", "type"]);
        const logId = string(d.logId, 80);
        const prop = s.changeProposals.find((p) => p.logId === logId);
        if (!prop) bad("PROPOSAL_NOT_FOUND", 404);
        const message = multiline(d.message, 2e3, true);
        if (!Array.isArray(prop.thread)) prop.thread = [];
        prop.thread.push({
          messageId: "MSG-" + randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase(),
          author: string(d.author, 160, false) || "Staff",
          authorEmail: string(d.authorEmail, 254, false),
          role: string(d.role, 40, false) || "Staff",
          tag: string(d.tag, 80, false) || "general",
          message,
          timestamp: now,
          type: string(d.type, 40, false) || "comment",
          acknowledgedBy: null,
          acknowledgedAt: null
        });
        prop.threadCount = prop.thread.length;
        entity = logId;
        label = prop.assetTag || logId;
        break;
      }
      case "proposal.comment.ack": {
        exact(d, ["logId", "messageId", "acknowledgedBy"]);
        const logId = string(d.logId, 80);
        const messageId = string(d.messageId, 80);
        const prop = s.changeProposals.find((p) => p.logId === logId);
        if (!prop) bad("PROPOSAL_NOT_FOUND", 404);
        const msg = (prop.thread || []).find((m) => m.messageId === messageId);
        if (!msg) bad("MESSAGE_NOT_FOUND", 404);
        msg.acknowledgedBy = string(d.acknowledgedBy, 160, false) || "IT Admin";
        msg.acknowledgedAt = now;
        entity = logId;
        label = prop.assetTag || logId;
        break;
      }
      case "proposal.updateStatus": {
        exact(d, ["logId", "status", "actor", "reason", "supersededByLogId", "beforeSnapshot", "appliedAssetId"]);
        const logId = string(d.logId, 80);
        const prop = s.changeProposals.find((p) => p.logId === logId);
        if (!prop) bad("PROPOSAL_NOT_FOUND", 404);
        const nextStatus = string(d.status, 60);
        const actor = string(d.actor, 160, false) || "IT Admin";
        prop.status = nextStatus;
        if (nextStatus === "Confirmed & Applied") {
          prop.confirmedBy = actor;
          prop.confirmedAt = now;
        } else if (nextStatus === "Rejected") {
          prop.rejectedBy = actor;
          prop.rejectReason = string(d.reason, 500, false);
        } else if (nextStatus === "Superseded") {
          prop.supersededBy = actor;
          prop.supersededAt = now;
          prop.supersededReason = string(d.reason, 500, false);
          if (d.supersededByLogId) prop.supersededByLogId = string(d.supersededByLogId, 80, false);
        } else if (nextStatus === "Rolled Back") {
          prop.rolledBackAt = now;
        }
        if (d.beforeSnapshot !== void 0) prop.beforeSnapshot = d.beforeSnapshot;
        if (d.appliedAssetId !== void 0) prop.appliedAssetId = d.appliedAssetId;
        entity = logId;
        label = prop.assetTag || logId;
        break;
      }
      case "assetNote.delete": {
        exact(d, ["noteId"]);
        const noteId = string(d.noteId, 80);
        const idx = s.assetNotes.findIndex((n) => n.noteId === noteId);
        if (idx === -1) bad("NOTE_NOT_FOUND", 404);
        const removed = s.assetNotes[idx];
        s.assetNotes.splice(idx, 1);
        entity = noteId;
        label = removed.assetTag || noteId;
        break;
      }
      case "assetNote.create": {
        exact(d, ["assetTag", "noteText", "tag", "site", "deviceName", "authorName", "authorEmail", "authorRole"]);
        const assetTag = string(d.assetTag, 80);
        const noteText = multiline(d.noteText, 2e3, true);
        const tag = string(d.tag, 80, false) || "general";
        const site = string(d.site, 80, false) || "Global";
        const deviceName = string(d.deviceName, 160, false);
        const authorName = string(d.authorName, 160, false) || "Staff";
        const authorEmail = string(d.authorEmail, 254, false);
        const authorRole = string(d.authorRole, 40, false) || "Admin";
        const noteId = "NOTE-" + randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase();
        s.assetNotes.unshift({
          noteId,
          assetTag,
          deviceName,
          authorName,
          authorEmail,
          authorRole,
          tag,
          site,
          noteText,
          status: "Open",
          createdAt: now,
          reviewedBy: null,
          reviewedAt: null,
          resolutionComment: null,
          source: "manual"
        });
        entity = noteId;
        label = assetTag;
        break;
      }
      case "assetNote.updateStatus": {
        exact(d, ["noteId", "status", "reviewedBy", "resolutionComment"]);
        const noteId = string(d.noteId, 80);
        const note = s.assetNotes.find((n) => n.noteId === noteId);
        if (!note) bad("NOTE_NOT_FOUND", 404);
        note.status = string(d.status, 40);
        note.reviewedBy = string(d.reviewedBy, 160, false) || "IT Admin";
        note.reviewedAt = now;
        note.resolutionComment = multiline(d.resolutionComment, 1e3, false);
        entity = note.noteId;
        label = note.assetTag || note.noteId;
        break;
      }
      case "notification.ack": {
        exact(d, ["alertId"]);
        const alertId = string(d.alertId, 160);
        if (alertId === "ALL") {
          for (const item of s.actionLogs) {
            if (item.alertType === "OFFBOARD_ASSIGNED_ASSET" && item.status === "Needs Attention") {
              item.acknowledged = true;
              const itemId = String(item.id);
              if (!s.dismissedNotifications.includes(itemId)) s.dismissedNotifications.push(itemId);
            }
          }
        } else {
          for (const item of s.actionLogs) {
            if (String(item.id) === alertId || String(item.alertKey) === alertId) {
              item.acknowledged = true;
            }
          }
          if (!s.dismissedNotifications.includes(alertId)) s.dismissedNotifications.push(alertId);
        }
        entity = alertId;
        label = "Notification";
        break;
      }
      case "settings.cascadeRename": {
        exact(d, ["domain", "oldValue", "newValue", "cascade"]);
        const domain = enumValue(d.domain, ["sites", "categories", "departments", "locations"]);
        const oldVal = string(d.oldValue, 80);
        const newVal = string(d.newValue, 80);
        s.settings[domain] = dedupeVocab(s.settings[domain].map((x) => x === oldVal ? newVal : x));
        if (d.cascade !== false) {
          const assetField = { sites: "site", categories: "category", departments: "department", locations: "location" }[domain];
          for (const a of s.assets) {
            if (a[assetField] === oldVal) {
              a[assetField] = newVal;
              a.updatedAt = now;
            }
          }
          if (domain === "sites" || domain === "departments") {
            const staffField = domain === "sites" ? "site" : "department";
            for (const st of s.staff) {
              if (st[staffField] === oldVal) {
                st[staffField] = newVal;
                st.updatedAt = now;
              }
            }
          }
        }
        entity = domain;
        label = `${oldVal} -> ${newVal}`;
        break;
      }
      case "actionLog.create": {
        exact(d, ["logType", "data"]);
        const logType = enumValue(d.logType, ["activity_log", "special_log"]);
        if (!plain(d.data)) bad("INVALID_INPUT");
        const list = logType === "special_log" ? s.specialLogs : s.actionLogs;
        const clientKey = typeof d.data.idempotencyKey === "string" ? d.data.idempotencyKey.trim() : "";
        if (clientKey && list.some((x) => x.idempotencyKey === clientKey)) {
          entity = list.find((x) => x.idempotencyKey === clientKey).id;
          label = clientKey;
          break;
        }
        const newId = "LOG-" + randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase();
        const entry = {
          ...d.data,
          id: newId,
          createdAt: now,
          updatedAt: now
        };
        list.unshift(entry);
        s.logVersions.unshift({
          logId: newId,
          logType,
          historyRowIndex: 1,
          savedAt: now,
          snapshot: structuredClone(entry)
        });
        entity = newId;
        label = String(entry.title || newId);
        break;
      }
      case "actionLog.update": {
        exact(d, ["logType", "id", "data"]);
        const logType = enumValue(d.logType, ["activity_log", "special_log"]);
        const logId = string(d.id, 80);
        if (!plain(d.data)) bad("INVALID_INPUT");
        const list = logType === "special_log" ? s.specialLogs : s.actionLogs;
        const idx = list.findIndex((x) => String(x.id) === logId);
        if (idx === -1) bad("LOG_NOT_FOUND", 404);
        const existing = list[idx];
        const existingVersions = s.logVersions.filter((v2) => v2.logId === logId && v2.logType === logType);
        const nextIdx = existingVersions.reduce((m, v2) => Math.max(m, Number(v2.historyRowIndex) || 0), 0) + 1;
        s.logVersions.unshift({
          logId,
          logType,
          historyRowIndex: nextIdx,
          savedAt: now,
          snapshot: structuredClone(existing)
        });
        list[idx] = { ...existing, ...d.data, id: existing.id, updatedAt: now };
        entity = logId;
        label = String(list[idx].title || logId);
        break;
      }
      case "actionLog.delete": {
        exact(d, ["logType", "ids"]);
        const logType = enumValue(d.logType, ["activity_log", "special_log"]);
        if (!Array.isArray(d.ids) || d.ids.length === 0) bad("INVALID_INPUT");
        const idSet = new Set(d.ids.map((x) => String(x).trim()).filter(Boolean));
        const list = logType === "special_log" ? s.specialLogs : s.actionLogs;
        const toRemove = list.filter((x) => idSet.has(String(x.id)));
        if (toRemove.length === 0) bad("LOG_NOT_FOUND", 404);
        let nextRow = s.recycleBin.reduce((m, r) => Math.max(m, Number(r.recycleRow) || 0), 0) + 1;
        for (const item of toRemove) {
          s.recycleBin.unshift({
            recycleRow: nextRow++,
            logType,
            deletedAt: now,
            snapshot: structuredClone(item)
          });
        }
        if (logType === "special_log") s.specialLogs = list.filter((x) => !idSet.has(String(x.id)));
        else s.actionLogs = list.filter((x) => !idSet.has(String(x.id)));
        entity = [...idSet][0];
        label = `Deleted ${toRemove.length} log(s)`;
        break;
      }
      case "actionLog.rollback": {
        exact(d, ["logType", "logId", "historyRowIndex"]);
        const logType = enumValue(d.logType, ["activity_log", "special_log"]);
        const logId = string(d.logId, 80);
        const hIndex = Number(d.historyRowIndex);
        const ver = s.logVersions.find(
          (v2) => v2.logId === logId && v2.logType === logType && (hIndex < 0 || v2.historyRowIndex === hIndex)
        );
        if (!ver || !ver.snapshot) bad("LOG_VERSION_NOT_FOUND", 404);
        const restored = structuredClone(ver.snapshot);
        restored.updatedAt = now;
        const list = logType === "special_log" ? s.specialLogs : s.actionLogs;
        const idx = list.findIndex((x) => String(x.id) === logId);
        if (idx === -1) list.unshift(restored);
        else list[idx] = restored;
        entity = logId;
        label = String(restored.title || logId);
        break;
      }
      case "asset.purge": {
        exact(d, ["id"]);
        const target = string(d.id, 120);
        const assetIdx = s.assets.findIndex((a) => a.deletedAt && (a.id === target || a.tag.toLowerCase() === target.toLowerCase()));
        if (assetIdx !== -1) {
          const removed = s.assets[assetIdx];
          s.assets.splice(assetIdx, 1);
          entity = removed.id;
          label = removed.tag;
          break;
        }
        const rbIdx = s.recycleBin.findIndex(
          (r) => String(r.recycleRow) === target || String(r.snapshot?.id || r.snapshot?.logId || "") === target
        );
        if (rbIdx !== -1) {
          s.recycleBin.splice(rbIdx, 1);
          entity = target;
          label = `Purged #${target}`;
          break;
        }
        bad("ASSET_NOT_FOUND", 404);
        break;
      }
      case "changeLog.delete": {
        exact(d, ["logId"]);
        const logId = string(d.logId, 80);
        const idx = s.changeProposals.findIndex((p) => String(p.logId) === logId);
        if (idx === -1) bad("PROPOSAL_NOT_FOUND", 404);
        const prop = s.changeProposals[idx];
        if (/^CHG-ARIANE-/i.test(logId) || prop.officialImportReceipt) {
          bad("OFFICIAL_IMPORT_RECEIPT_IMMUTABLE", 403);
        }
        s.changeProposals.splice(idx, 1);
        const nextRow = s.recycleBin.reduce((m, r) => Math.max(m, Number(r.recycleRow) || 0), 0) + 1;
        s.recycleBin.unshift({
          recycleRow: nextRow,
          logType: "change_log",
          deletedAt: now,
          snapshot: structuredClone(prop)
        });
        s.recycleBin = s.recycleBin.slice(0, 200);
        entity = logId;
        label = `Deleted audit log ${logId}`;
        break;
      }
      case "changeLog.clear": {
        exact(d, []);
        const kept = [];
        const moved = [];
        for (const prop of s.changeProposals) {
          if (/^CHG-ARIANE-/i.test(String(prop.logId || "")) || prop.officialImportReceipt) {
            kept.push(prop);
          } else {
            moved.push(prop);
          }
        }
        let nextRow = s.recycleBin.reduce((m, r) => Math.max(m, Number(r.recycleRow) || 0), 0) + 1;
        for (const prop of moved) {
          s.recycleBin.unshift({
            recycleRow: nextRow++,
            logType: "change_log",
            deletedAt: now,
            snapshot: structuredClone(prop)
          });
        }
        s.changeProposals = kept;
        s.recycleBin = s.recycleBin.slice(0, 200);
        entity = null;
        label = `Cleared ${moved.length} audit log(s)`;
        break;
      }
      case "changeLog.deleteBatch": {
        exact(d, ["logIds"]);
        if (!Array.isArray(d.logIds) || d.logIds.length === 0 || d.logIds.length > 200) {
          bad("INVALID_INPUT");
        }
        const cleanIds = [...new Set(d.logIds.map((x) => string(x, 80, false)).filter(Boolean))];
        if (cleanIds.length === 0) bad("INVALID_INPUT");
        const idSet = new Set(cleanIds);
        const kept = [];
        const moved = [];
        let protectedCount = 0;
        for (const prop of s.changeProposals) {
          const pid = String(prop.logId || "");
          if (!idSet.has(pid)) {
            kept.push(prop);
          } else if (/^CHG-ARIANE-/i.test(pid) || prop.officialImportReceipt) {
            kept.push(prop);
            protectedCount += 1;
          } else {
            moved.push(prop);
          }
        }
        if (moved.length === 0) {
          if (protectedCount > 0) bad("OFFICIAL_IMPORT_RECEIPT_IMMUTABLE", 403);
          bad("PROPOSAL_NOT_FOUND", 404);
        }
        let nextRow = s.recycleBin.reduce((m, r) => Math.max(m, Number(r.recycleRow) || 0), 0) + 1;
        for (const prop of moved) {
          s.recycleBin.unshift({
            recycleRow: nextRow++,
            logType: "change_log",
            deletedAt: now,
            snapshot: structuredClone(prop)
          });
        }
        s.changeProposals = kept;
        s.recycleBin = s.recycleBin.slice(0, 200);
        entity = moved.length === 1 ? String(moved[0].logId) : null;
        label = `Deleted ${moved.length} audit log(s)`;
        break;
      }
      case "asset.bulkUpdate": {
        exact(d, ["ids", "updates", "unassignIfNeeded"]);
        if (!Array.isArray(d.ids) || d.ids.length === 0 || d.ids.length > 200) bad("INVALID_INPUT");
        if (!plain(d.updates)) bad("INVALID_INPUT");
        if (typeof d.unassignIfNeeded !== "boolean") bad("INVALID_INPUT");
        const allowedUpdateKeys = ["site", "location", "status", "lastDeviceHealthCheckDate", "verifyRequired"];
        const uKeys = Object.keys(d.updates);
        if (uKeys.length === 0 || uKeys.some((k) => !allowedUpdateKeys.includes(k))) bad("INVALID_INPUT");
        const hasSite = "site" in d.updates;
        const hasLoc = "location" in d.updates;
        const hasStatus = "status" in d.updates;
        const hasHealthDate = "lastDeviceHealthCheckDate" in d.updates;
        const hasVerify = "verifyRequired" in d.updates;
        const cleanSite = hasSite ? string(d.updates.site, 80, true) : null;
        const cleanLoc = hasLoc ? string(d.updates.location, 120, false) : null;
        const cleanStatus = hasStatus ? enumValue(d.updates.status, STATUSES) : null;
        const cleanHealthDate = hasHealthDate ? dateString(d.updates.lastDeviceHealthCheckDate) : null;
        const cleanVerify = hasVerify ? string(d.updates.verifyRequired, 80, false) : null;
        let updatedCount = 0;
        const seenAssetIds = /* @__PURE__ */ new Set();
        for (const rawRef of d.ids) {
          const ref = string(rawRef, 120, false);
          if (!ref) continue;
          const refLow = ref.toLowerCase();
          const refNormTag = normalizeTag(ref);
          const a = active(s).find(
            (x) => x.id.toLowerCase() === refLow || refNormTag && normalizeTag(x.tag) === refNormTag
          );
          if (!a || seenAssetIds.has(a.id)) continue;
          seenAssetIds.add(a.id);
          if (hasStatus && cleanStatus === "Checked out" && !a.staffId) continue;
          if (hasStatus && cleanStatus !== "Checked out" && a.staffId && !d.unassignIfNeeded) continue;
          const before = structuredClone(a);
          const prevOwner = a.staffId ? s.staff.find((st) => st.id === a.staffId) : null;
          let unassignedNow = false;
          if (hasStatus && cleanStatus !== "Checked out" && a.staffId && d.unassignIfNeeded) {
            a.staffId = null;
            a.department = "";
            unassignedNow = true;
          }
          if (hasSite) a.site = cleanSite;
          if (hasLoc) a.location = cleanLoc;
          if (hasStatus) a.status = cleanStatus;
          if (hasHealthDate) a.lastDeviceHealthCheckDate = cleanHealthDate;
          if (hasVerify) a.verifyRequired = cleanVerify;
          assignmentInvariant(a);
          const changes = diffRecords(before, a, ASSET_DIFF_FIELDS);
          if (unassignedNow) {
            changes.unshift({ field: "Assigned to", oldValue: prevOwner?.name || "", newValue: "" });
          }
          if (changes.length > 0) {
            a.updatedAt = now;
            appendAssetAuditLog(s, a, "Bulk Asset Update", changes, before, now, skipAudit);
            updatedCount += 1;
          }
        }
        s.changeProposals = capChangeProposals(s.changeProposals, 500);
        entity = null;
        label = `Bulk updated ${updatedCount} asset(s)`;
        break;
      }
      case "staff.bulkReturn": {
        exact(d, ["staffId", "returns", "returnNote", "offboardStaff"]);
        const staff = pick(s.staff, id(d.staffId), "STAFF_NOT_FOUND");
        if (!Array.isArray(d.returns) || d.returns.length === 0 || d.returns.length > 100) bad("INVALID_INPUT");
        const sharedNote = multiline(d.returnNote ?? "", 1e3, false);
        const offboardStaff = d.offboardStaff === true;
        const returnStatuses = ["Available", "In repair", "Broken"];
        const dateStr = String(now).slice(0, 10);
        let returnedCount = 0;
        const seenAssetIds = /* @__PURE__ */ new Set();
        for (const item of d.returns) {
          if (!plain(item)) bad("INVALID_INPUT");
          const assetRef = string(item.assetId ?? "", 120, false);
          if (!assetRef) continue;
          const targetStatus = returnStatuses.includes(item.targetStatus) ? item.targetStatus : "Available";
          const noteText = multiline(item.note ?? sharedNote, 1e3, false);
          const refLow = assetRef.toLowerCase();
          const refNormTag = normalizeTag(assetRef);
          const a = active(s).find(
            (x) => (x.id.toLowerCase() === refLow || refNormTag && normalizeTag(x.tag) === refNormTag) && x.staffId === staff.id
          );
          if (!a || seenAssetIds.has(a.id)) continue;
          seenAssetIds.add(a.id);
          const before = structuredClone(a);
          const stamp = `[Return ${dateStr} from ${staff.name}]${noteText ? `: ${noteText}` : ""}`;
          const combinedNotes = [String(a.notes || "").trim(), stamp].filter(Boolean).join("\n").slice(0, 2e3);
          a.staffId = null;
          a.status = targetStatus;
          a.department = "";
          a.notes = combinedNotes;
          a.updatedAt = now;
          assignmentInvariant(a);
          const changes = [
            { field: "Assigned to", oldValue: staff.name, newValue: "" },
            ...diffRecords(before, a, ASSET_DIFF_FIELDS)
          ];
          appendAssetAuditLog(s, a, "Bulk Offboarding Return", changes, before, now, skipAudit);
          returnedCount += 1;
        }
        let offboarded = false;
        if (offboardStaff && returnedCount > 0 && staff.status !== "Offboarded") {
          const remaining = active(s).filter((a) => a.staffId === staff.id).length;
          if (remaining === 0) {
            const beforeStaff = structuredClone(staff);
            staff.status = "Offboarded";
            staff.updatedAt = now;
            const staffChanges = diffRecords(beforeStaff, staff, STAFF_DIFF_FIELDS);
            appendStaffAuditLog(s, staff, "OFFBOARD", staffChanges, `Offboarded ${staff.name} after returning ${returnedCount} device(s)`, now);
            offboarded = true;
          }
        }
        s.changeProposals = capChangeProposals(s.changeProposals, 500);
        entity = staff.id;
        label = `Returned ${returnedCount} asset(s) from ${staff.name}${offboarded ? " (Offboarded)" : ""}`;
        break;
      }
      case "asset.swap": {
        exact(d, ["staffId", "oldAssetId", "newAssetId", "oldTargetStatus", "note"]);
        const staff = pick(s.staff, id(d.staffId), "STAFF_NOT_FOUND");
        if (staff.status !== "Active") bad("STAFF_OFFBOARDED", 409);
        const oldAsset = pick(active(s), id(d.oldAssetId), "ASSET_NOT_FOUND");
        const newAsset = pick(active(s), id(d.newAssetId), "ASSET_NOT_FOUND");
        if (oldAsset.id === newAsset.id) bad("INVALID_INPUT");
        if (oldAsset.staffId !== staff.id) bad("NOT_ASSIGNED", 409);
        if (newAsset.staffId || newAsset.status !== "Available") bad("ASSET_NOT_ASSIGNABLE", 409);
        const oldTargetStatus = enumValue(d.oldTargetStatus, ["Available", "In repair", "Broken"]);
        const cleanNote = multiline(d.note ?? "", 1e3, false);
        const dateStr = String(now).slice(0, 10);
        const beforeOld = structuredClone(oldAsset);
        const oldStamp = `[Swap ${dateStr} -> replaced by ${newAsset.tag} for ${staff.name}]${cleanNote ? `: ${cleanNote}` : ""}`;
        oldAsset.staffId = null;
        oldAsset.status = oldTargetStatus;
        oldAsset.department = "";
        oldAsset.notes = [String(oldAsset.notes || "").trim(), oldStamp].filter(Boolean).join("\n").slice(0, 2e3);
        oldAsset.updatedAt = now;
        assignmentInvariant(oldAsset);
        appendAssetAuditLog(
          s,
          oldAsset,
          "Asset Swap \u2014 Return Old",
          [
            { field: "Assigned to", oldValue: staff.name, newValue: "" },
            ...diffRecords(beforeOld, oldAsset, ASSET_DIFF_FIELDS)
          ],
          beforeOld,
          now,
          skipAudit
        );
        const beforeNew = structuredClone(newAsset);
        const newStamp = `[Swap ${dateStr} <- replacing ${oldAsset.tag} for ${staff.name}]${cleanNote ? `: ${cleanNote}` : ""}`;
        newAsset.staffId = staff.id;
        newAsset.status = "Checked out";
        newAsset.department = staff.department;
        newAsset.notes = [String(newAsset.notes || "").trim(), newStamp].filter(Boolean).join("\n").slice(0, 2e3);
        newAsset.updatedAt = now;
        assignmentInvariant(newAsset);
        appendAssetAuditLog(
          s,
          newAsset,
          "Asset Swap \u2014 Assign New",
          [
            { field: "Assigned to", oldValue: "", newValue: staff.name },
            ...diffRecords(beforeNew, newAsset, ASSET_DIFF_FIELDS)
          ],
          beforeNew,
          now,
          skipAudit
        );
        s.changeProposals = capChangeProposals(s.changeProposals, 500);
        entity = newAsset.id;
        label = `Swap ${oldAsset.tag} -> ${newAsset.tag} (${staff.name})`;
        break;
      }
      case "system.compact": {
        exact(d, ["pruneExpiredSessions", "pruneOldReconciliations"]);
        const nowMs = Date.parse(now);
        let prunedSessions = 0;
        if (d.pruneExpiredSessions) {
          const beforeA = s.arianeImportSessions.length;
          s.arianeImportSessions = s.arianeImportSessions.filter((sess) => {
            const exp = Date.parse(sess?.expiresAtUtc);
            return !Number.isFinite(exp) || exp > nowMs;
          });
          prunedSessions += beforeA - s.arianeImportSessions.length;
          const beforeS = s.staffImportSessions.length;
          s.staffImportSessions = s.staffImportSessions.filter((sess) => {
            const exp = Date.parse(sess?.expiresAtUtc);
            return !Number.isFinite(exp) || exp > nowMs;
          });
          prunedSessions += beforeS - s.staffImportSessions.length;
        }
        for (const sess of s.arianeImportSessions) {
          if (sess.claimed) {
            sess.identityResults = {};
            sess.assignmentResults = {};
          }
        }
        for (const sess of s.staffImportSessions) {
          if (sess.claimed) {
            sess.rows = [];
            sess.previewRows = [];
          }
        }
        if (d.pruneOldReconciliations && s.reconciliationSessions.length > 2) {
          s.reconciliationSessions = s.reconciliationSessions.slice(0, 2);
        }
        const liveLogIds = /* @__PURE__ */ new Set([
          ...s.actionLogs.map((l) => String(l.id)),
          ...s.specialLogs.map((l) => String(l.id))
        ]);
        s.logVersions = s.logVersions.filter((v2) => liveLogIds.has(String(v2.logId))).slice(0, 500);
        s.changeProposals = capChangeProposals(s.changeProposals, 500);
        s.actionLogs = s.actionLogs.slice(0, 500);
        s.specialLogs = s.specialLogs.slice(0, 500);
        s.assetNotes = s.assetNotes.slice(0, 500);
        s.recycleBin = s.recycleBin.slice(0, 200);
        s.staffChangeLogs = s.staffChangeLogs.slice(0, 500);
        s.reconciliationSessions = s.reconciliationSessions.slice(0, 5);
        s.arianeImportSessions = s.arianeImportSessions.slice(0, 10);
        s.staffImportSessions = s.staffImportSessions.slice(0, 10);
        s.dismissedNotifications = s.dismissedNotifications.slice(0, 500);
        entity = null;
        label = `Compacted storage (${prunedSessions} expired sessions)`;
        break;
      }
      case "recycleBin.restore": {
        exact(d, ["ref"]);
        const target = string(d.ref, 120);
        const rbIdx = s.recycleBin.findIndex(
          (r) => String(r.recycleRow) === target || String(r.snapshot?.id || r.snapshot?.logId || "") === target
        );
        if (rbIdx === -1) bad("ASSET_NOT_FOUND", 404);
        const [entry] = s.recycleBin.splice(rbIdx, 1);
        const restored = structuredClone(entry.snapshot || {});
        if (entry.logType === "change_log") {
          if (!s.changeProposals.some((p) => String(p.logId) === String(restored.logId))) {
            s.changeProposals.unshift(restored);
          }
          s.changeProposals = capChangeProposals(s.changeProposals, 500);
          entity = String(restored.logId || entry.recycleRow);
          label = `Restored audit log ${entity}`;
          break;
        }
        restored.updatedAt = now;
        const list = entry.logType === "special_log" ? s.specialLogs : s.actionLogs;
        if (!list.some((x) => String(x.id) === String(restored.id))) {
          list.unshift(restored);
        }
        entity = String(restored.id || entry.recycleRow);
        label = String(restored.title || `Restored #${entry.recycleRow}`);
        break;
      }
      case "recycleBin.empty": {
        exact(d, []);
        const removedCount = s.assets.filter((a) => a.deletedAt).length + s.recycleBin.length;
        s.assets = s.assets.filter((a) => !a.deletedAt);
        s.recycleBin = [];
        entity = null;
        label = `Emptied ${removedCount} record(s)`;
        break;
      }
      case "hardware.apply": {
        exact(d, ["hardware", "label", "entityId", "assetJournalAppend"]);
        if (!plain(d.hardware)) bad("INVALID_INPUT");
        const hwLabel = string(d.label, 200, true);
        s.hardware = { ...structuredClone(DEFAULT_HARDWARE), ...structuredClone(d.hardware) };
        if (d.assetJournalAppend !== null) {
          if (!plain(d.assetJournalAppend)) bad("INVALID_INPUT");
          const { assetId, entry } = d.assetJournalAppend;
          const asset = s.assets.find((a) => a.id === assetId && !a.deletedAt);
          if (!asset) bad("ASSET_NOT_FOUND", 404);
          if (!Array.isArray(asset.journal)) asset.journal = [];
          asset.journal.unshift(structuredClone(entry));
          asset.journal = asset.journal.slice(0, JOURNAL_LIMIT);
          asset.updatedAt = now;
        }
        entity = d.entityId === null ? null : string(d.entityId, 120, false);
        label = hwLabel;
        break;
      }
      case "settings.update": {
        exact(d, ["sites", "categories", "departments", "locations"]);
        s.settings = {
          sites: dedupeVocab(d.sites),
          categories: dedupeVocab(d.categories),
          departments: dedupeVocab(d.departments),
          locations: dedupeVocab(d.locations)
        };
        label = "Workspace settings";
        break;
      }
      default:
        bad("UNKNOWN_COMMAND");
    }
    s.revision++;
    s.activity.unshift({ id: randomUUID(), at: now, action: v.command.type, entityId: entity, label });
    s.activity = s.activity.slice(0, 250);
    const receipt = { id: v.requestId, digest, revision: s.revision, entityId: entity };
    s.receipts.unshift(receipt);
    s.receipts = s.receipts.slice(0, 256);
    return { state: s, receipt, replay: false };
  }

  // src/lib/store.mjs
  var STORAGE_KEY = "itam_demo_state_v34";
  function createDemoSeedState() {
    const now = "2026-12-20T09:00:00.000Z";
    const yesterday = "2026-12-19T14:30:00.000Z";
    const lastWeek = "2026-12-14T10:15:00.000Z";
    const twoWeeksAgo = "2026-12-06T08:45:00.000Z";
    const staff = [
      {
        id: "10000000-0000-4000-8000-000000000001",
        name: "Alex Rivera",
        email: "alex.rivera@acmedemo.example",
        staffCode: "ACME-001",
        site: "Demo Office A",
        department: "Design",
        title: "Senior Product Designer",
        employmentType: "Full-time",
        level: "L4",
        seniority: "Senior",
        reportingManager: "Jordan Brooks",
        managerEmail: "jordan.brooks@acmedemo.example",
        region: "APAC",
        status: "Active",
        updatedAt: now
      },
      {
        id: "10000000-0000-4000-8000-000000000002",
        name: "Priya Patel",
        email: "priya.patel@acmedemo.example",
        staffCode: "ACME-002",
        site: "Demo Office A",
        department: "Engineering",
        title: "Staff Software Engineer",
        employmentType: "Full-time",
        level: "L5",
        seniority: "Staff",
        reportingManager: "Owen Grant",
        managerEmail: "owen.grant@acmedemo.example",
        region: "APAC",
        status: "Active",
        updatedAt: now
      },
      {
        id: "10000000-0000-4000-8000-000000000003",
        name: "Marcus Chen",
        email: "marcus.chen@acmedemo.example",
        staffCode: "ACME-003",
        site: "Demo Office B",
        department: "Operations",
        title: "Operations Specialist",
        employmentType: "Full-time",
        level: "L3",
        seniority: "Mid",
        reportingManager: "Elena Rossi",
        managerEmail: "elena.rossi@acmedemo.example",
        region: "EMEA",
        status: "Active",
        updatedAt: now
      },
      {
        id: "10000000-0000-4000-8000-000000000004",
        name: "Sofia Morales",
        email: "sofia.morales@acmedemo.example",
        staffCode: "ACME-004",
        site: "Demo Office B",
        department: "Design",
        title: "3D Motion Designer",
        employmentType: "Full-time",
        level: "L4",
        seniority: "Senior",
        reportingManager: "Jordan Brooks",
        managerEmail: "jordan.brooks@acmedemo.example",
        region: "EMEA",
        status: "Active",
        updatedAt: now
      },
      {
        id: "10000000-0000-4000-8000-000000000005",
        name: "Liam O'Connor",
        email: "liam.oconnor@acmedemo.example",
        staffCode: "ACME-005",
        site: "Demo Office C",
        department: "Marketing",
        title: "Creative Producer",
        employmentType: "Full-time",
        level: "L3",
        seniority: "Mid",
        reportingManager: "Clara Bennett",
        managerEmail: "clara.bennett@acmedemo.example",
        region: "AMER",
        status: "Active",
        updatedAt: now
      },
      {
        id: "10000000-0000-4000-8000-000000000006",
        name: "Hana Sato",
        email: "hana.sato@acmedemo.example",
        staffCode: "ACME-006",
        site: "Demo Office A",
        department: "IT",
        title: "IT Systems Engineer",
        employmentType: "Full-time",
        level: "L4",
        seniority: "Senior",
        reportingManager: "Owen Grant",
        managerEmail: "owen.grant@acmedemo.example",
        region: "APAC",
        status: "Active",
        updatedAt: now
      },
      {
        id: "10000000-0000-4000-8000-000000000007",
        name: "Jordan Brooks",
        email: "jordan.brooks@acmedemo.example",
        staffCode: "ACME-007",
        site: "Demo Office A",
        department: "Design",
        title: "Head of Design",
        employmentType: "Full-time",
        level: "L6",
        seniority: "Lead",
        reportingManager: "Clara Bennett",
        managerEmail: "clara.bennett@acmedemo.example",
        region: "APAC",
        status: "Active",
        updatedAt: now
      },
      {
        id: "10000000-0000-4000-8000-000000000008",
        name: "Elena Rossi",
        email: "elena.rossi@acmedemo.example",
        staffCode: "ACME-008",
        site: "Demo Office B",
        department: "Operations",
        title: "Operations Manager",
        employmentType: "Full-time",
        level: "L5",
        seniority: "Lead",
        reportingManager: "Clara Bennett",
        managerEmail: "clara.bennett@acmedemo.example",
        region: "EMEA",
        status: "Active",
        updatedAt: now
      },
      {
        id: "10000000-0000-4000-8000-000000000009",
        name: "Noah Kim",
        email: "noah.kim@acmedemo.example",
        staffCode: "ACME-009",
        site: "Remote Hub",
        department: "Finance",
        title: "Financial Analyst",
        employmentType: "Full-time",
        level: "L3",
        seniority: "Mid",
        reportingManager: "Owen Grant",
        managerEmail: "owen.grant@acmedemo.example",
        region: "AMER",
        status: "Active",
        updatedAt: now
      },
      {
        id: "10000000-0000-4000-8000-000000000010",
        name: "Maya Singh",
        email: "maya.singh@acmedemo.example",
        staffCode: "ACME-010",
        site: "Demo Office C",
        department: "People",
        title: "People Partner",
        employmentType: "Full-time",
        level: "L3",
        seniority: "Mid",
        reportingManager: "Clara Bennett",
        managerEmail: "clara.bennett@acmedemo.example",
        region: "AMER",
        status: "Active",
        updatedAt: now
      },
      {
        id: "10000000-0000-4000-8000-000000000011",
        name: "Owen Grant",
        email: "owen.grant@acmedemo.example",
        staffCode: "ACME-011",
        site: "Demo Office A",
        department: "Engineering",
        title: "VP of Engineering",
        employmentType: "Full-time",
        level: "L6",
        seniority: "Executive",
        reportingManager: "Clara Bennett",
        managerEmail: "clara.bennett@acmedemo.example",
        region: "APAC",
        status: "Offboarded",
        updatedAt: lastWeek
      },
      {
        id: "10000000-0000-4000-8000-000000000012",
        name: "Clara Bennett",
        email: "clara.bennett@acmedemo.example",
        staffCode: "ACME-012",
        site: "Remote Hub",
        department: "Sales",
        title: "Account Executive",
        employmentType: "Contractor",
        level: "L3",
        seniority: "Mid",
        reportingManager: "Elena Rossi",
        managerEmail: "elena.rossi@acmedemo.example",
        region: "AMER",
        status: "Offboarded",
        updatedAt: twoWeeksAgo
      }
    ];
    const rawAssets = [
      ["ACME-001", "Mac", "Apple", 'MacBook Pro 16" M3 Max', "Demo Office A", "Demo Office A - Floor 3", "Checked out", staff[0].id, "Design", "2025-02-10", 4850, "Excellent", 98, null],
      ["ACME-002", "Mac", "Apple", 'MacBook Pro 14" M3 Pro', "Demo Office A", "Demo Office A - Floor 3", "Checked out", staff[1].id, "Engineering", "2025-06-18", 3290, "Excellent", 96, null],
      ["ACME-003", "Laptop", "Dell", "Latitude 5440", "Demo Office B", "Demo Office B - Studio", "Checked out", staff[2].id, "Operations", "2024-03-12", 1850, "Good", 88, null],
      ["ACME-004", "Workstation", "Dell", "Precision 5680 RTX", "Demo Office B", "Demo Office B - Studio", "Checked out", staff[3].id, "Design", "2024-08-22", 4200, "Excellent", 94, null],
      ["ACME-005", "Laptop", "Lenovo", "ThinkPad X1 Carbon Gen 11", "Demo Office C", "Demo Office C - Hub", "Checked out", staff[4].id, "Marketing", "2023-11-05", 2450, "Good", 84, null],
      ["ACME-006", "Mac", "Apple", 'MacBook Air 15" M3', "Demo Office A", "Demo Office A - Floor 3", "Checked out", staff[5].id, "IT", "2025-04-01", 2190, "Excellent", 97, null],
      ["ACME-007", "Monitor", "Dell", "UltraSharp U2723QE 4K", "Demo Office A", "Demo Office A - Floor 3", "Checked out", staff[6].id, "Design", "2024-01-19", 980, "Good", 95, null],
      ["ACME-008", "Monitor", "LG", "UltraFine 32UN880", "Demo Office B", "Demo Office B - Studio", "Checked out", staff[7].id, "Operations", "2023-07-14", 1120, "Good", 91, null],
      ["ACME-009", "Laptop", "HP", "EliteBook 840 G10", "Remote Hub", "Remote / Home", "Checked out", staff[8].id, "Finance", "2024-09-30", 1950, "Good", 89, null],
      ["ACME-010", "Mac", "Apple", 'MacBook Air 13" M2', "Demo Office C", "Demo Office C - Hub", "Checked out", staff[9].id, "People", "2023-05-11", 1790, "Good", 86, null],
      ["ACME-011", "Laptop", "Dell", "XPS 15 9530", "Demo Office A", "Demo Office A - IT Cage", "Available", null, "", "2026-02-01", 2890, "Excellent", 99, null],
      ["ACME-012", "Monitor", "Dell", 'U2723QE 27" 4K', "Demo Office A", "Demo Office A - IT Cage", "Available", null, "", "2025-09-15", 950, "Excellent", 100, null],
      ["ACME-013", "PC", "HP", "Z2 Mini G9 Workstation", "Demo Office B", "Demo Office B - Studio", "Available", null, "", "2025-01-20", 2100, "Good", 93, null],
      ["ACME-014", "Audio", "Sony", "WH-1000XM5 Headset", "Demo Office C", "Demo Office C - Hub", "Available", null, "", "2025-11-03", 490, "Excellent", 96, null],
      ["ACME-015", "Peripheral", "Logitech", "MX Master 3S + Keys Kit", "Demo Office A", "Demo Office A - IT Cage", "Available", null, "", "2026-03-10", 310, "Excellent", 100, null],
      ["ACME-016", "Laptop", "ASUS", "ExpertBook B9", "Demo Office B", "Demo Office B - Studio", "In repair", null, "", "2022-10-08", 2050, "Fair", 65, null],
      ["ACME-017", "Server", "Dell", "PowerEdge T350 Tower", "Demo Office A", "Demo Office A - IT Cage", "In repair", null, "", "2021-04-22", 4600, "Fair", 72, null],
      ["ACME-018", "Laptop", "Lenovo", "ThinkPad T14 Gen 2", "Demo Office C", "Demo Office C - Hub", "Broken", null, "", "2021-08-19", 1900, "Poor", 42, null],
      ["ACME-019", "Peripheral", "Apple", "iPad Air M2 Demo Kit", "Remote Hub", "Remote / Home", "Lost", null, "", "2024-02-28", 1150, "Unknown", 0, null],
      ["ACME-020", "PC", "HP", "EliteDesk 800 G6", "Demo Office A", "Demo Office A - IT Cage", "Retired", null, "", "2020-05-14", 1550, "Fair", 58, null],
      ["ACME-021", "Monitor", "Dell", 'P2419H 24"', "Demo Office B", "Demo Office B - Studio", "Retired", null, "", "2020-02-11", 390, "Fair", 70, null],
      ["ACME-022", "Laptop", "HP", "ProBook 450 G7", "Demo Office C", "Demo Office C - Hub", "Disposed", null, "", "2019-11-20", 1350, "Poor", 20, null],
      ["ACME-023", "Mac", "Apple", 'MacBook Pro 16" Intel', "Demo Office A", "Demo Office A - IT Cage", "Sold", null, "", "2020-09-01", 3400, "Fair", 60, null],
      ["ACME-DEL-01", "Peripheral", "Generic", "USB-C Dock Gen 1", "Demo Office A", "Demo Office A - IT Cage", "Available", null, "", "2021-03-10", 220, "Poor", 50, yesterday],
      ["ACME-DEL-02", "Audio", "Jabra", "Evolve2 65 Headset", "Demo Office B", "Demo Office B - Studio", "Broken", null, "", "2022-01-15", 320, "Poor", 35, twoWeeksAgo]
    ];
    const assets = rawAssets.map(([tag, category, brand, model, site, location, status, staffId, department, purchaseDate, cost, condition, performanceRate, deletedAt], i) => ({
      id: "20000000-0000-4000-8000-" + String(i + 1).padStart(12, "0"),
      tag,
      serial: `ACM-SN-${String(1e3 + i * 17)}`,
      category,
      brand,
      model,
      site,
      location,
      department,
      status,
      staffId,
      purchaseDate,
      cost,
      condition,
      verifyRequired: i === 2 || i === 15 ? "Yes" : "",
      replacementFixing: i === 15 ? "Battery swap scheduled" : i === 17 ? "Quoted replacement" : "",
      eventDates: "",
      eventDueDate: i === 15 ? "2027-01-15" : "",
      lastDeviceHealthCheckDate: "2026-11-15",
      performanceRate,
      deviceHealthCheckNote: i === 17 ? "Mainboard fault diagnosed by IT." : "Routine quarterly check completed.",
      notes: i === 0 ? "Primary creative workstation." : "Demo inventory record.",
      journal: i === 0 ? [
        { id: "30000000-0000-4000-8000-000000000001", at: yesterday, kind: "upgrade", text: "Confirmed color profile calibration for studio display.", previousSpec: "macOS 15", newSpec: "macOS 15.2 + 64GB RAM verified", reason: "Creative workload readiness" },
        { id: "30000000-0000-4000-8000-000000000002", at: twoWeeksAgo, kind: "note", text: "Initial onboarding intake check passed.", previousSpec: "", newSpec: "", reason: "" }
      ] : i === 3 ? [{ id: "30000000-0000-4000-8000-000000000003", at: lastWeek, kind: "note", text: "GPU thermal paste inspected, temps normal under render load.", previousSpec: "", newSpec: "", reason: "" }] : [],
      deletedAt,
      updatedAt: deletedAt || now
    }));
    const changeProposals = [
      {
        logId: "CL-DEMO01",
        assetId: assets[0].id,
        assetTag: assets[0].tag,
        deviceName: assets[0].model,
        site: assets[0].site,
        reason: "Direct Asset Assignment",
        status: "Confirmed & Applied",
        timestamp: yesterday,
        confirmedAt: yesterday,
        requestedBy: "Demo Admin",
        confirmedBy: "Demo Admin",
        diffSummary: "Assigned to: \u2014 \u2192 Alex Rivera; Status: Available \u2192 Checked out",
        fieldsModified: "Assigned to, Status",
        rawChanges: [
          { field: "Assigned to", oldValue: "", newValue: "Alex Rivera" },
          { field: "Status", oldValue: "Available", newValue: "Checked out" }
        ],
        beforeSnapshot: null,
        thread: [
          { id: "TH-1", author: "Demo Admin", role: "Admin", message: "Handed over at Demo Office A reception.", timestamp: yesterday }
        ],
        threadCount: 1
      },
      {
        logId: "CL-DEMO02",
        assetId: assets[15].id,
        assetTag: assets[15].tag,
        deviceName: assets[15].model,
        site: assets[15].site,
        reason: "Warranty Repair Intake",
        status: "Pending Review",
        timestamp: now,
        confirmedAt: "",
        requestedBy: "Marcus Chen",
        confirmedBy: "",
        diffSummary: "Status: Available \u2192 In repair; Replacement/Fixing: \u2014 \u2192 Battery swap scheduled",
        fieldsModified: "Status, Replacement/Fixing",
        rawChanges: [
          { field: "Status", oldValue: "Available", newValue: "In repair" },
          { field: "Replacement/Fixing", oldValue: "", newValue: "Battery swap scheduled" }
        ],
        beforeSnapshot: null,
        thread: [],
        threadCount: 0
      },
      {
        logId: "CL-DEMO03",
        assetId: assets[3].id,
        assetTag: assets[3].tag,
        deviceName: assets[3].model,
        site: assets[3].site,
        reason: "Direct Asset Edit",
        status: "Confirmed & Applied",
        timestamp: lastWeek,
        confirmedAt: lastWeek,
        requestedBy: "Demo Admin",
        confirmedBy: "Demo Admin",
        diffSummary: "Location: Demo Office A - IT Cage \u2192 Demo Office B - Studio",
        fieldsModified: "Location",
        rawChanges: [
          { field: "Location", oldValue: "Demo Office A - IT Cage", newValue: "Demo Office B - Studio" }
        ],
        beforeSnapshot: null,
        thread: [],
        threadCount: 0
      },
      {
        logId: "CL-DEMO04",
        assetId: assets[17].id,
        assetTag: assets[17].tag,
        deviceName: assets[17].model,
        site: assets[17].site,
        reason: "Condition Reclassification",
        status: "Rejected",
        timestamp: twoWeeksAgo,
        confirmedAt: twoWeeksAgo,
        requestedBy: "Demo Admin",
        confirmedBy: "Demo Admin",
        diffSummary: "Status: Broken \u2192 Retired (rejected pending disposal quote)",
        fieldsModified: "Status",
        rawChanges: [
          { field: "Status", oldValue: "Broken", newValue: "Retired" }
        ],
        beforeSnapshot: null,
        thread: [
          { id: "TH-2", author: "Demo Admin", role: "Admin", message: "Hold until vendor confirms mainboard quote.", timestamp: twoWeeksAgo }
        ],
        threadCount: 1
      },
      {
        logId: "CL-DEMO05",
        assetId: assets[10].id,
        assetTag: assets[10].tag,
        deviceName: assets[10].model,
        site: assets[10].site,
        reason: "Direct Asset Registration",
        status: "Confirmed & Applied",
        timestamp: yesterday,
        confirmedAt: yesterday,
        requestedBy: "Demo Admin",
        confirmedBy: "Demo Admin",
        diffSummary: "Asset Tag ID: \u2014 \u2192 ACME-011; Status: \u2014 \u2192 Available",
        fieldsModified: "Asset Tag ID, Status",
        rawChanges: [
          { field: "Asset Tag ID", oldValue: "", newValue: "ACME-011" },
          { field: "Status", oldValue: "", newValue: "Available" }
        ],
        beforeSnapshot: null,
        thread: [],
        threadCount: 0
      },
      {
        logId: "CL-DEMO06",
        assetId: assets[4].id,
        assetTag: assets[4].tag,
        deviceName: assets[4].model,
        site: assets[4].site,
        reason: "Annual Health Check",
        status: "Confirmed & Applied",
        timestamp: lastWeek,
        confirmedAt: lastWeek,
        requestedBy: "Hana Sato",
        confirmedBy: "Demo Admin",
        diffSummary: "Performance Rate (%): 81 \u2192 84",
        fieldsModified: "Performance Rate (%)",
        rawChanges: [
          { field: "Performance Rate (%)", oldValue: "81", newValue: "84" }
        ],
        beforeSnapshot: null,
        thread: [],
        threadCount: 0
      }
    ];
    const recycleBin = [
      {
        recycleRow: "RB-DEMO-1",
        logId: "CL-OLD001",
        logType: "asset_change_log",
        deletedAt: yesterday,
        deletedBy: "Demo Admin",
        summary: "Removed duplicate test edit on ACME-012",
        payload: {
          logId: "CL-OLD001",
          assetId: assets[11].id,
          assetTag: assets[11].tag,
          deviceName: assets[11].model,
          site: assets[11].site,
          reason: "Duplicate entry cleanup",
          status: "Confirmed & Applied",
          timestamp: twoWeeksAgo,
          diffSummary: "Notes updated",
          fieldsModified: "Notes",
          rawChanges: [],
          thread: [],
          threadCount: 0
        }
      },
      {
        recycleRow: "RB-DEMO-2",
        logId: "LOG-OLD002",
        logType: "action_log",
        deletedAt: lastWeek,
        deletedBy: "Demo Admin",
        summary: "Archived quarterly stocktake reminder log",
        payload: {
          logId: "LOG-OLD002",
          title: "Q3 Stocktake Reminder",
          category: "Audit",
          status: "Completed",
          createdAt: twoWeeksAgo,
          description: "Reminder sent to Demo Office A & B leads."
        }
      }
    ];
    const hardware = {
      ...structuredClone(DEFAULT_HARDWARE),
      roles: [
        { roleId: "designer", label: "Designer", builtIn: true, archived: false },
        { roleId: "3d_designer", label: "3D Designer", builtIn: true, archived: false },
        { roleId: "qa_traffic", label: "QA / Traffic", builtIn: true, archived: false },
        { roleId: "admin_team", label: "Admin team", builtIn: true, archived: false }
      ],
      policies: {
        designer: { minRamGb: 16, minStorageGb: 512, recommendedRamGb: 32, targetLifeYears: 3, notes: "Design suite workload" },
        "3d_designer": { minRamGb: 32, minStorageGb: 1e3, recommendedRamGb: 64, targetLifeYears: 3, notes: "GPU rendering workload" }
      },
      titleMappings: {
        "Senior Product Designer": "designer",
        "3D Motion Designer": "3d_designer",
        "Operations Specialist": "qa_traffic"
      },
      deviceSpecifications: {
        [assets[0].id]: { cpu: "Apple M3 Max (16-core)", ramGb: 64, storageGb: 2e3, gpu: "40-core GPU", os: "macOS 15", updatedAt: yesterday },
        [assets[1].id]: { cpu: "Apple M3 Pro (12-core)", ramGb: 36, storageGb: 1e3, gpu: "18-core GPU", os: "macOS 15", updatedAt: yesterday },
        [assets[3].id]: { cpu: "Intel Core i9-13900H", ramGb: 64, storageGb: 2e3, gpu: "NVIDIA RTX 3500 Ada", os: "Windows 11 Pro", updatedAt: lastWeek }
      },
      assessments: {
        [assets[0].id]: { status: "Meets", summary: "Exceeds design workload baseline.", assessedAt: yesterday },
        [assets[3].id]: { status: "Meets", summary: "RTX GPU verified for 3D motion.", assessedAt: lastWeek }
      }
    };
    return normalizeState({
      schema: 3,
      revision: 12,
      assets,
      staff,
      activity: [
        { id: "act-1", at: now, action: "asset.assign", entityId: assets[0].id, label: "ACME-001" },
        { id: "act-2", at: yesterday, action: "asset.create", entityId: assets[10].id, label: "ACME-011" },
        { id: "act-3", at: lastWeek, action: "asset.edit", entityId: assets[3].id, label: "ACME-004" },
        { id: "act-4", at: twoWeeksAgo, action: "staff.offboard", entityId: staff[10].id, label: "Owen Grant" }
      ],
      receipts: [],
      settings: structuredClone(DEFAULT_SETTINGS),
      changeProposals,
      staffChangeLogs: [
        {
          logId: "SCL-DEMO01",
          staffId: staff[10].id,
          staffName: staff[10].name,
          email: staff[10].email,
          staffCode: staff[10].staffCode,
          site: staff[10].site,
          department: staff[10].department,
          action: "OFFBOARD",
          rawChanges: [{ field: "Status", oldValue: "Active", newValue: "Offboarded" }],
          changes: [{ field: "Status", oldValue: "Active", newValue: "Offboarded" }],
          diffSummary: "Status: Active \u2192 Offboarded",
          summary: "Status: Active \u2192 Offboarded",
          timestamp: lastWeek,
          performedBy: "Demo Admin",
          actor: "Demo Admin"
        },
        {
          logId: "SCL-DEMO02",
          staffId: staff[0].id,
          staffName: staff[0].name,
          email: staff[0].email,
          staffCode: staff[0].staffCode,
          site: staff[0].site,
          department: staff[0].department,
          action: "CREATE",
          rawChanges: [{ field: "Name", oldValue: "", newValue: staff[0].name }],
          changes: [{ field: "Name", oldValue: "", newValue: staff[0].name }],
          diffSummary: "Created staff Alex Rivera",
          summary: "Created staff Alex Rivera",
          timestamp: twoWeeksAgo,
          performedBy: "Demo Admin",
          actor: "Demo Admin"
        }
      ],
      assetNotes: [
        {
          noteId: "NOTE-DEMO01",
          assetId: assets[15].id,
          assetTag: assets[15].tag,
          status: "Open",
          category: "Hardware",
          noteText: "Battery swelling check requested by studio lead.",
          authorName: "Marcus Chen",
          authorEmail: "marcus.chen@acmedemo.example",
          authorRole: "Staff",
          createdAt: yesterday
        }
      ],
      actionLogs: [
        {
          logId: "LOG-DEMO01",
          title: "Q4 Fleet Audit \u2014 Demo Office A",
          category: "Audit",
          status: "Open",
          priority: "Medium",
          site: "Demo Office A",
          description: "Verify serial numbers for all monitors in Floor 3.",
          createdAt: yesterday,
          updatedAt: yesterday,
          author: "Demo Admin"
        },
        {
          logId: "LOG-DEMO02",
          title: "Laptop Refresh Planning (FY27)",
          category: "Procurement",
          status: "In Progress",
          priority: "High",
          site: "Global",
          description: "Identify End-of-Life laptops older than 3 years.",
          createdAt: lastWeek,
          updatedAt: yesterday,
          author: "Demo Admin"
        }
      ],
      specialLogs: [
        {
          logId: "SLOG-DEMO01",
          title: "Annual Vendor Warranty Review",
          category: "Compliance",
          status: "Completed",
          site: "Global",
          description: "Renewed AppleCare+ and Dell ProSupport contracts for Acme Demo Corp.",
          createdAt: twoWeeksAgo,
          updatedAt: lastWeek,
          author: "Demo Admin"
        }
      ],
      logVersions: [],
      dismissedNotifications: [],
      recycleBin,
      reconciliationSessions: [],
      importProfiles: [],
      staffImportSessions: [],
      arianeImportSessions: [],
      hardware
    });
  }
  var Store = class {
    constructor() {
      this._cache = null;
    }
    _persist(state) {
      this._cache = { revision: state.revision, state: structuredClone(state) };
      try {
        if (typeof sessionStorage !== "undefined") {
          sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        }
      } catch (_) {
      }
    }
    async read() {
      if (this._cache) {
        return structuredClone(this._cache.state);
      }
      try {
        if (typeof sessionStorage !== "undefined") {
          const raw = sessionStorage.getItem(STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            const state = normalizeState(parsed);
            this._cache = { revision: state.revision, state: structuredClone(state) };
            return structuredClone(state);
          }
        }
      } catch (_) {
      }
      const seeded = createDemoSeedState();
      this._persist(seeded);
      return structuredClone(seeded);
    }
    async seed() {
      return this.read();
    }
    async reset() {
      this._cache = null;
      try {
        if (typeof sessionStorage !== "undefined") {
          sessionStorage.removeItem(STORAGE_KEY);
        }
      } catch (_) {
      }
      const seeded = createDemoSeedState();
      this._persist(seeded);
      return structuredClone(seeded);
    }
    async view(requestId = null) {
      const s = await this.read();
      const r = requestId ? receiptFor(s, requestId) : null;
      return { ...publicState(s), receipt: r ? { id: r.id, revision: r.revision, entityId: r.entityId } : null };
    }
    async mutate(envelope, opts = {}) {
      validateEnvelope(envelope);
      const initial = await this.read();
      const next = chooseMutation(initial, envelope, void 0, opts);
      const response = (out) => ({
        state: publicState(out.state),
        receipt: { id: out.receipt.id, revision: out.receipt.revision, entityId: out.receipt.entityId },
        replay: out.replay
      });
      if (next.replay) return response(next);
      if (next.state.revision <= initial.revision) {
        throw new DomainError("REVISION_CONFLICT", 409);
      }
      this._persist(next.state);
      return response(next);
    }
    async reserveLogin() {
      return true;
    }
    async resetLogin() {
      return void 0;
    }
    async createSession() {
      return "demo-session-token";
    }
    async sessionValid() {
      return true;
    }
    async revokeSession() {
      return void 0;
    }
    async pruneExpiredSessions() {
      return 0;
    }
  };

  // src/lib/rpc/mapper.mjs
  function mapAssetToLegacy(asset, staffMap = /* @__PURE__ */ new Map()) {
    const owner = asset.staffId ? staffMap.get(asset.staffId) : null;
    const life = computeLifecycle(asset);
    const assignedUser = owner ? owner.name : "Unassigned";
    const userEmail = owner ? owner.email : "";
    const fieldMap = {
      "Asset Tag ID": asset.tag,
      "Serial No": asset.serial || "",
      Category: asset.category,
      Brand: asset.brand || "",
      "Description / Model": asset.model,
      Site: asset.site,
      Location: asset.location || "",
      Department: asset.department || "",
      Status: asset.status,
      "Assigned to": assignedUser,
      "User Email": userEmail,
      "Purchase Date": asset.purchaseDate || "",
      "Cost (NZD)": asset.cost !== null && asset.cost !== void 0 ? String(asset.cost) : "",
      Condition: asset.condition || "",
      "Verify Required": asset.verifyRequired || "",
      "Replacement/Fixing": asset.replacementFixing || "",
      "Event Dates": asset.eventDates || "",
      "Event Due Date": asset.eventDueDate || "",
      "Last Device Health Check Date": asset.lastDeviceHealthCheckDate || "",
      "Performance Rate (%)": asset.performanceRate !== null && asset.performanceRate !== void 0 ? String(asset.performanceRate) : "",
      "Device Health Check Note": asset.deviceHealthCheckNote || "",
      Notes: asset.notes || ""
    };
    return {
      id: asset.id,
      tag: asset.tag,
      serial: asset.serial || "",
      serialNo: asset.serial || "",
      serialNumber: asset.serial || "",
      category: asset.category,
      normalizedCategory: asset.category,
      brand: asset.brand || "",
      model: asset.model,
      deviceName: asset.model,
      description: asset.model,
      site: asset.site,
      location: asset.location || "",
      department: asset.department || "",
      dept: asset.department || "",
      userDepartment: asset.department || "",
      status: asset.status,
      staffId: asset.staffId || "",
      assignedUser,
      assignedTo: assignedUser,
      userEmail,
      purchaseDate: asset.purchaseDate || "",
      cost: asset.cost ?? null,
      condition: asset.condition || "",
      verifyRequired: asset.verifyRequired || "",
      replacementFixing: asset.replacementFixing || "",
      eventDates: asset.eventDates || "",
      eventDueDate: asset.eventDueDate || "",
      lastDeviceHealthCheckDate: asset.lastDeviceHealthCheckDate || "",
      performanceRate: asset.performanceRate ?? null,
      deviceHealthCheckNote: asset.deviceHealthCheckNote || "",
      notes: asset.notes || "",
      journal: Array.isArray(asset.journal) ? asset.journal : [],
      lifecycleStatus: life.stage,
      usefulLifeYears: life.usefulLifeYears,
      ageYears: life.ageYears,
      bookValueEndYear: life.bookValue,
      deletedAt: asset.deletedAt || null,
      updatedAt: asset.updatedAt || "",
      fieldMap
    };
  }
  function mapStaffToLegacy(s) {
    return {
      id: s.id,
      staffId: s.id,
      staffCode: s.staffCode || "",
      employeeIdCode: s.staffCode || "",
      name: s.name,
      fullName: s.name,
      email: s.email,
      site: s.site,
      sites: s.site ? [s.site] : [],
      department: s.department || "",
      departments: s.department ? [s.department] : [],
      title: s.title || "",
      titles: s.title ? [s.title] : [],
      employmentType: s.employmentType || "",
      level: s.level || "",
      seniority: s.seniority || "",
      reportingManager: s.reportingManager || "",
      managerEmail: s.managerEmail || "",
      region: s.region || "",
      status: s.status,
      rowCount: 1,
      isMultiRow: false,
      updatedAt: s.updatedAt || ""
    };
  }
  function mapActivityToLegacy(entry) {
    const isAssetAction = String(entry.action || "").startsWith("asset.");
    return {
      id: entry.id,
      logId: entry.id,
      timestamp: entry.at,
      date: String(entry.at || "").slice(0, 10),
      action: entry.action,
      type: entry.action,
      title: entry.action || "Activity",
      assetTag: isAssetAction ? entry.label || "" : "",
      assets: isAssetAction ? entry.label || "" : "",
      assetId: isAssetAction ? entry.entityId || null : null,
      entityId: entry.entityId || null,
      site: "",
      notes: entry.label || "",
      rawDesc: entry.label || "",
      status: "Confirmed & Applied",
      description: `${entry.action}: ${entry.label || ""}`
    };
  }
  function mapSettingsToLegacy(settings) {
    return {
      sites: settings?.sites || [],
      categories: settings?.categories || [],
      departments: settings?.departments || [],
      locations: settings?.locations || [],
      statuses: STATUSES
    };
  }

  // src/lib/rpc/helpers.mjs
  function findAsset(assets, ref, includeDeleted = false) {
    if (!ref) return null;
    const target = String(ref).trim().toLowerCase();
    return assets.find(
      (a) => (includeDeleted || !a.deletedAt) && (a.id.toLowerCase() === target || a.tag.toLowerCase() === target)
    ) || null;
  }
  function findStaff(staffList, ref) {
    if (!ref) return null;
    const target = String(ref).trim().toLowerCase();
    return staffList.find(
      (s) => s.id.toLowerCase() === target || s.email.toLowerCase() === target || s.staffCode && s.staffCode.toLowerCase() === target
    ) || null;
  }
  var UNASSIGNED_SENTINELS = /* @__PURE__ */ new Set(["unassigned", "none", "-", "n/a"]);
  function resolveStaffExact(staffList, ref) {
    if (!ref) return { staff: null, ambiguous: false };
    const target = String(ref).trim().toLowerCase();
    if (!target) return { staff: null, ambiguous: false };
    const exact2 = staffList.find(
      (s) => s.id.toLowerCase() === target || s.email.toLowerCase() === target || s.staffCode && s.staffCode.toLowerCase() === target
    );
    if (exact2) return { staff: exact2, ambiguous: false };
    const byName = staffList.filter((s) => s.name.trim().toLowerCase() === target);
    if (byName.length === 1) return { staff: byName[0], ambiguous: false };
    if (byName.length > 1) return { staff: null, ambiguous: true };
    return { staff: null, ambiguous: false };
  }
  function parseOptionalNumeric(v) {
    if (v === null || v === void 0) return null;
    if (typeof v === "string") {
      const trimmed = v.trim();
      if (!trimmed) return null;
      const cleaned = trimmed.replace(/^\$\s*/, "").replace(/,/g, "").replace(/\s*%$/, "");
      return cleaned ? Number(cleaned) : NaN;
    }
    return Number(v);
  }
  function toAssetFields(raw = {}, base = {}) {
    const costRaw = raw.cost ?? base.cost ?? null;
    const perfRaw = raw.performanceRate ?? base.performanceRate ?? null;
    return {
      tag: String(raw.tag ?? raw.assetTag ?? raw["Asset Tag ID"] ?? base.tag ?? ""),
      serial: String(raw.serial ?? raw.serialNo ?? raw.serialNumber ?? raw["Serial No"] ?? base.serial ?? ""),
      category: String(raw.category ?? base.category ?? "Laptop"),
      brand: String(raw.brand ?? base.brand ?? ""),
      model: String(raw.model ?? raw.deviceName ?? raw.description ?? raw["Description / Model"] ?? base.model ?? ""),
      site: String(raw.site ?? base.site ?? "Demo Office A"),
      location: String(raw.location ?? base.location ?? ""),
      department: String(raw.department ?? raw.dept ?? raw.userDepartment ?? base.department ?? ""),
      status: String(raw.status ?? base.status ?? "Available"),
      purchaseDate: String(raw.purchaseDate ?? base.purchaseDate ?? ""),
      cost: parseOptionalNumeric(costRaw),
      condition: String(raw.condition ?? base.condition ?? ""),
      verifyRequired: String(raw.verifyRequired ?? base.verifyRequired ?? ""),
      replacementFixing: String(raw.replacementFixing ?? base.replacementFixing ?? ""),
      eventDates: String(raw.eventDates ?? base.eventDates ?? ""),
      eventDueDate: String(raw.eventDueDate ?? base.eventDueDate ?? ""),
      lastDeviceHealthCheckDate: String(raw.lastDeviceHealthCheckDate ?? base.lastDeviceHealthCheckDate ?? ""),
      performanceRate: parseOptionalNumeric(perfRaw),
      deviceHealthCheckNote: String(raw.deviceHealthCheckNote ?? base.deviceHealthCheckNote ?? ""),
      notes: String(raw.notes ?? base.notes ?? "")
    };
  }
  function toStaffFields(raw = {}, base = {}) {
    return {
      name: String(raw.name ?? raw.fullName ?? base.name ?? ""),
      email: String(raw.email ?? base.email ?? ""),
      staffCode: String(raw.staffCode ?? base.staffCode ?? ""),
      site: String(raw.site ?? base.site ?? "Demo Office A"),
      department: String(raw.department ?? base.department ?? ""),
      title: String(raw.title ?? base.title ?? ""),
      employmentType: String(raw.employmentType ?? base.employmentType ?? ""),
      level: String(raw.level ?? base.level ?? ""),
      seniority: String(raw.seniority ?? base.seniority ?? ""),
      reportingManager: String(raw.reportingManager ?? base.reportingManager ?? ""),
      managerEmail: String(raw.managerEmail ?? base.managerEmail ?? ""),
      region: String(raw.region ?? base.region ?? ""),
      status: String(raw.status ?? base.status ?? "Active")
    };
  }
  var DIRECT_FIELD_MAP = {
    Tag: "tag",
    "Asset Tag ID": "tag",
    "Serial No": "serial",
    Serial: "serial",
    Category: "category",
    Brand: "brand",
    Model: "model",
    "Description / Model": "model",
    Site: "site",
    Location: "location",
    Department: "department",
    Status: "status",
    "Purchase Date": "purchaseDate",
    Cost: "cost",
    "Cost (NZD)": "cost",
    Condition: "condition",
    "Verify Required": "verifyRequired",
    "Replacement/Fixing": "replacementFixing",
    "Event Dates": "eventDates",
    "Event Due Date": "eventDueDate",
    "Last Device Health Check Date": "lastDeviceHealthCheckDate",
    "Performance Rate (%)": "performanceRate",
    "Device Health Check Note": "deviceHealthCheckNote",
    Notes: "notes"
  };
  var LOWER_DIRECT_FIELD_MAP = Object.fromEntries(
    Object.entries(DIRECT_FIELD_MAP).map(([k, v]) => [k.trim().toLowerCase(), v])
  );
  var EDITABLE_ASSET_FIELDS = /* @__PURE__ */ new Set([
    "tag",
    "serial",
    "category",
    "brand",
    "model",
    "site",
    "location",
    "department",
    "status",
    "purchaseDate",
    "cost",
    "condition",
    "verifyRequired",
    "replacementFixing",
    "eventDates",
    "eventDueDate",
    "lastDeviceHealthCheckDate",
    "performanceRate",
    "deviceHealthCheckNote",
    "notes"
  ]);
  function resolveDirectFieldKey(rawField, _asset = {}) {
    const trimmed = String(rawField || "").trim();
    if (!trimmed) return null;
    if (Object.hasOwn(DIRECT_FIELD_MAP, trimmed)) return DIRECT_FIELD_MAP[trimmed];
    const lower = trimmed.toLowerCase();
    if (Object.hasOwn(LOWER_DIRECT_FIELD_MAP, lower)) return LOWER_DIRECT_FIELD_MAP[lower];
    if (EDITABLE_ASSET_FIELDS.has(trimmed)) return trimmed;
    return null;
  }

  // src/lib/rpc/assets.mjs
  var UNASSIGNABLE_ASSET_STATUSES = /* @__PURE__ */ new Set(["broken", "in repair", "lost", "disposed", "retired", "sold"]);
  function generateUniqueAssetTag(assets) {
    const existing = new Set(assets.map((a) => normalizeTag(a.tag)).filter(Boolean));
    for (let i = assets.length + 1; i <= assets.length + 1e4; i += 1) {
      const candidate = `AST-${String(i).padStart(4, "0")}`;
      if (!existing.has(normalizeTag(candidate))) return candidate;
    }
    return `AST-${randomUUID().slice(0, 6).toUpperCase()}`;
  }
  function evaluateAssignmentConsistency(asset, staffMap) {
    const owner = asset.staffId ? staffMap.get(asset.staffId) || null : null;
    const conflictErrors = [];
    if (asset.staffId && !owner) conflictErrors.push("STAFF_MISSING: Linked staffId does not exist in directory.");
    if (owner && owner.status !== "Active") conflictErrors.push(`STAFF_OFFBOARDED: Linked staff '${owner.name}' is ${owner.status}.`);
    if (Boolean(asset.staffId) !== (asset.status === "Checked out")) {
      conflictErrors.push(`STATUS_MISMATCH: Asset status '${asset.status}' conflicts with assignment.`);
    }
    const hasConflict = conflictErrors.length > 0;
    const validationState = hasConflict ? "CONFLICT" : asset.staffId ? "LINKED" : "UNASSIGNED";
    return {
      hasConflict,
      validationState,
      conflictErrors,
      owner,
      holdingStaff: owner ? [`${owner.name} (${owner.id}) [${owner.status}]`] : []
    };
  }
  async function handleAssetsRpc({ store: store2, state, staffMap, activeAssets, method, arg0, expectedRevision }) {
    switch (method) {
      case "fetchAssetMasterFullData":
      case "getAssetMasterInitialData":
      case "fetchAssetMasterSyncData":
        return {
          status: 200,
          revision: state.revision,
          body: {
            success: true,
            dbRevision: state.revision,
            assets: activeAssets.map((a) => mapAssetToLegacy(a, staffMap)),
            staff: state.staff.map(mapStaffToLegacy),
            ...mapSettingsToLegacy(state.settings),
            timestamp: (/* @__PURE__ */ new Date()).toISOString()
          }
        };
      case "getAssetDetails":
      case "fetchAssetDetails":
      case "getAssetMasterDetails": {
        const ref = typeof arg0 === "object" && arg0 !== null ? arg0.assetId || arg0.id || arg0.tag : arg0;
        const asset = findAsset(state.assets, ref);
        if (!asset) {
          return { status: 404, revision: state.revision, body: { success: false, code: "ASSET_NOT_FOUND", message: "Asset not found." } };
        }
        return { status: 200, revision: state.revision, body: { success: true, asset: mapAssetToLegacy(asset, staffMap), dbRevision: state.revision } };
      }
      case "addNewAssetRecord": {
        const raw = arg0 && typeof arg0 === "object" ? arg0 : {};
        const fields = toAssetFields(raw);
        if (!fields.tag.trim()) {
          fields.tag = generateUniqueAssetTag(state.assets);
        }
        const assigneeRef = String(raw.staffId || raw.userEmail || raw.assignedUser || "").trim();
        const hasAssigneeRef = Boolean(assigneeRef) && !UNASSIGNED_SENTINELS.has(assigneeRef.toLowerCase());
        let assignee = null;
        if (hasAssigneeRef) {
          const resolved = resolveStaffExact(state.staff, assigneeRef);
          if (resolved.ambiguous) {
            return {
              status: 409,
              revision: state.revision,
              body: { success: false, code: "AMBIGUOUS_STAFF", message: `Multiple staff profiles match '${assigneeRef}'. Use email or Staff ID.` }
            };
          }
          if (!resolved.staff) {
            return {
              status: 404,
              revision: state.revision,
              body: { success: false, code: "STAFF_NOT_FOUND", message: `Assignee '${assigneeRef}' not found.` }
            };
          }
          assignee = resolved.staff;
        }
        if (assignee && assignee.status !== "Active") {
          return {
            status: 409,
            revision: state.revision,
            body: { success: false, code: "STAFF_INACTIVE", message: `Cannot assign to inactive staff '${assignee.name}'.` }
          };
        }
        if (assignee) {
          const rawStatusLower = String(raw.status ?? "").trim().toLowerCase();
          if (UNASSIGNABLE_ASSET_STATUSES.has(rawStatusLower)) {
            return {
              status: 409,
              revision: state.revision,
              body: { success: false, code: "ASSIGNMENT_STATUS_CONFLICT", message: `Cannot assign an asset with status '${raw.status}'.` }
            };
          }
          fields.status = "Available";
        } else if (fields.status === "Checked out") {
          fields.status = "Available";
        }
        const createOut = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "asset.create", data: fields }
        });
        let finalState = createOut.state;
        const createdId = createOut.receipt.entityId;
        if (assignee) {
          const assignOut = await store2.mutate({
            requestId: randomUUID(),
            expectedRevision: finalState.revision,
            command: { type: "asset.assign", data: { id: createdId, staffId: assignee.id } }
          });
          finalState = assignOut.state;
        }
        const created = finalState.assets.find((a) => a.id === createdId);
        const nextMap = new Map(finalState.staff.map((s) => [s.id, s]));
        return {
          status: 200,
          revision: finalState.revision,
          body: {
            success: true,
            assetTag: created.tag,
            asset: mapAssetToLegacy(created, nextMap),
            message: `Asset '${created.tag}' registered successfully.`,
            dbRevision: finalState.revision
          }
        };
      }
      case "proposeNewAssetRecord": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : null;
        if (!p) {
          return { status: 400, revision: state.revision, body: { success: false, message: "Missing asset proposal payload." } };
        }
        const tag = String(p.assetTag || p.tag || "").trim();
        if (!tag || !normalizeTag(tag)) {
          return { status: 400, revision: state.revision, body: { success: false, message: "Asset Tag is required to submit proposal." } };
        }
        const targetNorm = normalizeTag(tag);
        if (activeAssets.some((a) => normalizeTag(a.tag) === targetNorm)) {
          return { status: 409, revision: state.revision, body: { success: false, code: "TAG_CONFLICT", message: `Cannot propose new asset: Asset tag '${tag}' already exists in Asset Master.` } };
        }
        const serial = String(p.serial || p.serialNo || "").trim();
        const proposedStatus = String(p.status ?? "Available").trim() || "Available";
        if (serial && !SERIAL_EXEMPT_STATUSES.has(proposedStatus) && activeAssets.some((a) => a.serial && !SERIAL_EXEMPT_STATUSES.has(a.status) && a.serial.trim().toLowerCase() === serial.toLowerCase())) {
          return { status: 409, revision: state.revision, body: { success: false, code: "SERIAL_CONFLICT", message: `Cannot propose new asset: Serial number '${serial}' conflicts with an active asset.` } };
        }
        const devName = String(p.deviceName || p.model || (p.brand ? `${p.brand} ${p.category || ""}`.trim() : tag));
        const rawChanges = [
          { field: "Asset Tag ID", oldValue: "(New)", newValue: tag },
          { field: "Description / Model", oldValue: "-", newValue: devName },
          { field: "Category", oldValue: "-", newValue: String(p.category || "") },
          { field: "Brand", oldValue: "-", newValue: String(p.brand || "") },
          { field: "Serial No", oldValue: "-", newValue: serial },
          { field: "Site", oldValue: "-", newValue: String(p.site || "") },
          { field: "Location", oldValue: "-", newValue: String(p.location || "") },
          { field: "Status", oldValue: "Unregistered", newValue: String(p.status || "") },
          { field: "Assigned to", oldValue: "-", newValue: String(p.assignedUser || "") },
          { field: "Department", oldValue: "-", newValue: String(p.userDepartment || p.department || "") },
          { field: "Purchase Date", oldValue: "-", newValue: String(p.purchaseDate || "") },
          { field: "Cost (NZD)", oldValue: "-", newValue: String(p.cost ?? "") }
        ];
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: {
            type: "proposal.create",
            data: {
              assetTag: tag,
              deviceName: devName,
              site: String(p.site || "Global"),
              reason: "New Asset Proposal",
              diffSummary: `Proposal: Register new asset ${tag} (${devName})`,
              fieldsModified: "All Fields",
              proposedAsset: p,
              rawChanges,
              requestedBy: "IT Staff",
              requestedEmail: ""
            }
          }
        });
        return {
          status: 200,
          revision: out.state.revision,
          body: { success: true, logId: out.receipt.entityId, message: `Asset proposal submitted for administrator review (Log #${out.receipt.entityId}).`, dbRevision: out.state.revision }
        };
      }
      case "adminDeleteAssetMasterRecord":
      case "deleteAssetMasterRow": {
        const ref = typeof arg0 === "object" && arg0 !== null ? arg0.id || arg0.assetId || arg0.tag : arg0;
        const asset = findAsset(state.assets, ref);
        if (!asset) {
          return { status: 404, revision: state.revision, body: { success: false, code: "ASSET_NOT_FOUND", message: "Asset not found." } };
        }
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "asset.delete", data: { id: asset.id } }
        });
        return { status: 200, revision: out.state.revision, body: { success: true, message: "Asset moved to recycle bin.", dbRevision: out.state.revision } };
      }
      case "addCustomSite": {
        const siteVal = String(arg0 ?? "").trim();
        if (!siteVal) {
          return { status: 400, revision: state.revision, body: { success: false, message: "Site name cannot be empty." } };
        }
        const nextSites = state.settings.sites.some((s) => s.toLowerCase() === siteVal.toLowerCase()) ? state.settings.sites : [...state.settings.sites, siteVal];
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: {
            type: "settings.update",
            data: { ...state.settings, sites: nextSites }
          }
        });
        return {
          status: 200,
          revision: out.state.revision,
          body: { success: true, site: siteVal, message: `Site '${siteVal}' registered successfully.`, dbRevision: out.state.revision }
        };
      }
      case "adminPreviewAssetAssignmentRepair":
      case "getAssetAssignmentConflictReport": {
        const tag = typeof arg0 === "object" && arg0 !== null ? String(arg0.assetTag || arg0.tag || "").trim() : String(arg0 || "").trim();
        if (!tag) {
          return { status: 400, revision: state.revision, body: { success: false, message: "Asset tag is required for assignment repair preview." } };
        }
        const asset = findAsset(state.assets, tag);
        if (!asset) {
          return { status: 404, revision: state.revision, body: { success: false, message: `Asset '${tag}' not found in Asset Master.` } };
        }
        const evalRes = evaluateAssignmentConsistency(asset, staffMap);
        const currAssigned = evalRes.owner ? evalRes.owner.name : "";
        const currEmail = evalRes.owner ? evalRes.owner.email : "";
        return {
          status: 200,
          revision: state.revision,
          body: {
            success: true,
            dbRevision: state.revision,
            preview: {
              assetTag: asset.tag,
              deviceName: asset.model || "Hardware Asset",
              status: asset.status,
              department: asset.department || "",
              site: asset.site || "",
              hasConflict: evalRes.hasConflict,
              validationState: evalRes.validationState,
              conflictErrors: evalRes.conflictErrors,
              current: {
                assignedUser: currAssigned,
                userEmail: currEmail,
                staffId: asset.staffId || "",
                holdingStaff: evalRes.holdingStaff
              },
              proposed: {
                assignedUser: evalRes.hasConflict ? "" : currAssigned,
                userEmail: evalRes.hasConflict ? "" : currEmail,
                staffId: evalRes.hasConflict ? "" : asset.staffId || "",
                holdingStaff: []
              },
              explanation: evalRes.hasConflict ? "Clear conflicting staff link and reset asset status to Available." : "Assignment identity is consistent.",
              isDryRun: true
            }
          }
        };
      }
      case "adminRepairAssetAssignment": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : {};
        const tag = String(p.assetTag || p.tag || "").trim();
        if (!tag) {
          return { status: 400, revision: state.revision, body: { success: false, message: "Asset tag is required." } };
        }
        if (!p.confirm) {
          return { status: 400, revision: state.revision, body: { success: false, message: "Explicit confirmation (confirm: true) is required to apply assignment repair." } };
        }
        const asset = findAsset(state.assets, tag);
        if (!asset) {
          return { status: 404, revision: state.revision, body: { success: false, message: `Asset '${tag}' not found in Asset Master.` } };
        }
        const evalRes = evaluateAssignmentConsistency(asset, staffMap);
        if (!evalRes.hasConflict) {
          return { status: 409, revision: state.revision, body: { success: false, message: `No assignment consistency conflict was detected for '${tag}'; repair was not applied.`, validationState: evalRes.validationState } };
        }
        const cmd = asset.staffId ? { type: "asset.unassign", data: { id: asset.id } } : { type: "asset.edit", data: { id: asset.id, fields: toAssetFields({ status: "Available" }, asset) } };
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: cmd
        });
        const repaired = out.state.assets.find((a) => a.id === asset.id);
        const nextMap = new Map(out.state.staff.map((s) => [s.id, s]));
        return {
          status: 200,
          revision: out.state.revision,
          body: { success: true, asset: mapAssetToLegacy(repaired, nextMap), message: `Repaired assignment consistency for '${tag}'.`, dbRevision: out.state.revision }
        };
      }
      default:
        return null;
    }
  }

  // src/lib/rpc/staff.mjs
  function resolveStaffForDelete(staffList, identifier) {
    const idStr = String(identifier || "").trim();
    if (!idStr) return { error: { status: 400, message: "Staff identifier is required." } };
    const direct = staffList.find(
      (s) => s.id.toLowerCase() === idStr.toLowerCase() || s.staffCode && s.staffCode.toLowerCase() === idStr.toLowerCase()
    );
    if (direct) return { staff: direct };
    const clean = idStr.toLowerCase();
    const emailMatches = staffList.filter((s) => s.email && s.email.toLowerCase() === clean);
    if (emailMatches.length === 1) return { staff: emailMatches[0] };
    if (emailMatches.length > 1) return { error: { status: 409, message: `Ambiguous profile: Multiple staff profiles share email '${idStr}'.` } };
    const nameMatches = staffList.filter((s) => s.name && s.name.trim().toLowerCase() === clean);
    if (nameMatches.length === 1) return { staff: nameMatches[0] };
    if (nameMatches.length > 1) return { error: { status: 409, message: `Ambiguous staff name: Multiple staff profiles share name '${idStr}'.` } };
    return { error: { status: 404, message: `Staff member '${idStr}' not found.` } };
  }
  async function handleStaffRpc({ store: store2, state, activeAssets, method, arg0, args, expectedRevision }) {
    switch (method) {
      case "fetchStaffDirectory":
      case "getStaffDirectoryData":
      case "fetchStaffDirectoryFullData": {
        const staff = state.staff.map(mapStaffToLegacy);
        return { status: 200, revision: state.revision, body: { success: true, staff, rawRows: staff, dbRevision: state.revision } };
      }
      case "getStaffDetails": {
        const targetId = String(typeof arg0 === "object" && arg0 ? arg0.staffId || arg0.id || arg0.email || arg0.name : arg0 || "").trim();
        const lower = targetId.toLowerCase();
        const matched = targetId ? state.staff.find(
          (s) => s.id.toLowerCase() === lower || s.staffCode && s.staffCode.toLowerCase() === lower || s.email.toLowerCase() === lower || s.name.trim().toLowerCase() === lower
        ) : null;
        if (!matched) {
          return { status: 404, revision: state.revision, body: { success: false, code: "STAFF_NOT_FOUND", message: `Staff member '${targetId}' not found.` } };
        }
        return { status: 200, revision: state.revision, body: { success: true, staff: mapStaffToLegacy(matched), dbRevision: state.revision } };
      }
      case "fetchStaffChangeLogs": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : {};
        const allLogs = Array.isArray(state.staffChangeLogs) && state.staffChangeLogs.length > 0 ? state.staffChangeLogs : state.activity.filter((e) => String(e.action || "").startsWith("staff.")).map(mapActivityToLegacy);
        const totalCount = allLogs.length;
        const limit = Number.isInteger(Number(p.limit)) && Number(p.limit) > 0 ? Number(p.limit) : null;
        const offset = Number.isInteger(Number(p.offset)) && Number(p.offset) >= 0 ? Number(p.offset) : 0;
        const logs = limit ? allLogs.slice(offset, offset + limit) : allLogs;
        return {
          status: 200,
          revision: state.revision,
          body: {
            success: true,
            count: logs.length,
            totalCount,
            offset: limit ? offset : 0,
            limit: limit ?? totalCount,
            hasMore: limit ? offset + logs.length < totalCount : false,
            logs,
            dbRevision: state.revision
          }
        };
      }
      case "adminCreateStaffRecord":
      case "createStaffRecord": {
        const raw = arg0 || {};
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "staff.create", data: toStaffFields(raw) }
        });
        const saved = out.state.staff.find((s) => s.id === out.receipt.entityId);
        return {
          status: 200,
          revision: out.state.revision,
          body: { success: true, staff: mapStaffToLegacy(saved), message: "Staff created.", dbRevision: out.state.revision }
        };
      }
      case "adminSaveStaffMember":
      case "saveStaffMember":
      case "adminUpdateStaffRecord":
      case "updateStaffRecord": {
        const raw = arg0 || {};
        const explicitRef = String(raw.staffId || raw.id || "").trim();
        const isUpdateOnly = method === "adminUpdateStaffRecord" || method === "updateStaffRecord";
        if (isUpdateOnly && !explicitRef) {
          return { status: 400, revision: state.revision, body: { success: false, code: "INVALID_INPUT", message: "Staff ID is required for update." } };
        }
        const existing = explicitRef ? findStaff(state.staff, explicitRef) : null;
        if (explicitRef && !existing) {
          return { status: 404, revision: state.revision, body: { success: false, code: "STAFF_NOT_FOUND", message: `Staff member '${explicitRef}' not found.` } };
        }
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: existing ? { type: "staff.edit", data: { id: existing.id, fields: toStaffFields(raw, existing) } } : { type: "staff.create", data: toStaffFields(raw) }
        });
        const saved = out.state.staff.find((s) => s.id === (existing?.id || out.receipt.entityId));
        return {
          status: 200,
          revision: out.state.revision,
          body: { success: true, staff: mapStaffToLegacy(saved), message: "Staff saved.", dbRevision: out.state.revision }
        };
      }
      case "adminDeleteStaffRow":
      case "deleteStaffMember":
      case "adminDeleteStaffRecord":
      case "deleteStaffRecord": {
        const identifier = typeof arg0 === "object" && arg0 ? arg0.staffId || arg0.id || arg0.email || arg0.name : arg0;
        const res = resolveStaffForDelete(state.staff, identifier);
        if (res.error) {
          return { status: res.error.status, revision: state.revision, body: { success: false, message: res.error.message } };
        }
        const assignedCount = activeAssets.filter((a) => a.staffId === res.staff.id).length;
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "staff.delete", data: { id: res.staff.id } }
        });
        return {
          status: 200,
          revision: out.state.revision,
          body: { success: true, unassignedAssetsCount: assignedCount, message: "Staff record deleted.", dbRevision: out.state.revision }
        };
      }
      case "adminReconcileFormerEmployee":
      case "reconcileFormerEmployeeUser": {
        const raw = arg0 || {};
        const staff = findStaff(state.staff, raw.staffId || raw.id || raw.email);
        if (!staff) {
          return { status: 404, revision: state.revision, body: { success: false, code: "STAFF_NOT_FOUND", message: "Staff member not found." } };
        }
        let currentRev = expectedRevision;
        const assigned = activeAssets.filter((a) => a.staffId === staff.id);
        for (const a of assigned) {
          const out = await store2.mutate({
            requestId: randomUUID(),
            expectedRevision: currentRev,
            command: { type: "asset.unassign", data: { id: a.id } }
          });
          currentRev = out.state.revision;
        }
        const offOut = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision: currentRev,
          command: { type: "staff.edit", data: { id: staff.id, fields: toStaffFields({ status: "Offboarded" }, staff) } }
        });
        return {
          status: 200,
          revision: offOut.state.revision,
          body: { success: true, updatedAssetsCount: assigned.length, message: "Staff offboarded.", dbRevision: offOut.state.revision }
        };
      }
      case "adminLinkAssetUserToStaffProfile":
      case "reconcileUnlinkedAssetUser": {
        const staffRef = arg0;
        const tags = Array.isArray(args[1]) ? args[1] : [];
        const staff = findStaff(state.staff, staffRef);
        if (!staff) {
          return { status: 404, revision: state.revision, body: { success: false, code: "STAFF_NOT_FOUND", message: "Staff member not found." } };
        }
        const uniqueAssetIds = [];
        const seenIds = /* @__PURE__ */ new Set();
        for (const tag of tags) {
          const asset = findAsset(state.assets, tag);
          if (!asset) {
            return { status: 404, revision: state.revision, body: { success: false, code: "ASSET_NOT_FOUND", message: `Asset '${tag}' not found.` } };
          }
          if (!seenIds.has(asset.id)) {
            seenIds.add(asset.id);
            uniqueAssetIds.push(asset.id);
          }
        }
        let currentRev = expectedRevision;
        let latestAssets = state.assets;
        let count = 0;
        for (const assetId of uniqueAssetIds) {
          const asset = latestAssets.find((a) => a.id === assetId && !a.deletedAt);
          if (asset && asset.staffId !== staff.id) {
            const out = await store2.mutate({
              requestId: randomUUID(),
              expectedRevision: currentRev,
              command: { type: "asset.assign", data: { id: asset.id, staffId: staff.id } }
            });
            currentRev = out.state.revision;
            latestAssets = out.state.assets;
            count++;
          }
        }
        return { status: 200, revision: currentRev, body: { success: true, count, message: `Linked ${count} asset(s).`, dbRevision: currentRev } };
      }
      case "adminResolveStaffRow": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : null;
        if (!p) {
          return { status: 400, revision: state.revision, body: { success: false, code: "INVALID_INPUT", message: "Missing resolution payload." } };
        }
        const action = String(p.action || "LINK_TO_PROFILE");
        if (action !== "LINK_TO_PROFILE") {
          return { status: 400, revision: state.revision, body: { success: false, code: "INVALID_ACTION", message: `Unsupported resolution action '${action}'.` } };
        }
        const target = findStaff(state.staff, p.targetStaffId);
        if (!target) {
          return { status: 404, revision: state.revision, body: { success: false, code: "STAFF_NOT_FOUND", message: `Target staff profile '${p.targetStaffId || ""}' not found.` } };
        }
        let currentRev = expectedRevision;
        if (p.sourceStaffId) {
          const source = findStaff(state.staff, p.sourceStaffId);
          if (!source) {
            return { status: 404, revision: state.revision, body: { success: false, code: "STAFF_NOT_FOUND", message: `Source staff profile '${p.sourceStaffId}' not found.` } };
          }
          if (source.id === target.id) {
            return { status: 400, revision: state.revision, body: { success: false, code: "INVALID_INPUT", message: "Cannot link or delete a staff profile against itself." } };
          }
          for (const a of activeAssets.filter((x) => x.staffId === source.id)) {
            const out = await store2.mutate({
              requestId: randomUUID(),
              expectedRevision: currentRev,
              command: { type: "asset.assign", data: { id: a.id, staffId: target.id } }
            });
            currentRev = out.state.revision;
          }
          const delOut = await store2.mutate({
            requestId: randomUUID(),
            expectedRevision: currentRev,
            command: { type: "staff.delete", data: { id: source.id } }
          });
          currentRev = delOut.state.revision;
        }
        return {
          status: 200,
          revision: currentRev,
          body: { success: true, staff: mapStaffToLegacy(target), message: "Staff row resolved.", dbRevision: currentRev }
        };
      }
      case "adminPreviewStaffImport": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : null;
        const rows = Array.isArray(p?.rows) ? p.rows : null;
        if (!rows) {
          return { status: 400, revision: state.revision, body: { success: false, message: "Import rows array is required." } };
        }
        const results = [];
        let newCount = 0;
        let updateCount = 0;
        let invalidCount = 0;
        for (let i = 0; i < rows.length; i++) {
          const r = rows[i] || {};
          const name = String(r.name || r.fullName || "").trim();
          const email2 = String(r.email || "").trim().toLowerCase();
          const staffCode = String(r.staffCode || "").trim();
          if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email2)) {
            invalidCount++;
            results.push({ rowIndex: i + 1, action: "invalid", reason: "Missing name or valid email", data: r });
            continue;
          }
          const match = state.staff.find(
            (s) => r.staffId && s.id === r.staffId || staffCode && s.staffCode && s.staffCode.toLowerCase() === staffCode.toLowerCase() || s.email.toLowerCase() === email2
          );
          if (match) {
            updateCount++;
            results.push({ rowIndex: i + 1, action: "update", targetId: match.id, data: r });
          } else {
            newCount++;
            results.push({ rowIndex: i + 1, action: "new", data: r });
          }
        }
        const sessionId = randomUUID().replace(/-/g, "");
        const expiresAtUtc = new Date(Date.now() + 2 * 60 * 60 * 1e3).toISOString();
        const summary = { total: rows.length, newCount, updateCount, invalidCount };
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: {
            type: "staff.importSession.save",
            data: {
              sessionId,
              fileName: String(p.fileName || "staff_list.csv"),
              rows,
              summary,
              results,
              expiresAtUtc
            }
          }
        });
        return {
          status: 200,
          revision: out.state.revision,
          body: {
            success: true,
            importSessionId: sessionId,
            sessionExpiresAtUtc: expiresAtUtc,
            previewFingerprint: `${state.staff.length}_${rows.length}_${sessionId.slice(0, 8)}`,
            summary,
            results,
            dbRevision: out.state.revision
          }
        };
      }
      case "adminCommitStaffImport": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : {};
        const sessionId = String(p.importSessionId || "").trim();
        const session = (state.staffImportSessions || []).find((s) => s.sessionId === sessionId);
        const exp = Date.parse(session?.expiresAtUtc);
        if (!session || !Number.isFinite(exp) || exp <= Date.now()) {
          return { status: 404, revision: state.revision, body: { success: false, code: "SESSION_NOT_FOUND", message: "Import session is missing or expired." } };
        }
        let currentRev = expectedRevision;
        let latestState = state;
        let createdCount = 0;
        let updatedCount = 0;
        let skippedCount = 0;
        for (const item of session.results || []) {
          if (item.action === "new") {
            const out = await store2.mutate({
              requestId: randomUUID(),
              expectedRevision: currentRev,
              command: { type: "staff.create", data: toStaffFields(item.data) }
            });
            currentRev = out.state.revision;
            latestState = out.state;
            createdCount++;
          } else if (item.action === "update" && item.targetId) {
            const existing = latestState.staff.find((s) => s.id === item.targetId);
            if (existing) {
              const out = await store2.mutate({
                requestId: randomUUID(),
                expectedRevision: currentRev,
                command: { type: "staff.edit", data: { id: existing.id, fields: toStaffFields(item.data, existing) } }
              });
              currentRev = out.state.revision;
              latestState = out.state;
              updatedCount++;
            } else {
              skippedCount++;
            }
          } else {
            skippedCount++;
          }
        }
        const consumeOut = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision: currentRev,
          command: { type: "staff.importSession.consume", data: { sessionId } }
        });
        return {
          status: 200,
          revision: consumeOut.state.revision,
          body: {
            success: true,
            createdCount,
            updatedCount,
            skippedCount,
            message: `Staff import committed: ${createdCount} created, ${updatedCount} updated.`,
            dbRevision: consumeOut.state.revision
          }
        };
      }
      default:
        return null;
    }
  }

  // src/lib/rpc/changeMgmt.mjs
  var VALID_ASSET_STATUSES = /* @__PURE__ */ new Set([
    "Available",
    "Checked out",
    "In repair",
    "Broken",
    "Lost",
    "Retired",
    "Disposed",
    "Sold"
  ]);
  var RETURN_STATUSES = /* @__PURE__ */ new Set(["Available", "In repair", "Broken"]);
  var UNASSIGNABLE_ASSET_STATUSES2 = /* @__PURE__ */ new Set(["broken", "in repair", "lost", "disposed", "retired", "sold"]);
  var ASSIGN_FIELD_PRIORITY = {
    staffid: 1,
    "staff id": 1,
    "user email": 2,
    email: 2,
    "assigned to": 3,
    "assigned user": 3
  };
  function isValidYmd(raw) {
    if (raw === "") return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
    const [y, m, d] = raw.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d;
  }
  function findProposal(state, logId) {
    const idStr = String(logId || "").trim();
    if (!idStr) return null;
    return (state.changeProposals || []).find((p) => p.logId === idStr) || null;
  }
  async function handleChangeMgmtRpc({ store: store2, state, staffMap, method, arg0, args, expectedRevision }) {
    switch (method) {
      case "getDirectAssetEditContext": {
        const ref = typeof arg0 === "object" && arg0 !== null ? arg0.assetId || arg0.id || arg0.tag : arg0;
        const asset = findAsset(state.assets, ref);
        if (!asset) {
          return { status: 404, revision: state.revision, body: { success: false, code: "ASSET_NOT_FOUND", message: "Asset not found." } };
        }
        return {
          status: 200,
          revision: state.revision,
          body: {
            success: true,
            asset: mapAssetToLegacy(asset, staffMap),
            dbRevision: state.revision,
            suggestedStaffId: asset.staffId || "",
            staffProfiles: state.staff.map((s) => ({ staffId: s.id, name: s.name, email: s.email, status: s.status }))
          }
        };
      }
      case "saveAssetDirect": {
        const payload = arg0 || {};
        const asset = findAsset(state.assets, payload.assetId || payload.id);
        if (!asset) {
          return { status: 404, revision: state.revision, body: { success: false, code: "ASSET_NOT_FOUND", message: "Asset not found." } };
        }
        const targetRev = Number.isSafeInteger(payload.expectedRevision) ? payload.expectedRevision : expectedRevision;
        const patch = {};
        for (const ch of Array.isArray(payload.changes) ? payload.changes : []) {
          const key = resolveDirectFieldKey(ch.field, asset);
          if (key) patch[key] = ch.newValue;
        }
        const hasStaffChange = payload.staffId !== void 0 && payload.staffId !== "__KEEP__";
        const rawTargetStaff = hasStaffChange ? String(payload.staffId || "").trim() : "";
        const isUnassign = hasStaffChange && !rawTargetStaff && Boolean(asset.staffId);
        const resolvedStaff = rawTargetStaff ? findStaff(state.staff, rawTargetStaff) : null;
        const targetStaffId = hasStaffChange ? resolvedStaff ? resolvedStaff.id : rawTargetStaff || null : null;
        const isAssign = hasStaffChange && Boolean(targetStaffId) && targetStaffId !== asset.staffId;
        if (!isUnassign && !isAssign && Object.keys(patch).length === 0) {
          return {
            status: 200,
            revision: state.revision,
            body: { success: true, asset: mapAssetToLegacy(asset, staffMap), message: "Asset saved.", dbRevision: state.revision }
          };
        }
        if (isUnassign) {
          if (!("status" in patch) || patch.status === "Checked out") {
            patch.status = "Available";
          }
          if (!("department" in patch)) {
            patch.department = "";
          }
        }
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision: targetRev,
          command: {
            type: "asset.saveDirect",
            data: {
              id: asset.id,
              fields: toAssetFields(patch, asset),
              hasStaffChange: isUnassign || isAssign,
              targetStaffId: isAssign ? targetStaffId : null
            }
          }
        });
        const updated = out.state.assets.find((a) => a.id === asset.id);
        const nextMap = new Map(out.state.staff.map((s) => [s.id, s]));
        return {
          status: 200,
          revision: out.state.revision,
          body: { success: true, asset: mapAssetToLegacy(updated, nextMap), message: "Asset saved.", dbRevision: out.state.revision }
        };
      }
      case "fetchAssetMasterChangeLogs": {
        const p = arg0 && typeof arg0 === "object" && !Array.isArray(arg0) ? arg0 : args[1] && typeof args[1] === "object" && !Array.isArray(args[1]) ? args[1] : {};
        const proposals = [...state.changeProposals || []];
        const pending = proposals.filter((l) => l.status === "Pending Review" || l.status === "Conflict - Needs Reconciliation");
        const assetSiteById = /* @__PURE__ */ new Map();
        const assetSiteByTag = /* @__PURE__ */ new Map();
        for (const a of state.assets || []) {
          if (!a || !a.site) continue;
          if (a.id) assetSiteById.set(String(a.id), a.site);
          if (a.tag) assetSiteByTag.set(String(a.tag).trim().toUpperCase(), a.site);
        }
        const resolveLogSite = (l) => {
          const direct = String(l?.site || "").trim();
          if (direct) return direct;
          if (l?.assetId && assetSiteById.has(String(l.assetId))) return assetSiteById.get(String(l.assetId));
          const tagKey = String(l?.assetTag || "").trim().toUpperCase();
          if (tagKey && assetSiteByTag.has(tagKey)) return assetSiteByTag.get(tagKey);
          return "";
        };
        const siteSet = /* @__PURE__ */ new Set();
        for (const s of state.settings?.sites || []) {
          const clean = String(s || "").trim();
          if (clean) siteSet.add(clean);
        }
        for (const l of proposals) {
          const rs = resolveLogSite(l);
          if (rs) siteSet.add(rs);
        }
        const availableSites = [...siteSet].sort((a, b) => a.localeCompare(b));
        let logs = proposals;
        if (p.pendingOnly === true || p.scope === "pending_summary" || p.scope === "active_pending" || p.status === "pending_queue") {
          logs = pending;
        } else {
          if (p.status && p.status !== "All" && p.status !== "All Statuses") {
            logs = logs.filter((l) => String(l.status || "").toLowerCase() === String(p.status).trim().toLowerCase());
          }
          const siteFilter = String(p.site || "").trim().toLowerCase();
          if (siteFilter && siteFilter !== "all" && siteFilter !== "all sites") {
            logs = logs.filter((l) => resolveLogSite(l).toLowerCase() === siteFilter);
          }
          const tag = String(p.assetTag || p.tag || "").trim().toUpperCase();
          if (tag) {
            logs = logs.filter((l) => String(l.assetTag || "").toUpperCase().includes(tag));
          }
          const q = String(p.search || p.query || p.q || "").trim().toLowerCase();
          if (q) {
            logs = logs.filter(
              (l) => [l.logId, l.assetTag, l.reason, l.requestedBy, l.diffSummary, l.deviceName, l.status, resolveLogSite(l)].some(
                (x) => String(x || "").toLowerCase().includes(q)
              )
            );
          }
        }
        const isPendingSummary = p.pendingOnly === true || p.scope === "pending_summary" || p.scope === "active_pending" || p.status === "pending_queue";
        const latestConfirmedByTag = {};
        if (isPendingSummary) {
          const appliedSorted = proposals.filter((l) => l.assetTag && l.status && (l.status === "Confirmed & Applied" || l.status === "Approved & Applied" || String(l.status).includes("Applied"))).sort((a, b) => String(b.confirmedAt || b.timestamp || "").localeCompare(String(a.confirmedAt || a.timestamp || "")));
          for (const l of appliedSorted) {
            const tagKey = String(l.assetTag).trim().toUpperCase();
            if (!latestConfirmedByTag[tagKey]) {
              latestConfirmedByTag[tagKey] = {
                lastModified: l.confirmedAt || l.timestamp || "",
                lastModifiedBy: l.confirmedBy || l.requestedBy || "",
                logId: l.logId || ""
              };
            }
          }
        }
        return {
          status: 200,
          revision: state.revision,
          body: {
            success: true,
            count: logs.length,
            pendingCount: pending.length,
            totalPendingCount: pending.length,
            totalHistoryCount: proposals.length,
            totalCount: logs.length,
            availableSites,
            logs,
            ...isPendingSummary ? { latestConfirmedByTag } : {},
            dbRevision: state.revision
          }
        };
      }
      case "deleteAssetChangeLog":
      case "deleteAuditHistoryLog": {
        const logId = String(typeof arg0 === "object" && arg0 ? arg0.logId || arg0.id : arg0 || "").trim();
        if (!logId) {
          return { status: 400, revision: state.revision, body: { success: false, code: "INVALID_INPUT", message: "Log ID is required." } };
        }
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "changeLog.delete", data: { logId } }
        });
        return {
          status: 200,
          revision: out.state.revision,
          body: { success: true, logId, message: `Audit log '${logId}' moved to Recycle Bin.`, dbRevision: out.state.revision }
        };
      }
      case "deleteAssetChangeLogsBatch":
      case "deleteAuditHistoryBatch": {
        const rawIds = Array.isArray(arg0) ? arg0 : arg0 && typeof arg0 === "object" ? Array.isArray(arg0.logIds) ? arg0.logIds : Array.isArray(arg0.ids) ? arg0.ids : [] : [];
        const cleanIds = [...new Set(rawIds.map((x) => String(x ?? "").trim()).filter(Boolean))];
        if (cleanIds.length === 0) {
          return { status: 400, revision: state.revision, body: { success: false, code: "INVALID_INPUT", message: "Select at least one audit log ID to delete." } };
        }
        if (cleanIds.length > 200) {
          return { status: 400, revision: state.revision, body: { success: false, code: "BATCH_TOO_LARGE", message: "Select up to 200 audit logs per batch (Recycle Bin limit)." } };
        }
        const byId = new Map((state.changeProposals || []).map((p) => [String(p.logId), p]));
        const toDelete = [];
        const skippedProtected = [];
        const notFound = [];
        for (const idStr of cleanIds) {
          const prop = byId.get(idStr);
          if (!prop) {
            notFound.push(idStr);
          } else if (/^CHG-ARIANE-/i.test(idStr) || prop.officialImportReceipt) {
            skippedProtected.push(idStr);
          } else {
            toDelete.push(idStr);
          }
        }
        if (toDelete.length === 0) {
          return {
            status: skippedProtected.length > 0 ? 403 : 404,
            revision: state.revision,
            body: {
              success: false,
              code: skippedProtected.length > 0 ? "OFFICIAL_IMPORT_RECEIPT_IMMUTABLE" : "PROPOSAL_NOT_FOUND",
              message: skippedProtected.length > 0 ? "Selected records are read-only official import receipts." : "None of the selected audit logs were found.",
              skippedProtected,
              notFound,
              dbRevision: state.revision
            }
          };
        }
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "changeLog.deleteBatch", data: { logIds: toDelete } }
        });
        return {
          status: 200,
          revision: out.state.revision,
          body: {
            success: true,
            count: toDelete.length,
            deletedIds: toDelete,
            skippedProtected,
            notFound,
            message: `Moved ${toDelete.length} audit history record(s) to Recycle Bin.`,
            dbRevision: out.state.revision
          }
        };
      }
      case "clearAssetChangeLogs":
      case "clearAuditHistory": {
        const targets = (state.changeProposals || []).filter(
          (p) => !/^CHG-ARIANE-/i.test(String(p.logId || "")) && !p.officialImportReceipt
        );
        if (targets.length === 0) {
          return {
            status: 200,
            revision: state.revision,
            body: { success: true, count: 0, message: "Audit history is already empty.", dbRevision: state.revision }
          };
        }
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "changeLog.clear", data: {} }
        });
        return {
          status: 200,
          revision: out.state.revision,
          body: { success: true, count: targets.length, message: `Moved ${targets.length} audit history record(s) to Recycle Bin.`, dbRevision: out.state.revision }
        };
      }
      case "submitStagedAssetChange":
      case "proposeAssetChange":
      case "submitAssetMasterRowChangeProposal": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : null;
        if (!p) {
          return { status: 400, revision: state.revision, body: { success: false, message: "Missing staged change data." } };
        }
        const tag = String(p.assetTag || p.tag || "").trim();
        const assetRef = p.assetId || p.id || tag;
        if (!assetRef) {
          return { status: 400, revision: state.revision, body: { success: false, message: "Asset tag parameter required." } };
        }
        const asset = findAsset(state.assets, assetRef);
        if (!asset) {
          return { status: 404, revision: state.revision, body: { success: false, message: `Target asset '${tag || assetRef}' not found in Asset Master.` } };
        }
        const changes = Array.isArray(p.changes) ? p.changes : [];
        const diffSummary = changes.length ? changes.map((c) => `${c.field}: ${c.oldValue ?? ""} -> ${c.newValue ?? ""}`).join("; ") : String(p.reason || "Modification");
        const fieldsModified = changes.length ? changes.map((c) => c.field).join(", ") : "Multiple";
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: {
            type: "proposal.create",
            data: {
              assetId: asset.id,
              assetTag: asset.tag,
              deviceName: asset.model || String(p.deviceName || "Hardware Asset"),
              site: asset.site || String(p.site || "Global"),
              reason: String(p.reason || "Modification"),
              diffSummary,
              fieldsModified,
              proposedAsset: {},
              rawChanges: changes,
              requestedBy: String(p.requestedBy || "Staff"),
              requestedEmail: String(p.requestedEmail || "")
            }
          }
        });
        return {
          status: 200,
          revision: out.state.revision,
          body: { success: true, logId: out.receipt.entityId, message: `Changes staged successfully for review (Log #${out.receipt.entityId}).`, dbRevision: out.state.revision }
        };
      }
      case "fetchAssetChangeThread":
      case "fetchChangeThread": {
        const logId = String(typeof arg0 === "object" && arg0 ? arg0.logId || arg0.id : arg0 || "").trim();
        if (!logId) {
          return { status: 400, revision: state.revision, body: { success: false, message: "Log ID required." } };
        }
        const log = findProposal(state, logId);
        if (!log) {
          return { status: 404, revision: state.revision, body: { success: false, message: `Log #${logId} not found.` } };
        }
        return { status: 200, revision: state.revision, body: { success: true, log, thread: log.thread || [], dbRevision: state.revision } };
      }
      case "addAssetChangeComment":
      case "addLogComment":
      case "addThreadComment": {
        const isObj = arg0 && typeof arg0 === "object";
        const logId = isObj ? String(arg0.logId || arg0.id || "") : String(arg0 || "");
        const author = isObj ? String(arg0.author || "Staff") : String(args[1] || "Staff");
        const message = isObj ? String(arg0.text || arg0.message || "") : String(args[2] || "");
        const tag = isObj ? String(arg0.tag || "general") : String(args[3] || "general");
        const authorEmail = isObj ? String(arg0.authorEmail || "") : String(args[4] || "");
        const role = isObj ? String(arg0.role || "Staff") : String(args[5] || "Staff");
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "proposal.comment.add", data: { logId, author, authorEmail, role, tag, message, type: "comment" } }
        });
        const updated = findProposal(await store2.read(), logId);
        return { status: 200, revision: out.state.revision, body: { success: true, thread: updated?.thread || [], message: "Comment posted.", dbRevision: out.state.revision } };
      }
      case "acknowledgeAssetThreadComment": {
        const isObj = arg0 && typeof arg0 === "object";
        const logId = isObj ? String(arg0.logId || arg0.id || "") : String(arg0 || "");
        const messageId = isObj ? String(arg0.messageId || arg0.msgId || "") : String(args[1] || "");
        const acknowledgedBy = isObj ? String(arg0.checkerName || "IT Admin") : String(args[2] || "IT Admin");
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "proposal.comment.ack", data: { logId, messageId, acknowledgedBy } }
        });
        const updated = findProposal(await store2.read(), logId);
        return { status: 200, revision: out.state.revision, body: { success: true, thread: updated?.thread || [], message: "Comment acknowledged.", dbRevision: out.state.revision } };
      }
      case "confirmAndApplyAssetChange":
      case "applyActionLogReview":
      case "approveAssetChange": {
        const isObj = arg0 && typeof arg0 === "object";
        const logId = isObj ? String(arg0.logId || arg0.id || "") : String(arg0 || "");
        const approver = isObj ? String(arg0.approver || "IT Admin") : String(args[1] || "IT Admin");
        const prop = findProposal(state, logId);
        if (!prop) {
          return { status: 404, revision: state.revision, body: { success: false, message: `Log #${logId} not found.` } };
        }
        if (!["Pending Review", "Conflict - Needs Reconciliation"].includes(prop.status)) {
          return { status: 400, revision: state.revision, body: { success: false, message: `Change request has already been processed (Current status: '${prop.status}').` } };
        }
        let currentRev = expectedRevision;
        let beforeSnapshot = null;
        let appliedAssetId = null;
        if (prop.reason === "New Asset Proposal") {
          const rawProposed = prop.proposedAsset || { tag: prop.assetTag, model: prop.deviceName, site: prop.site };
          const createFields = toAssetFields(rawProposed);
          const assigneeRef = String(rawProposed.staffId || rawProposed.userEmail || rawProposed.assignedUser || "").trim();
          const hasAssigneeRef = Boolean(assigneeRef) && !UNASSIGNED_SENTINELS.has(assigneeRef.toLowerCase());
          let assignee = null;
          if (hasAssigneeRef) {
            const resolved = resolveStaffExact(state.staff, assigneeRef);
            if (resolved.ambiguous) {
              return {
                status: 409,
                revision: state.revision,
                body: { success: false, code: "AMBIGUOUS_STAFF", message: `Multiple staff profiles match '${assigneeRef}'. Use email or Staff ID.` }
              };
            }
            if (!resolved.staff) {
              return {
                status: 404,
                revision: state.revision,
                body: { success: false, code: "STAFF_NOT_FOUND", message: `Assignee '${assigneeRef}' not found.` }
              };
            }
            if (resolved.staff.status !== "Active") {
              return {
                status: 409,
                revision: state.revision,
                body: { success: false, code: "STAFF_INACTIVE", message: `Cannot assign to inactive staff '${resolved.staff.name}'.` }
              };
            }
            const rawStatusLower = String(rawProposed.status ?? "").trim().toLowerCase();
            if (UNASSIGNABLE_ASSET_STATUSES2.has(rawStatusLower)) {
              return {
                status: 409,
                revision: state.revision,
                body: { success: false, code: "ASSIGNMENT_STATUS_CONFLICT", message: `Cannot assign an asset with status '${rawProposed.status}'.` }
              };
            }
            assignee = resolved.staff;
            createFields.status = "Available";
          } else if (createFields.status === "Checked out") {
            createFields.status = "Available";
          }
          const out = await store2.mutate({
            requestId: randomUUID(),
            expectedRevision: currentRev,
            command: { type: "asset.create", data: createFields }
          }, { skipAuditLog: true });
          currentRev = out.state.revision;
          appliedAssetId = out.receipt.entityId;
          if (assignee) {
            const assignOut = await store2.mutate({
              requestId: randomUUID(),
              expectedRevision: currentRev,
              command: { type: "asset.assign", data: { id: appliedAssetId, staffId: assignee.id } }
            }, { skipAuditLog: true });
            currentRev = assignOut.state.revision;
          }
        } else {
          const asset = findAsset(state.assets, prop.assetId || prop.appliedAssetId || prop.assetTag);
          if (!asset) {
            return { status: 404, revision: state.revision, body: { success: false, message: `Target asset '${prop.assetTag}' not found.` } };
          }
          const { journal: _j, ...leanBefore } = asset;
          beforeSnapshot = structuredClone(leanBefore);
          appliedAssetId = asset.id;
          const patch = {};
          const assignCandidates = [];
          for (const ch of prop.rawChanges || []) {
            const rawFieldLow = String(ch?.field || "").trim().toLowerCase();
            if (Object.hasOwn(ASSIGN_FIELD_PRIORITY, rawFieldLow)) {
              assignCandidates.push({ priority: ASSIGN_FIELD_PRIORITY[rawFieldLow], value: String(ch?.newValue ?? "").trim() });
              continue;
            }
            const key = resolveDirectFieldKey(ch?.field, asset);
            if (key) patch[key] = ch.newValue;
          }
          let hasStaffChange = false;
          let targetStaffId = null;
          if (assignCandidates.length > 0) {
            assignCandidates.sort((a, b) => a.priority - b.priority);
            const nonEmpty = assignCandidates.find((c) => c.value && !UNASSIGNED_SENTINELS.has(c.value.toLowerCase()));
            if (!nonEmpty) {
              if (asset.staffId) {
                hasStaffChange = true;
                targetStaffId = null;
                if (!("status" in patch) || patch.status === "Checked out") patch.status = "Available";
                if (!("department" in patch)) patch.department = "";
              }
            } else {
              const resolved = resolveStaffExact(state.staff, nonEmpty.value);
              if (resolved.ambiguous) {
                return {
                  status: 409,
                  revision: state.revision,
                  body: { success: false, code: "AMBIGUOUS_STAFF", message: `Multiple staff profiles match '${nonEmpty.value}'. Use email or Staff ID.` }
                };
              }
              if (!resolved.staff) {
                return {
                  status: 404,
                  revision: state.revision,
                  body: { success: false, code: "STAFF_NOT_FOUND", message: `Assignee '${nonEmpty.value}' not found.` }
                };
              }
              if (resolved.staff.status !== "Active") {
                return {
                  status: 409,
                  revision: state.revision,
                  body: { success: false, code: "STAFF_INACTIVE", message: `Cannot assign to inactive staff '${resolved.staff.name}'.` }
                };
              }
              if (resolved.staff.id !== asset.staffId) {
                hasStaffChange = true;
                targetStaffId = resolved.staff.id;
              }
            }
          } else if (patch.status && patch.status !== "Checked out" && asset.staffId) {
            hasStaffChange = true;
            targetStaffId = null;
            if (!("department" in patch)) patch.department = "";
          }
          if (Object.keys(patch).length > 0 || hasStaffChange) {
            const out = await store2.mutate({
              requestId: randomUUID(),
              expectedRevision: currentRev,
              command: {
                type: "asset.saveDirect",
                data: {
                  id: asset.id,
                  fields: toAssetFields(patch, asset),
                  hasStaffChange,
                  targetStaffId
                }
              }
            }, { skipAuditLog: true });
            currentRev = out.state.revision;
          }
        }
        const fin = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision: currentRev,
          command: {
            type: "proposal.updateStatus",
            data: { logId: prop.logId, status: "Confirmed & Applied", actor: approver, reason: "", supersededByLogId: "", beforeSnapshot, appliedAssetId }
          }
        });
        return { status: 200, revision: fin.state.revision, body: { success: true, logId: prop.logId, message: "Change confirmed and applied.", dbRevision: fin.state.revision } };
      }
      case "rejectAssetChange": {
        const isObj = arg0 && typeof arg0 === "object";
        const logId = isObj ? String(arg0.logId || arg0.id || "") : String(arg0 || "");
        const reason = isObj ? String(arg0.reason || "Rejected by reviewer") : String(args[1] || "Rejected by reviewer");
        const approver = isObj ? String(arg0.approver || "IT Admin") : String(args[2] || "IT Admin");
        const prop = findProposal(state, logId);
        if (!prop) {
          return { status: 404, revision: state.revision, body: { success: false, message: `Log #${logId} not found.` } };
        }
        if (!["Pending Review", "Conflict - Needs Reconciliation"].includes(prop.status)) {
          return { status: 400, revision: state.revision, body: { success: false, message: `Change request has already been processed (Current status: '${prop.status}').` } };
        }
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "proposal.updateStatus", data: { logId: prop.logId, status: "Rejected", actor: approver, reason, supersededByLogId: "", beforeSnapshot: prop.beforeSnapshot ?? null, appliedAssetId: prop.appliedAssetId ?? null } }
        });
        return { status: 200, revision: out.state.revision, body: { success: true, message: `Log #${logId} rejected.`, dbRevision: out.state.revision } };
      }
      case "markAssetChangeSuperseded": {
        const isObj = arg0 && typeof arg0 === "object";
        const logId = isObj ? String(arg0.logId || arg0.id || "") : String(arg0 || "");
        const reason = isObj ? String(arg0.reason || "Superseded by administrative review") : String(args[1] || "Superseded by administrative review");
        const supersededByLogId = isObj ? String(arg0.supersededByLogId || "") : String(args[2] || "");
        const prop = findProposal(state, logId);
        if (!prop) {
          return { status: 404, revision: state.revision, body: { success: false, message: `Change Log #${logId} not found.` } };
        }
        if (["Confirmed & Applied", "Rejected"].includes(prop.status)) {
          return { status: 400, revision: state.revision, body: { success: false, message: `Change request has already been finalized with status '${prop.status}'.` } };
        }
        let out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "proposal.updateStatus", data: { logId: prop.logId, status: "Superseded", actor: "IT Admin", reason, supersededByLogId, beforeSnapshot: prop.beforeSnapshot ?? null, appliedAssetId: prop.appliedAssetId ?? null } }
        });
        out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision: out.state.revision,
          command: {
            type: "proposal.comment.add",
            data: { logId: prop.logId, author: "IT Admin", authorEmail: "", role: "Admin", tag: "superseded", message: `Proposal marked as superseded: ${reason}${supersededByLogId ? ` (Superseding Log: ${supersededByLogId})` : ""}`, type: "status_change" }
          }
        });
        return { status: 200, revision: out.state.revision, body: { success: true, message: `Proposal #${logId} marked as superseded.`, dbRevision: out.state.revision } };
      }
      case "createRevisedAssetChangeProposal": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : null;
        if (!p) {
          return { status: 400, revision: state.revision, body: { success: false, message: "Missing revised proposal payload." } };
        }
        const origId = String(p.originalLogId || p.logId || "").trim();
        const orig = origId ? findProposal(state, origId) : null;
        const tag = String(p.assetTag || p.tag || orig?.assetTag || "").trim();
        const assetRef = p.assetId || p.id || orig?.assetId || tag;
        const asset = findAsset(state.assets, assetRef);
        if (!asset) {
          return { status: 404, revision: state.revision, body: { success: false, message: `Target asset '${tag || assetRef}' not found.` } };
        }
        const changes = Array.isArray(p.changes) ? p.changes : [];
        const diffSummary = changes.length ? changes.map((c) => `${c.field}: ${c.oldValue ?? ""} -> ${c.newValue ?? ""}`).join("; ") : String(p.reason || "Revised Proposal");
        let out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: {
            type: "proposal.create",
            data: {
              assetId: asset.id,
              assetTag: asset.tag,
              deviceName: asset.model || "Hardware Asset",
              site: asset.site || "Global",
              reason: String(p.reason || "Revised Proposal"),
              diffSummary,
              fieldsModified: changes.map((c) => c.field).join(", ") || "Multiple",
              proposedAsset: {},
              rawChanges: changes,
              requestedBy: String(p.requestedBy || "Staff"),
              requestedEmail: String(p.requestedEmail || "")
            }
          }
        });
        const newLogId = out.receipt.entityId;
        if (orig && !["Confirmed & Applied", "Rejected"].includes(orig.status)) {
          out = await store2.mutate({
            requestId: randomUUID(),
            expectedRevision: out.state.revision,
            command: { type: "proposal.updateStatus", data: { logId: orig.logId, status: "Superseded", actor: "IT Admin", reason: "Superseded by revised proposal", supersededByLogId: newLogId, beforeSnapshot: orig.beforeSnapshot ?? null, appliedAssetId: orig.appliedAssetId ?? null } }
          });
        }
        return { status: 200, revision: out.state.revision, body: { success: true, logId: newLogId, supersededLogId: orig?.logId || "", message: `Revised proposal #${newLogId} created.`, dbRevision: out.state.revision } };
      }
      case "rollbackAssetChange": {
        const logId = String(typeof arg0 === "object" && arg0 ? arg0.logId || arg0.id : arg0 || "").trim();
        if (!logId) {
          return { status: 400, revision: state.revision, body: { success: false, message: "Log ID parameter required for rollback." } };
        }
        const prop = findProposal(state, logId);
        if (!prop) {
          return { status: 404, revision: state.revision, body: { success: false, message: "Log not found." } };
        }
        if (prop.status === "Rolled Back") {
          return { status: 400, revision: state.revision, body: { success: false, message: `Change request #${logId} has already been rolled back.` } };
        }
        if (!["Confirmed & Applied", "Approved", "Applied"].includes(prop.status)) {
          return { status: 400, revision: state.revision, body: { success: false, message: `Only confirmed changes can be rolled back (Current status: '${prop.status}').` } };
        }
        let currentRev = expectedRevision;
        const isCreationLog = prop.reason === "New Asset Proposal" || prop.reason === "Direct Asset Registration";
        if (isCreationLog) {
          const createdRef = prop.appliedAssetId || prop.assetId || prop.assetTag;
          const created = createdRef ? findAsset(state.assets, createdRef) : null;
          if (!created) {
            return {
              status: 404,
              revision: state.revision,
              body: { success: false, code: "ASSET_NOT_FOUND", message: "Cannot roll back registration because the asset no longer exists or is already deleted.", dbRevision: state.revision }
            };
          }
          if (created.staffId) {
            const uOut = await store2.mutate({ requestId: randomUUID(), expectedRevision: currentRev, command: { type: "asset.unassign", data: { id: created.id } } }, { skipAuditLog: true });
            currentRev = uOut.state.revision;
          }
          const dOut = await store2.mutate({ requestId: randomUUID(), expectedRevision: currentRev, command: { type: "asset.delete", data: { id: created.id } } }, { skipAuditLog: true });
          currentRev = dOut.state.revision;
        } else if (prop.beforeSnapshot) {
          const snap = prop.beforeSnapshot;
          const targetRef = prop.appliedAssetId || prop.assetId || prop.assetTag;
          let asset = findAsset(state.assets, targetRef, true);
          if (!asset) {
            return {
              status: 404,
              revision: state.revision,
              body: { success: false, code: "ASSET_NOT_FOUND", message: "Cannot roll back because the target asset was permanently purged.", dbRevision: state.revision }
            };
          }
          const snapStaffId = snap.staffId ? String(snap.staffId).trim() : "";
          if (snapStaffId) {
            const prevStaff = findStaff(state.staff, snapStaffId);
            if (!prevStaff || prevStaff.status !== "Active") {
              return {
                status: 409,
                revision: state.revision,
                body: {
                  success: false,
                  code: "STAFF_OFFBOARDED",
                  message: "Cannot roll back assignment because the previous staff assignee is offboarded or no longer exists.",
                  dbRevision: state.revision
                }
              };
            }
          }
          if (asset.deletedAt) {
            const resOut = await store2.mutate({
              requestId: randomUUID(),
              expectedRevision: currentRev,
              command: { type: "asset.restore", data: { id: asset.id } }
            }, { skipAuditLog: true });
            currentRev = resOut.state.revision;
            asset = resOut.state.assets.find((a) => a.id === asset.id) || asset;
          }
          const rollbackFields = toAssetFields(snap, asset);
          if (!snapStaffId && rollbackFields.status === "Checked out") {
            rollbackFields.status = "Available";
          }
          const rOut = await store2.mutate({
            requestId: randomUUID(),
            expectedRevision: currentRev,
            command: {
              type: "asset.saveDirect",
              data: {
                id: asset.id,
                fields: rollbackFields,
                hasStaffChange: true,
                targetStaffId: snapStaffId || null
              }
            }
          }, { skipAuditLog: true });
          currentRev = rOut.state.revision;
        } else {
          return {
            status: 400,
            revision: state.revision,
            body: {
              success: false,
              code: "ROLLBACK_NOT_SUPPORTED",
              message: `Audit log #${logId} ('${prop.reason || "Unknown"}') does not have a before-state snapshot and cannot be rolled back.`,
              dbRevision: state.revision
            }
          };
        }
        const fin = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision: currentRev,
          command: { type: "proposal.updateStatus", data: { logId: prop.logId, status: "Rolled Back", actor: "IT Admin", reason: "Rolled back", supersededByLogId: "", beforeSnapshot: prop.beforeSnapshot ?? null, appliedAssetId: prop.appliedAssetId ?? null } }
        });
        return { status: 200, revision: fin.state.revision, body: { success: true, message: `Change #${logId} rolled back.`, dbRevision: fin.state.revision } };
      }
      case "fetchAssetActivityHistory": {
        const ref = typeof arg0 === "object" && arg0 !== null ? arg0.assetTag || arg0.assetId || arg0.tag : arg0;
        const asset = findAsset(state.assets, ref);
        const targetTag = (asset ? asset.tag : String(ref || "")).trim().toLowerCase();
        const targetId = asset ? asset.id : "";
        const matchesTarget = (rec) => {
          if (!rec) return false;
          if (targetId && rec.assetId) return rec.assetId === targetId;
          if (!targetTag) return false;
          const candidates = [rec.assetTag, rec.assets, rec.asset].filter(Boolean).map((x) => String(x).trim().toLowerCase());
          return candidates.some((c) => c === targetTag || c.split(/[\s,;|]+/).some((t) => t.trim() === targetTag));
        };
        const activities = [];
        for (const l of state.changeProposals || []) {
          if (!matchesTarget(l)) continue;
          activities.push({
            source: "change_log",
            id: l.logId,
            title: l.reason || "Asset Change Request",
            date: l.timestamp || "",
            rawDate: l.timestamp || "",
            status: l.status || "",
            category: "Staged Modification",
            site: l.site || asset?.site || "Global",
            user: l.requestedBy || "",
            email: l.requestedEmail || "",
            summary: l.diffSummary || ""
          });
        }
        for (const n of state.assetNotes || []) {
          if (!matchesTarget(n)) continue;
          activities.push({
            source: "notes_log",
            id: n.noteId,
            title: `Asset Review Note (${asset?.tag || ref || ""})`,
            date: n.createdAt || "",
            rawDate: n.createdAt || "",
            status: n.status || "",
            category: "Audit Note",
            site: n.site || asset?.site || "Global",
            user: n.authorName || "",
            email: n.authorEmail || "",
            summary: n.noteText || ""
          });
        }
        for (const t of state.actionLogs || []) {
          if (!matchesTarget(t)) continue;
          activities.push({
            source: "activity_log",
            id: t.id,
            title: t.title || t.type || "Activity Log",
            date: t.createdAt || t.createdDate || t.date || t.timestamp || "",
            rawDate: t.createdAt || t.createdDate || t.date || t.timestamp || "",
            status: t.status || "",
            category: t.category || t.type || "Activity",
            site: t.site || asset?.site || "Global",
            user: t.fullName || t.user || "",
            email: t.email || "",
            summary: t.notes || t.description || ""
          });
        }
        for (const sp of state.specialLogs || []) {
          if (!matchesTarget(sp)) continue;
          activities.push({
            source: "special_log",
            id: sp.id,
            title: sp.title || "Special Action Log",
            date: sp.createdAt || sp.dateCreated || sp.date || sp.timestamp || "",
            rawDate: sp.createdAt || sp.dateCreated || sp.date || sp.timestamp || "",
            status: sp.status || "",
            category: sp.category || "Special Action",
            site: sp.site || asset?.site || "Global",
            user: sp.loggedBy || "",
            email: sp.email || "",
            summary: sp.notes || sp.details || ""
          });
        }
        activities.sort((a, b) => String(b.rawDate || "").localeCompare(String(a.rawDate || "")));
        return {
          status: 200,
          revision: state.revision,
          body: { success: true, activities, logs: activities, totalCount: activities.length, dbRevision: state.revision }
        };
      }
      case "fetchAssetNotes":
      case "fetchAssetDiscussions": {
        const ref = typeof arg0 === "object" && arg0 !== null ? arg0.assetTag || arg0.assetId || arg0.tag : arg0;
        const asset = ref ? findAsset(state.assets, ref) : null;
        const targetTag = (asset ? asset.tag : String(ref || "")).trim().toLowerCase();
        const notes = (state.assetNotes || []).filter((n) => !ref || String(n.assetTag || "").toLowerCase() === targetTag);
        return {
          status: 200,
          revision: state.revision,
          body: { success: true, notes, assetNotes: asset ? asset.notes || "" : "", dbRevision: state.revision }
        };
      }
      case "createAssetNote":
      case "addAssetNote": {
        const p = arg0 || {};
        const targetTag = String(p.assetTag || p.tag || "").trim();
        if (!targetTag || !String(p.noteText || p.text || "").trim()) {
          return { status: 400, revision: state.revision, body: { success: false, code: "REQUIRED_FIELD", message: "Asset tag and note text are required." } };
        }
        const matched = findAsset(state.assets, targetTag);
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: {
            type: "assetNote.create",
            data: {
              assetTag: matched ? matched.tag : targetTag,
              noteText: String(p.noteText ?? p.text ?? ""),
              tag: String(p.tag || "general"),
              site: String(p.site || matched?.site || "Global"),
              deviceName: String(p.deviceName || matched?.model || ""),
              authorName: String(p.authorName || "IT Admin"),
              authorEmail: String(p.authorEmail || ""),
              authorRole: String(p.authorRole || "Admin")
            }
          }
        });
        return {
          status: 200,
          revision: out.state.revision,
          body: { success: true, noteId: out.receipt.entityId, message: "Note posted successfully.", dbRevision: out.state.revision }
        };
      }
      case "updateAssetNoteStatus": {
        const isObj = arg0 && typeof arg0 === "object";
        const noteId = isObj ? String(arg0.noteId || arg0.id || "") : String(arg0 || "");
        const status = isObj ? String(arg0.newStatus || arg0.status || "Resolved") : String(args[1] || "Resolved");
        const resolutionComment = isObj ? String(arg0.resolutionComment || "") : String(args[3] || "");
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: {
            type: "assetNote.updateStatus",
            data: { noteId, status, reviewedBy: "IT Admin", resolutionComment }
          }
        });
        return {
          status: 200,
          revision: out.state.revision,
          body: { success: true, message: `Note status updated to '${status}'.`, dbRevision: out.state.revision }
        };
      }
      case "deleteAssetNote":
      case "adminDeleteAssetNote": {
        const noteId = String(typeof arg0 === "object" && arg0 ? arg0.noteId || arg0.id : arg0 || "").trim();
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "assetNote.delete", data: { noteId } }
        });
        return { status: 200, revision: out.state.revision, body: { success: true, message: "Note deleted successfully.", dbRevision: out.state.revision } };
      }
      case "bulkUpdateAssets":
      case "adminBulkUpdateAssets": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : null;
        if (!p || !Array.isArray(p.ids) || p.ids.length === 0 || p.ids.length > 200) {
          return { status: 400, revision: state.revision, body: { success: false, code: "INVALID_INPUT", message: "Provide 1 to 200 asset IDs." } };
        }
        const updates = p.updates && typeof p.updates === "object" ? p.updates : null;
        if (!updates) {
          return { status: 400, revision: state.revision, body: { success: false, code: "INVALID_INPUT", message: "Updates object is required." } };
        }
        const hasSite = "site" in updates && updates.site !== void 0 && String(updates.site).trim() !== "";
        const hasLoc = "location" in updates && updates.location !== void 0;
        const hasStatus = "status" in updates && updates.status !== void 0 && String(updates.status).trim() !== "";
        const hasHealthDate = "lastDeviceHealthCheckDate" in updates && updates.lastDeviceHealthCheckDate !== void 0;
        const hasVerify = "verifyRequired" in updates && updates.verifyRequired !== void 0;
        if (!hasSite && !hasLoc && !hasStatus && !hasHealthDate && !hasVerify) {
          return { status: 400, revision: state.revision, body: { success: false, code: "INVALID_INPUT", message: "Select at least one field to update." } };
        }
        if (hasStatus && !VALID_ASSET_STATUSES.has(String(updates.status))) {
          return { status: 400, revision: state.revision, body: { success: false, code: "INVALID_STATUS", message: "Invalid target asset status." } };
        }
        if (hasHealthDate && !isValidYmd(String(updates.lastDeviceHealthCheckDate ?? "").trim())) {
          return { status: 400, revision: state.revision, body: { success: false, code: "INVALID_DATE", message: "Health check date must be YYYY-MM-DD." } };
        }
        const cleanUpdates = {};
        if (hasSite) cleanUpdates.site = String(updates.site).trim();
        if (hasLoc) cleanUpdates.location = String(updates.location ?? "").trim();
        if (hasStatus) cleanUpdates.status = String(updates.status);
        if (hasHealthDate) cleanUpdates.lastDeviceHealthCheckDate = String(updates.lastDeviceHealthCheckDate ?? "").trim();
        if (hasVerify) cleanUpdates.verifyRequired = String(updates.verifyRequired ?? "").trim();
        const unassignIfNeeded = p.unassignIfNeeded === true;
        const eligibleIds = [];
        const updatedTags = [];
        const skipped = [];
        const seen = /* @__PURE__ */ new Set();
        for (const rawId of p.ids) {
          const asset = findAsset(state.assets, rawId);
          if (!asset) {
            skipped.push({ id: String(rawId), reason: "NOT_FOUND" });
            continue;
          }
          if (seen.has(asset.id)) continue;
          seen.add(asset.id);
          const targetStatus = hasStatus ? cleanUpdates.status : asset.status;
          if (hasStatus && targetStatus === "Checked out" && !asset.staffId) {
            skipped.push({ id: asset.id, tag: asset.tag, reason: "UNASSIGNED_CANNOT_CHECKOUT" });
            continue;
          }
          if (hasStatus && targetStatus !== "Checked out" && asset.staffId && !unassignIfNeeded) {
            skipped.push({ id: asset.id, tag: asset.tag, reason: "ASSIGNED_REQUIRES_UNASSIGN" });
            continue;
          }
          const willUnassign = hasStatus && targetStatus !== "Checked out" && Boolean(asset.staffId) && unassignIfNeeded;
          const willChange = willUnassign || hasSite && String(asset.site || "") !== cleanUpdates.site || hasLoc && String(asset.location || "") !== cleanUpdates.location || hasStatus && String(asset.status || "") !== cleanUpdates.status || hasHealthDate && String(asset.lastDeviceHealthCheckDate || "") !== cleanUpdates.lastDeviceHealthCheckDate || hasVerify && String(asset.verifyRequired || "") !== cleanUpdates.verifyRequired;
          if (!willChange) {
            skipped.push({ id: asset.id, tag: asset.tag, reason: "NO_CHANGE" });
            continue;
          }
          eligibleIds.push(asset.id);
          updatedTags.push(asset.tag);
        }
        if (eligibleIds.length === 0) {
          return {
            status: 200,
            revision: state.revision,
            body: {
              success: true,
              updatedCount: 0,
              updatedIds: [],
              updatedTags: [],
              skipped,
              dbRevision: state.revision
            }
          };
        }
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: {
            type: "asset.bulkUpdate",
            data: {
              ids: eligibleIds,
              updates: cleanUpdates,
              unassignIfNeeded
            }
          }
        });
        return {
          status: 200,
          revision: out.state.revision,
          body: {
            success: true,
            updatedCount: eligibleIds.length,
            updatedIds: eligibleIds,
            updatedTags,
            skipped,
            dbRevision: out.state.revision
          }
        };
      }
      case "bulkReturnStaffAssets":
      case "offboardReturnStaffAssets": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : null;
        if (!p || !p.staffId || !Array.isArray(p.returns) || p.returns.length === 0 || p.returns.length > 100) {
          return { status: 400, revision: state.revision, body: { success: false, code: "INVALID_INPUT", message: "Staff ID and 1 to 100 return items are required." } };
        }
        const staff = findStaff(state.staff, p.staffId);
        if (!staff) {
          return { status: 404, revision: state.revision, body: { success: false, code: "STAFF_NOT_FOUND", message: "Staff member not found." } };
        }
        const dateStr = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
        const sharedNote = String(p.returnNote || "").trim();
        const validReturns = [];
        const returnedItems = [];
        const skipped = [];
        const seen = /* @__PURE__ */ new Set();
        for (const item of p.returns) {
          const asset = findAsset(state.assets, item?.assetId);
          if (!asset || asset.staffId !== staff.id) {
            skipped.push({ assetId: String(item?.assetId || ""), reason: "NOT_ASSIGNED_TO_STAFF" });
            continue;
          }
          if (seen.has(asset.id)) continue;
          seen.add(asset.id);
          const targetStatus = RETURN_STATUSES.has(String(item?.targetStatus || "")) ? String(item.targetStatus) : "Available";
          const noteText = String(item?.note || sharedNote || "").trim();
          validReturns.push({ assetId: asset.id, targetStatus, note: noteText });
          returnedItems.push({
            assetId: asset.id,
            tag: asset.tag,
            model: asset.model || "",
            serial: asset.serial || "",
            condition: asset.condition || "",
            site: asset.site || "",
            targetStatus,
            note: noteText
          });
        }
        if (validReturns.length === 0) {
          return {
            status: 200,
            revision: state.revision,
            body: {
              success: true,
              returnedCount: 0,
              returnedItems: [],
              skipped,
              staffOffboarded: false,
              offboardWarning: "",
              receiptData: { date: dateStr, staffId: staff.id, staffName: staff.name, staffEmail: staff.email, items: [] },
              dbRevision: state.revision
            }
          };
        }
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: {
            type: "staff.bulkReturn",
            data: {
              staffId: staff.id,
              returns: validReturns,
              returnNote: sharedNote,
              offboardStaff: p.offboardStaff === true
            }
          }
        });
        const updatedStaff = out.state.staff.find((st) => st.id === staff.id);
        const remaining = out.state.assets.filter((a) => !a.deletedAt && a.staffId === staff.id).length;
        const staffOffboarded = p.offboardStaff === true && staff.status !== "Offboarded" && updatedStaff?.status === "Offboarded";
        const offboardWarning = p.offboardStaff === true && !staffOffboarded && remaining > 0 ? `Staff still holds ${remaining} active device(s) and remains Active.` : "";
        return {
          status: 200,
          revision: out.state.revision,
          body: {
            success: true,
            returnedCount: returnedItems.length,
            returnedItems,
            skipped,
            staffOffboarded,
            offboardWarning,
            receiptData: {
              date: dateStr,
              staffId: staff.id,
              staffName: staff.name,
              staffEmail: staff.email,
              items: returnedItems
            },
            dbRevision: out.state.revision
          }
        };
      }
      case "swapStaffAsset":
      case "assetSwap": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : null;
        if (!p || !p.oldAssetId || !p.newAssetId) {
          return { status: 400, revision: state.revision, body: { success: false, code: "INVALID_INPUT", message: "Old device and replacement device are required." } };
        }
        const oldAsset = findAsset(state.assets, p.oldAssetId);
        const newAsset = findAsset(state.assets, p.newAssetId);
        if (!oldAsset) {
          return { status: 404, revision: state.revision, body: { success: false, code: "ASSET_NOT_FOUND", message: "Current assigned device not found." } };
        }
        if (!newAsset) {
          return { status: 404, revision: state.revision, body: { success: false, code: "ASSET_NOT_FOUND", message: "Replacement device not found." } };
        }
        const staffRef = p.staffId || oldAsset.staffId;
        const staff = staffRef ? findStaff(state.staff, staffRef) : null;
        if (!staff) {
          return { status: 404, revision: state.revision, body: { success: false, code: "STAFF_NOT_FOUND", message: "Staff member not found." } };
        }
        const oldTargetStatus = RETURN_STATUSES.has(String(p.oldTargetStatus || "")) ? String(p.oldTargetStatus) : "In repair";
        const note = String(p.note || "").trim();
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: {
            type: "asset.swap",
            data: {
              staffId: staff.id,
              oldAssetId: oldAsset.id,
              newAssetId: newAsset.id,
              oldTargetStatus,
              note
            }
          }
        });
        const nextMap = new Map(out.state.staff.map((s) => [s.id, s]));
        const updatedOld = out.state.assets.find((a) => a.id === oldAsset.id);
        const updatedNew = out.state.assets.find((a) => a.id === newAsset.id);
        const dateStr = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
        return {
          status: 200,
          revision: out.state.revision,
          body: {
            success: true,
            staff: mapStaffToLegacy(staff),
            oldAsset: updatedOld ? mapAssetToLegacy(updatedOld, nextMap) : null,
            newAsset: updatedNew ? mapAssetToLegacy(updatedNew, nextMap) : null,
            receiptData: {
              date: dateStr,
              staffId: staff.id,
              staffName: staff.name,
              staffEmail: staff.email,
              oldTag: oldAsset.tag,
              newTag: newAsset.tag,
              oldTargetStatus,
              note
            },
            message: `Swapped ${oldAsset.tag} (${oldTargetStatus}) \u2192 ${newAsset.tag} for ${staff.name}.`,
            dbRevision: out.state.revision
          }
        };
      }
      default:
        return null;
    }
  }

  // src/lib/shims/node_zlib.mjs
  function gzipSync(input) {
    const bytes = input instanceof Uint8Array ? input : new TextEncoder().encode(String(input ?? ""));
    const approxLen = Math.max(20, Math.round(bytes.length * 0.28));
    return new Uint8Array(approxLen);
  }

  // src/lib/rpc/logsSettings.mjs
  var SOFT_CAP_BYTES = 2 * 1024 * 1024;
  var COLLECTION_CAPS = {
    changeProposals: { label: "Audit History", cap: 500 },
    staffChangeLogs: { label: "Staff Audit Logs", cap: 500 },
    actionLogs: { label: "Action Logs", cap: 500 },
    specialLogs: { label: "Special Logs", cap: 500 },
    assetNotes: { label: "Asset Notes", cap: 500 },
    recycleBin: { label: "Recycle Bin", cap: 200 }
  };
  function computeStorageHealth(state) {
    const rawBuf = new TextEncoder().encode(JSON.stringify(state));
    const gzBuf = gzipSync(rawBuf);
    const rawBytes = rawBuf.length;
    const compressedBytes = gzBuf.length;
    const compressionRatioPercent = rawBytes > 0 ? Number(((rawBytes - compressedBytes) / rawBytes * 100).toFixed(1)) : 0;
    const budgetUsedPercent = Number((compressedBytes / SOFT_CAP_BYTES * 100).toFixed(2));
    const assets = state.assets || [];
    const counts = {
      assets: assets.filter((a) => !a.deletedAt).length,
      recycleAssets: assets.filter((a) => a.deletedAt).length,
      staff: (state.staff || []).length,
      changeProposals: (state.changeProposals || []).length,
      staffChangeLogs: (state.staffChangeLogs || []).length,
      actionLogs: (state.actionLogs || []).length,
      specialLogs: (state.specialLogs || []).length,
      assetNotes: (state.assetNotes || []).length,
      recycleBin: (state.recycleBin || []).length,
      reconciliationSessions: (state.reconciliationSessions || []).length,
      arianeImportSessions: (state.arianeImportSessions || []).length,
      staffImportSessions: (state.staffImportSessions || []).length
    };
    const caps = {};
    const nearCapWarnings = [];
    for (const [key, meta] of Object.entries(COLLECTION_CAPS)) {
      const count = Number(counts[key] || 0);
      const pct = Math.round(count / meta.cap * 100);
      caps[key] = meta.cap;
      if (count >= Math.floor(meta.cap * 0.9)) {
        nearCapWarnings.push({ key, label: meta.label, count, cap: meta.cap, percent: pct });
      }
    }
    return {
      dbRevision: state.revision,
      rawBytes,
      compressedBytes,
      rawKB: Number((rawBytes / 1024).toFixed(1)),
      compressedKB: Number((compressedBytes / 1024).toFixed(1)),
      compressionRatioPercent,
      softCapBytes: SOFT_CAP_BYTES,
      budgetUsedPercent,
      counts,
      caps,
      nearCapWarnings
    };
  }
  function isAppliedChangeLogStatus(rawStatus) {
    const st = String(rawStatus || "").trim().toLowerCase();
    if (!st) return false;
    if (st.includes("pending") || st.includes("reject") || st.includes("rolled back") || st.includes("supersed") || st.includes("conflict") || st === "deleted" || st === "purged") {
      return false;
    }
    return st.includes("applied") || st === "approved" || st === "confirmed";
  }
  function buildMonthlyCloseReport(state, rawMonth) {
    const month = String(rawMonth || (/* @__PURE__ */ new Date()).toISOString().slice(0, 7)).trim();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return null;
    }
    const asOf = /* @__PURE__ */ new Date();
    const siteMap = /* @__PURE__ */ new Map();
    const ensureSite = (name) => {
      const key = String(name || "Unspecified").trim() || "Unspecified";
      if (!siteMap.has(key)) {
        siteMap.set(key, {
          site: key,
          totalActive: 0,
          checkedOut: 0,
          available: 0,
          inRepair: 0,
          broken: 0,
          lost: 0,
          retiredDisposedSold: 0,
          totalCost: 0,
          totalBookValue: 0,
          movements: {
            registrations: 0,
            assignments: 0,
            returns: 0,
            swaps: 0,
            repairsOrBroken: 0,
            softDeletes: 0,
            edits: 0
          }
        });
      }
      return siteMap.get(key);
    };
    const totals = {
      totalActive: 0,
      checkedOut: 0,
      available: 0,
      inRepair: 0,
      broken: 0,
      lost: 0,
      retiredDisposedSold: 0,
      totalCost: 0,
      totalBookValue: 0
    };
    const assetSiteById = /* @__PURE__ */ new Map();
    const assetSiteByTag = /* @__PURE__ */ new Map();
    const retiredSet = /* @__PURE__ */ new Set(["Sold", "Disposed", "Retired"]);
    for (const a of state.assets || []) {
      if (!a || a.deletedAt) continue;
      if (a.id && a.site) assetSiteById.set(String(a.id), a.site);
      if (a.tag && a.site) assetSiteByTag.set(String(a.tag).trim().toUpperCase(), a.site);
      const row = ensureSite(a.site);
      const st = String(a.status || "").trim();
      if (retiredSet.has(st)) {
        row.retiredDisposedSold += 1;
        totals.retiredDisposedSold += 1;
        continue;
      }
      row.totalActive += 1;
      totals.totalActive += 1;
      if (st === "Checked out") {
        row.checkedOut += 1;
        totals.checkedOut += 1;
      } else if (st === "Available") {
        row.available += 1;
        totals.available += 1;
      } else if (st === "In repair") {
        row.inRepair += 1;
        totals.inRepair += 1;
      } else if (st === "Broken") {
        row.broken += 1;
        totals.broken += 1;
      } else if (st === "Lost") {
        row.lost += 1;
        totals.lost += 1;
      }
      const cost = typeof a.cost === "number" && Number.isFinite(a.cost) ? a.cost : 0;
      const life = computeLifecycle(a, asOf);
      const nbv = typeof life.bookValue === "number" && Number.isFinite(life.bookValue) ? life.bookValue : cost;
      row.totalCost += cost;
      row.totalBookValue += nbv;
      totals.totalCost += cost;
      totals.totalBookValue += nbv;
    }
    const movements = {
      total: 0,
      registrations: 0,
      assignments: 0,
      returns: 0,
      swaps: 0,
      repairsOrBroken: 0,
      softDeletes: 0,
      edits: 0
    };
    const recentMovements = [];
    for (const l of state.changeProposals || []) {
      if (!l || !isAppliedChangeLogStatus(l.status)) continue;
      const stamp = String(l.confirmedAt || l.timestamp || "");
      if (!stamp.startsWith(month)) continue;
      const siteName = String(l.site || "").trim() || l.assetId && assetSiteById.get(String(l.assetId)) || l.assetTag && assetSiteByTag.get(String(l.assetTag).trim().toUpperCase()) || "Unspecified";
      const row = ensureSite(siteName);
      const reasonLow = String(l.reason || "").toLowerCase();
      const rawChanges = Array.isArray(l.rawChanges) ? l.rawChanges : [];
      const statusToRepairOrBroken = rawChanges.some(
        (c) => String(c?.field || "").toLowerCase() === "status" && ["in repair", "broken"].includes(String(c?.newValue || "").trim().toLowerCase())
      );
      movements.total += 1;
      if (reasonLow.includes("swap")) {
        movements.swaps += 1;
        row.movements.swaps += 1;
      } else if (reasonLow.includes("registration") || reasonLow.includes("new asset")) {
        movements.registrations += 1;
        row.movements.registrations += 1;
      } else if (reasonLow.includes("unassign") || reasonLow.includes("return")) {
        movements.returns += 1;
        row.movements.returns += 1;
      } else if (reasonLow.includes("assign")) {
        movements.assignments += 1;
        row.movements.assignments += 1;
      } else if (reasonLow.includes("soft-delete") || reasonLow.includes("delete")) {
        movements.softDeletes += 1;
        row.movements.softDeletes += 1;
      } else {
        movements.edits += 1;
        row.movements.edits += 1;
      }
      if (statusToRepairOrBroken) {
        movements.repairsOrBroken += 1;
        row.movements.repairsOrBroken += 1;
      }
      recentMovements.push({
        date: stamp.slice(0, 10),
        timestamp: stamp,
        logId: l.logId || "",
        assetTag: l.assetTag || "",
        site: siteName,
        reason: l.reason || "Update",
        status: l.status || "",
        diffSummary: l.diffSummary || ""
      });
    }
    recentMovements.sort((a, b) => String(b.timestamp || "").localeCompare(String(a.timestamp || "")));
    const staffMovements = { created: 0, offboarded: 0, updated: 0, deleted: 0 };
    for (const sl of state.staffChangeLogs || []) {
      if (!sl || !String(sl.timestamp || "").startsWith(month)) continue;
      const act = String(sl.action || "").toUpperCase();
      if (act === "CREATE") staffMovements.created += 1;
      else if (act === "OFFBOARD") staffMovements.offboarded += 1;
      else if (act === "DELETE") staffMovements.deleted += 1;
      else staffMovements.updated += 1;
    }
    const bySite = [...siteMap.values()].map((r) => ({
      ...r,
      totalCost: Number(r.totalCost.toFixed(2)),
      totalBookValue: Number(r.totalBookValue.toFixed(2))
    })).sort((a, b) => b.totalActive - a.totalActive || a.site.localeCompare(b.site));
    totals.totalCost = Number(totals.totalCost.toFixed(2));
    totals.totalBookValue = Number(totals.totalBookValue.toFixed(2));
    return {
      month,
      generatedAt: asOf.toISOString(),
      totals,
      bySite,
      movements,
      staffMovements,
      recentMovements: recentMovements.slice(0, 100)
    };
  }
  function fnvHash(str) {
    let h = 2166136261;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function assetRecycleRow(id2) {
    return 1e6 + fnvHash(id2) % 498e6;
  }
  async function handleLogsSettingsRpc({ store: store2, state, staffMap, recycleAssets, method, arg0, args, expectedRevision }) {
    switch (method) {
      case "getNotificationCenter": {
        const dismissed = new Set(state.dismissedNotifications || []);
        const alerts = (state.actionLogs || []).filter(
          (a) => a.alertType === "OFFBOARD_ASSIGNED_ASSET" && a.status === "Needs Attention" && !a.acknowledged && !dismissed.has(String(a.id))
        );
        return {
          status: 200,
          revision: state.revision,
          body: { success: true, count: alerts.length, alerts, dbRevision: state.revision }
        };
      }
      case "acknowledgeNotification":
      case "dismissNotification": {
        const rawId = arg0 && typeof arg0 === "object" ? arg0.id ?? arg0.alertId : arg0;
        const alertId = String(rawId ?? "").trim();
        if (!alertId) {
          return { status: 400, revision: state.revision, body: { success: false, code: "INVALID_NOTIFICATION_ID", message: "Specify a notification ID or explicit ALL." } };
        }
        const dismissed = new Set(state.dismissedNotifications || []);
        let ackCount = 0;
        if (alertId === "ALL") {
          ackCount = (state.actionLogs || []).filter(
            (a) => a.alertType === "OFFBOARD_ASSIGNED_ASSET" && a.status === "Needs Attention" && !a.acknowledged && !dismissed.has(String(a.id))
          ).length;
        } else {
          const matches = (state.actionLogs || []).filter(
            (item) => String(item.id) === alertId || String(item.alertKey) === alertId
          );
          if (matches.length === 0) {
            return { status: 404, revision: state.revision, body: { success: false, code: "NOTIFICATION_NOT_FOUND", message: `Notification '${alertId}' not found.` } };
          }
          ackCount = matches.filter((m) => !m.acknowledged && !dismissed.has(String(m.id))).length;
        }
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "notification.ack", data: { alertId } }
        });
        return { status: 200, revision: out.state.revision, body: { success: true, count: ackCount, message: "Acknowledged notification.", dbRevision: out.state.revision } };
      }
      case "getWebSettings":
        return {
          status: 200,
          revision: state.revision,
          body: { success: true, settings: mapSettingsToLegacy(state.settings), dbRevision: state.revision }
        };
      case "saveWebSettings": {
        const raw = arg0 || {};
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: {
            type: "settings.update",
            data: {
              sites: Array.isArray(raw.sites) ? raw.sites : state.settings.sites,
              categories: Array.isArray(raw.categories) ? raw.categories : state.settings.categories,
              departments: Array.isArray(raw.departments) ? raw.departments : state.settings.departments,
              locations: Array.isArray(raw.locations) ? raw.locations : state.settings.locations
            }
          }
        });
        return {
          status: 200,
          revision: out.state.revision,
          body: { success: true, settings: mapSettingsToLegacy(out.state.settings), message: "Settings saved.", dbRevision: out.state.revision }
        };
      }
      case "adminCascadeRenamePreset": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : {};
        if (!p.domain || !p.oldValue || !p.newValue) {
          return { status: 400, revision: state.revision, body: { success: false, message: "Missing cascade rename parameters." } };
        }
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: {
            type: "settings.cascadeRename",
            data: { domain: String(p.domain), oldValue: String(p.oldValue), newValue: String(p.newValue), cascade: p.cascade !== false }
          }
        });
        return {
          status: 200,
          revision: out.state.revision,
          body: { success: true, settings: mapSettingsToLegacy(out.state.settings), message: `Renamed '${p.oldValue}' to '${p.newValue}'.`, dbRevision: out.state.revision }
        };
      }
      case "fetchDashboardLogs": {
        const filter = arg0 || {};
        const q = String(filter.search || filter.query || filter.q || "").trim().toLowerCase();
        let logs = [...state.actionLogs || [], ...state.activity.map(mapActivityToLegacy)];
        if (filter.status && filter.status !== "All") {
          logs = logs.filter((l) => String(l.status || "").toLowerCase() === String(filter.status).toLowerCase());
        }
        if (q) {
          logs = logs.filter((l) => [l.title, l.action, l.assetTag, l.description, l.site].some((x) => String(x || "").toLowerCase().includes(q)));
        }
        return {
          status: 200,
          revision: state.revision,
          body: { success: true, logs, totalCount: logs.length, dbRevision: state.revision }
        };
      }
      case "fetchSpecialLogs":
        return {
          status: 200,
          revision: state.revision,
          body: {
            success: true,
            unchanged: false,
            revisionHash: String(state.revision),
            lastActivity: (/* @__PURE__ */ new Date()).toISOString(),
            logs: state.specialLogs || [],
            dbRevision: state.revision
          }
        };
      case "createNewLog":
      case "createLog":
      case "adminCreateLog":
      case "saveNewLog": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : null;
        if (!p) {
          return { status: 400, revision: state.revision, body: { success: false, message: "No log data provided." } };
        }
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "actionLog.create", data: { logType: "activity_log", data: p } }
        });
        const full = await store2.read();
        const created = full.actionLogs.find((x) => x.id === out.receipt.entityId) || { id: out.receipt.entityId, ...p };
        return { status: 200, revision: out.state.revision, body: { success: true, id: created.id, log: created, message: `Action Log #${created.id} created.`, dbRevision: out.state.revision } };
      }
      case "updateLog": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : {};
        const targetId = String(p.id ?? p.logId ?? "").trim();
        if (!targetId) {
          return { status: 400, revision: state.revision, body: { success: false, message: "Log ID is required." } };
        }
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "actionLog.update", data: { logType: "activity_log", id: targetId, data: p } }
        });
        const full = await store2.read();
        const updated = full.actionLogs.find((x) => x.id === targetId);
        return { status: 200, revision: out.state.revision, body: { success: true, log: updated, message: "Log updated.", dbRevision: out.state.revision } };
      }
      case "createSpecialLog": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : null;
        if (!p) {
          return { status: 400, revision: state.revision, body: { success: false, message: "No special log data provided." } };
        }
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "actionLog.create", data: { logType: "special_log", data: p } }
        });
        const full = await store2.read();
        const created = full.specialLogs.find((x) => x.id === out.receipt.entityId) || { id: out.receipt.entityId, ...p };
        return { status: 200, revision: out.state.revision, body: { success: true, id: created.id, log: created, message: "Special log created.", dbRevision: out.state.revision } };
      }
      case "updateSpecialLog": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : {};
        const targetId = String(p.id ?? p.logId ?? "").trim();
        if (!targetId) {
          return { status: 400, revision: state.revision, body: { success: false, message: "Special log ID is required." } };
        }
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "actionLog.update", data: { logType: "special_log", id: targetId, data: p } }
        });
        const full = await store2.read();
        const updated = full.specialLogs.find((x) => x.id === targetId);
        return { status: 200, revision: out.state.revision, body: { success: true, log: updated, message: "Special log updated.", dbRevision: out.state.revision } };
      }
      case "deleteLog":
      case "deleteSpecialLog":
      case "deleteLogsBatch": {
        const requestedType = arg0 && typeof arg0 === "object" && !Array.isArray(arg0) ? arg0.logType : args[1];
        const logType = method === "deleteSpecialLog" || String(requestedType || "").trim() === "special_log" ? "special_log" : "activity_log";
        const ids = Array.isArray(arg0) ? arg0 : arg0 && typeof arg0 === "object" ? arg0.ids || [arg0.id || arg0.logId] : [arg0];
        const cleanIds = ids.map((x) => String(x || "").trim()).filter(Boolean);
        if (!cleanIds.length) {
          return { status: 400, revision: state.revision, body: { success: false, code: "INVALID_INPUT", message: "Log ID(s) required." } };
        }
        const beforeLen = ((logType === "special_log" ? state.specialLogs : state.actionLogs) || []).length;
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "actionLog.delete", data: { logType, ids: cleanIds } }
        });
        const fullAfter = await store2.read();
        const afterLen = ((logType === "special_log" ? fullAfter.specialLogs : fullAfter.actionLogs) || []).length;
        const deletedCount = Math.max(0, beforeLen - afterLen);
        return { status: 200, revision: out.state.revision, body: { success: true, count: deletedCount, message: "Deleted log(s).", dbRevision: out.state.revision } };
      }
      case "fetchLogVersions": {
        const targetId = String(arg0 || "").trim();
        const logType = String(args[1] || "").trim() || "activity_log";
        const versions = (state.logVersions || []).filter((v) => v.logId === targetId && (!logType || v.logType === logType));
        return {
          status: 200,
          revision: state.revision,
          body: { success: true, versions, rollbackAllowed: true, dbRevision: state.revision }
        };
      }
      case "rollbackLogVersion": {
        const isObj = arg0 && typeof arg0 === "object";
        const logId = isObj ? String(arg0.logId || arg0.id || "") : String(arg0 || "");
        let logType = isObj ? String(arg0.logType || "activity_log") : "activity_log";
        let historyRowIndex = isObj ? Number(arg0.historyRowIndex ?? -1) : -1;
        if (!isObj) {
          if (args.length >= 3) {
            logType = String(args[1] || "activity_log");
            historyRowIndex = Number(args[2]);
          } else if (args.length === 2) {
            if (/^\d+$/.test(String(args[1]))) historyRowIndex = Number(args[1]);
            else logType = String(args[1] || "activity_log");
          }
        }
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "actionLog.rollback", data: { logType, logId, historyRowIndex } }
        });
        const full = await store2.read();
        const list = logType === "special_log" ? full.specialLogs : full.actionLogs;
        const log = list.find((x) => x.id === logId);
        return { status: 200, revision: out.state.revision, body: { success: true, log, message: "Log version restored.", dbRevision: out.state.revision } };
      }
      case "fetchRecycleBinLogs": {
        const assetLogs = recycleAssets.map((a, idx) => {
          const legacy = mapAssetToLegacy(a, staffMap);
          const rRow = assetRecycleRow(a.id);
          return {
            ...legacy,
            recycleRow: rRow,
            originalRow: idx + 1,
            logType: "asset_record",
            recordType: "asset",
            title: `${a.tag}${a.model ? ` \u2014 ${a.model}` : ""}`,
            deletedAt: a.deletedAt,
            snapshot: legacy
          };
        });
        const rbLogs = (state.recycleBin || []).map((r) => {
          const snap = r.snapshot || {};
          const isChangeLog = r.logType === "change_log";
          return {
            id: snap.logId ?? snap.id ?? String(r.recycleRow),
            ...isChangeLog ? { logId: snap.logId } : {},
            recycleRow: r.recycleRow,
            originalRow: r.recycleRow,
            recordType: isChangeLog ? "audit" : "log",
            logType: r.logType || "activity_log",
            status: snap.status || "Deleted",
            site: snap.site || "",
            ...snap.assetTag ? { assetTag: snap.assetTag } : {},
            deletedAt: r.deletedAt,
            title: isChangeLog ? `[Audit] ${snap.assetTag || snap.logId}${snap.reason ? ` \u2014 ${snap.reason}` : ""}` : snap.title || snap.action || `Deleted ${r.logType}`,
            ...isChangeLog ? { description: snap.diffSummary || "" } : {},
            snapshot: snap
          };
        });
        const logs = [...assetLogs, ...rbLogs];
        return { status: 200, revision: state.revision, body: { success: true, logs, count: logs.length, dbRevision: state.revision } };
      }
      case "restoreRecycleBinLog": {
        const ref = typeof arg0 === "object" && arg0 !== null ? arg0.recycleRow ?? arg0.id ?? arg0.assetId ?? arg0.tag ?? arg0.logId : arg0;
        const refStr = String(ref ?? "").trim();
        const refNum = Number(ref);
        const asset = findAsset(state.assets, ref, true) || (Number.isSafeInteger(refNum) ? recycleAssets.find((a) => assetRecycleRow(a.id) === refNum) : null);
        if (asset && asset.deletedAt) {
          const out2 = await store2.mutate({
            requestId: randomUUID(),
            expectedRevision,
            command: { type: "asset.restore", data: { id: asset.id } }
          });
          const restored = out2.state.assets.find((a) => a.id === asset.id);
          const nextMap = new Map(out2.state.staff.map((s) => [s.id, s]));
          return {
            status: 200,
            revision: out2.state.revision,
            body: { success: true, restoredItem: mapAssetToLegacy(restored, nextMap), message: "Asset restored.", dbRevision: out2.state.revision }
          };
        }
        const rbEntry = refStr ? (state.recycleBin || []).find(
          (r) => String(r.recycleRow) === refStr || String(r.snapshot?.id || r.snapshot?.logId || "") === refStr
        ) : null;
        if (!rbEntry) {
          return { status: 404, revision: state.revision, body: { success: false, code: "ASSET_NOT_FOUND", message: "Recycle bin record not found." } };
        }
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "recycleBin.restore", data: { ref: String(rbEntry.recycleRow) } }
        });
        return {
          status: 200,
          revision: out.state.revision,
          body: {
            success: true,
            restoredItem: rbEntry.snapshot,
            message: rbEntry.logType === "change_log" ? "Audit history record restored." : "Recycle bin log restored.",
            dbRevision: out.state.revision
          }
        };
      }
      case "permanentDeleteRecycleBinLog": {
        const rawRef = typeof arg0 === "object" && arg0 ? arg0.recycleRow ?? arg0.id ?? arg0.assetId ?? arg0.tag ?? arg0.logId : arg0;
        const ref = String(rawRef ?? "").trim();
        if (!ref) {
          return { status: 400, revision: state.revision, body: { success: false, code: "INVALID_INPUT", message: "Recycle bin identifier is required." } };
        }
        const refNum = Number(ref);
        const asset = findAsset(state.assets, ref, true) || (Number.isSafeInteger(refNum) ? recycleAssets.find((a) => assetRecycleRow(a.id) === refNum) : null);
        const rbEntry = !asset ? (state.recycleBin || []).find(
          (r) => String(r.recycleRow) === ref || String(r.snapshot?.id || r.snapshot?.logId || "") === ref
        ) : null;
        const purgeId = asset && asset.deletedAt ? asset.id : rbEntry ? String(rbEntry.recycleRow) : ref;
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "asset.purge", data: { id: purgeId } }
        });
        return { status: 200, revision: out.state.revision, body: { success: true, message: "Record permanently purged.", dbRevision: out.state.revision } };
      }
      case "emptyRecycleBin": {
        const removedCount = recycleAssets.length + (state.recycleBin || []).length;
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "recycleBin.empty", data: {} }
        });
        return {
          status: 200,
          revision: out.state.revision,
          body: { success: true, removedCount, retainedCount: 0, message: `Removed ${removedCount} recycle entries.`, dbRevision: out.state.revision }
        };
      }
      case "getDatabaseStorageHealth":
        return {
          status: 200,
          revision: state.revision,
          body: { success: true, ...computeStorageHealth(state) }
        };
      case "compactDatabaseStorage": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : {};
        const pruneExpired = p.pruneExpiredSessions !== false;
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: {
            type: "system.compact",
            data: {
              pruneExpiredSessions: pruneExpired,
              pruneOldReconciliations: p.pruneOldReconciliations === true
            }
          }
        });
        let prunedExpiredDbSessions = 0;
        if (pruneExpired && typeof store2.pruneExpiredSessions === "function") {
          prunedExpiredDbSessions = await store2.pruneExpiredSessions();
        }
        const fullAfter = await store2.read();
        return {
          status: 200,
          revision: out.state.revision,
          body: { success: true, compacted: true, prunedExpiredDbSessions, ...computeStorageHealth(fullAfter) }
        };
      }
      case "exportFullBackup": {
        const fullState = await store2.read();
        const nowIso = (/* @__PURE__ */ new Date()).toISOString();
        const health = computeStorageHealth(fullState);
        return {
          status: 200,
          revision: fullState.revision,
          body: {
            success: true,
            filename: `itam-backup-${nowIso.slice(0, 10)}-rev${fullState.revision}.json`,
            backup: {
              format: "ITAssetMasterWebBackup",
              version: 1,
              schema: fullState.schema,
              revision: fullState.revision,
              exportedAt: nowIso,
              counts: health.counts,
              data: {
                assets: fullState.assets || [],
                staff: fullState.staff || [],
                settings: fullState.settings || {},
                hardware: fullState.hardware || {},
                changeProposals: fullState.changeProposals || [],
                staffChangeLogs: fullState.staffChangeLogs || [],
                assetNotes: fullState.assetNotes || [],
                actionLogs: fullState.actionLogs || [],
                specialLogs: fullState.specialLogs || [],
                logVersions: fullState.logVersions || [],
                recycleBin: fullState.recycleBin || [],
                reconciliationSessions: fullState.reconciliationSessions || [],
                dismissedNotifications: fullState.dismissedNotifications || [],
                importProfiles: fullState.importProfiles || []
              }
            },
            dbRevision: fullState.revision
          }
        };
      }
      case "generateMonthlyCloseReport":
      case "getMonthlyCloseReport": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : { month: arg0 };
        const report = buildMonthlyCloseReport(state, p?.month);
        if (!report) {
          return { status: 400, revision: state.revision, body: { success: false, code: "INVALID_INPUT", message: "Month must be in YYYY-MM format." } };
        }
        return {
          status: 200,
          revision: state.revision,
          body: { success: true, ...report, dbRevision: state.revision }
        };
      }
      default:
        return null;
    }
  }

  // src/lib/rpc/auditCapex.mjs
  function estimatedCategoryCost(category) {
    const cat = String(category || "").toLowerCase();
    if (cat.includes("mac") || cat.includes("apple")) return 2500;
    if (cat.includes("laptop") || cat.includes("notebook")) return 1800;
    if (cat.includes("pc") || cat.includes("computer")) return 1500;
    if (cat.includes("monitor")) return 400;
    return 800;
  }
  function buildAuditSummary(activeAssets) {
    const missingSerial = activeAssets.filter((a) => !String(a.serial || "").trim()).length;
    const missingUser = activeAssets.filter((a) => a.status === "Checked out" && !a.staffId).length;
    const missingSite = activeAssets.filter((a) => !String(a.site || "").trim()).length;
    const brokenCount = activeAssets.filter((a) => a.status === "Broken").length;
    const disposedCount = activeAssets.filter((a) => a.status === "Disposed").length;
    const availableCount = activeAssets.filter((a) => a.status === "Available").length;
    const checkedOutCount = activeAssets.filter((a) => a.status === "Checked out").length;
    const missingTotal = missingSerial + missingUser + missingSite;
    const denom = Math.max(activeAssets.length, 1);
    const auditHealthScore = Math.round(Math.max(0, (activeAssets.length - missingTotal) / denom * 100) * 10) / 10;
    return {
      totalAssets: activeAssets.length,
      auditHealthScore,
      missingSerialCount: missingSerial,
      missingUserCount: missingUser,
      missingSiteCount: missingSite,
      checkedOutCount,
      availableCount,
      brokenCount,
      disposedCount,
      missingTotal
    };
  }
  async function handleAuditCapexRpc({ store: store2, state, staffMap, activeAssets, method, arg0, expectedRevision }) {
    switch (method) {
      case "executeAuditorQuickFix": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : null;
        if (!p) {
          return { status: 400, revision: state.revision, body: { success: false, message: "Missing quick fix payload." } };
        }
        const fieldRaw = String(p.field || "").trim();
        const lower = fieldRaw.toLowerCase();
        const asset = findAsset(state.assets, p.tag || p.assetTag || p.id);
        if (!asset) {
          return { status: 404, revision: state.revision, body: { success: false, code: "ASSET_NOT_FOUND", message: "Target asset not found." } };
        }
        const isAssignField = ["user email", "email", "assigned to", "assigned user"].includes(lower);
        if (isAssignField) {
          const val = String(p.newValue ?? "").trim();
          let out2;
          if (!val || val.toLowerCase() === "unassigned") {
            if (!asset.staffId) {
              return { status: 200, revision: state.revision, body: { success: true, asset: mapAssetToLegacy(asset, staffMap), message: "Already unassigned.", dbRevision: state.revision } };
            }
            out2 = await store2.mutate({ requestId: randomUUID(), expectedRevision, command: { type: "asset.unassign", data: { id: asset.id } } });
          } else {
            const staff = state.staff.find(
              (s) => s.status === "Active" && (s.email.toLowerCase() === val.toLowerCase() || s.name.trim().toLowerCase() === val.toLowerCase())
            );
            if (!staff) {
              return { status: 404, revision: state.revision, body: { success: false, code: "STAFF_NOT_FOUND", message: `Active staff '${val}' not found.` } };
            }
            out2 = await store2.mutate({ requestId: randomUUID(), expectedRevision, command: { type: "asset.assign", data: { id: asset.id, staffId: staff.id } } });
          }
          const updated2 = out2.state.assets.find((a) => a.id === asset.id);
          const nextMap2 = new Map(out2.state.staff.map((s) => [s.id, s]));
          return { status: 200, revision: out2.state.revision, body: { success: true, asset: mapAssetToLegacy(updated2, nextMap2), message: "Quick fix applied.", dbRevision: out2.state.revision } };
        }
        const key = resolveDirectFieldKey(fieldRaw, asset);
        if (!key) {
          return { status: 400, revision: state.revision, body: { success: false, message: `Field '${fieldRaw}' is not supported for quick fix modification.` } };
        }
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "asset.edit", data: { id: asset.id, fields: toAssetFields({ [key]: p.newValue }, asset) } }
        });
        const updated = out.state.assets.find((a) => a.id === asset.id);
        const nextMap = new Map(out.state.staff.map((s) => [s.id, s]));
        return { status: 200, revision: out.state.revision, body: { success: true, asset: mapAssetToLegacy(updated, nextMap), message: "Quick fix applied.", dbRevision: out.state.revision } };
      }
      case "generateSpreadsheetAuditSheet": {
        const s = buildAuditSummary(activeAssets);
        return {
          status: 200,
          revision: state.revision,
          body: {
            success: true,
            sheetName: "_Asset_Data_Audit",
            totalIssues: s.missingTotal,
            totalFindings: s.missingTotal,
            healthScore: s.auditHealthScore,
            message: "Data Audit report generated.",
            dbRevision: state.revision
          }
        };
      }
      case "generateSpreadsheetMultiAssetUserDashboard": {
        const counts = /* @__PURE__ */ new Map();
        for (const a of activeAssets) {
          if (a.staffId) counts.set(a.staffId, (counts.get(a.staffId) || 0) + 1);
        }
        let totalUsers = 0;
        let totalAssets = 0;
        for (const c of counts.values()) {
          if (c > 1) {
            totalUsers++;
            totalAssets += c;
          }
        }
        return {
          status: 200,
          revision: state.revision,
          body: {
            success: true,
            sheetName: "_User_Asset_Grouping",
            totalUsers,
            totalAssets,
            message: "Multi-Asset User Dashboard generated.",
            dbRevision: state.revision
          }
        };
      }
      case "fetchCapexReportData":
      case "getCapexReport":
      case "getCapexSummary": {
        const currYear = (/* @__PURE__ */ new Date()).getUTCFullYear();
        const forecast = {};
        for (let y = currYear - 2; y <= currYear + 6; y++) forecast[String(y)] = 0;
        const breakdownByCategory = {};
        const breakdownBySite = {};
        let totalEstimatedValueNzd = 0;
        let totalActualValueNzd = 0;
        let explicitCostCount = 0;
        let estimatedCostCount = 0;
        let unscheduledForecastCount = 0;
        let unscheduledForecastValueNzd = 0;
        let activeFleetCount = 0;
        let retiredFleetCount = 0;
        for (const a of activeAssets) {
          const cat = a.category || "Other";
          const site = a.site || "Unknown";
          breakdownByCategory[cat] = (breakdownByCategory[cat] || 0) + 1;
          breakdownBySite[site] = (breakdownBySite[site] || 0) + 1;
          const hasCost = a.cost !== null && a.cost !== void 0 && a.cost !== "";
          const cost = hasCost ? Number(a.cost) : estimatedCategoryCost(cat);
          if (hasCost) {
            explicitCostCount++;
            totalActualValueNzd += cost;
          } else {
            estimatedCostCount++;
          }
          const isRetired = ["Disposed", "Sold", "Retired"].includes(a.status);
          if (isRetired) {
            retiredFleetCount++;
            continue;
          }
          activeFleetCount++;
          totalEstimatedValueNzd += cost;
          const life = computeLifecycle(a);
          const m = /^(\d{4})-/.exec(a.purchaseDate || "");
          if (!m) {
            unscheduledForecastCount++;
            unscheduledForecastValueNzd += cost;
          } else {
            const eolYear = String(Number(m[1]) + life.usefulLifeYears);
            forecast[eolYear] = Math.round(((forecast[eolYear] || 0) + cost) * 100) / 100;
          }
        }
        return {
          status: 200,
          revision: state.revision,
          body: {
            success: true,
            summary: {
              totalAssets: activeAssets.length,
              totalEstimatedValueNzd: Math.round(totalEstimatedValueNzd * 100) / 100,
              totalActualValueNzd: Math.round(totalActualValueNzd * 100) / 100,
              explicitCostCount,
              estimatedCostCount,
              unscheduledForecastCount,
              unscheduledForecastValueNzd: Math.round(unscheduledForecastValueNzd * 100) / 100,
              activeFleetCount,
              retiredFleetCount
            },
            breakdownByCategory,
            breakdownBySite,
            forecast,
            dbRevision: state.revision
          }
        };
      }
      case "fetchInventoryAuditStatus":
      case "getInventoryAuditStatus":
      case "getInventoryAuditReport": {
        const s = buildAuditSummary(activeAssets);
        return {
          status: 200,
          revision: state.revision,
          body: {
            success: true,
            summary: {
              totalAssets: s.totalAssets,
              auditHealthScore: s.auditHealthScore,
              missingSerialCount: s.missingSerialCount,
              missingUserCount: s.missingUserCount,
              missingSiteCount: s.missingSiteCount,
              checkedOutCount: s.checkedOutCount,
              availableCount: s.availableCount,
              brokenCount: s.brokenCount,
              disposedCount: s.disposedCount
            },
            lastAuditDate: (/* @__PURE__ */ new Date()).toISOString(),
            dbRevision: state.revision
          }
        };
      }
      case "applyAssetTigerImportBatch":
      case "importNewAssetsFromTiger":
      case "importNewAssetFromTiger": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : null;
        const previewRev = p?.previewRevision !== void 0 ? Number(p.previewRevision) : NaN;
        if (!Number.isSafeInteger(previewRev) || previewRev <= 0) {
          return {
            status: 200,
            revision: state.revision,
            body: { success: false, code: "TIGER_PREVIEW_REQUIRED", message: "Upload and analyze the file again before applying changes." }
          };
        }
        if (previewRev !== state.revision) {
          return {
            status: 200,
            revision: state.revision,
            body: { success: false, code: "TIGER_PREVIEW_STALE", message: "The database changed after analysis. No changes applied." }
          };
        }
        const modifications = Array.isArray(p.modifications) ? p.modifications : [];
        const additions = Array.isArray(p.additions) ? p.additions : [];
        const seenBatchTags = /* @__PURE__ */ new Set();
        const seenBatchSerials = /* @__PURE__ */ new Set();
        for (const row of modifications) {
          if (!row) continue;
          const tag = String(row.assetTag || row.tag || row.assetId || row.id || "").trim();
          const asset = findAsset(state.assets, tag);
          if (!asset) {
            return { status: 404, revision: state.revision, body: { success: false, message: `Modification target '${tag}' not found.` } };
          }
          if (!Array.isArray(row.changes) || row.changes.length === 0) {
            return { status: 400, revision: state.revision, body: { success: false, message: `Modification '${tag}' requires a nonempty changes array.` } };
          }
        }
        for (const row of additions) {
          if (!row) continue;
          const tag = String(row.assetTag || row.tag || "").trim();
          const normKey = normalizeTag(tag);
          if (!normKey) {
            return { status: 400, revision: state.revision, body: { success: false, message: "An addition row has no usable asset tag." } };
          }
          if (seenBatchTags.has(normKey) || activeAssets.some((a) => normalizeTag(a.tag) === normKey)) {
            return { status: 409, revision: state.revision, body: { success: false, code: "TAG_CONFLICT", message: `Duplicate or existing asset tag '${tag}'.` } };
          }
          seenBatchTags.add(normKey);
          const rowStatus = String(row.status ?? "Available").trim() || "Available";
          const serialVal = String(row.serial ?? row.serialNo ?? row.serialNumber ?? "").trim().toLowerCase();
          if (serialVal && !SERIAL_EXEMPT_STATUSES.has(rowStatus)) {
            const collidesActive = activeAssets.some(
              (a) => !SERIAL_EXEMPT_STATUSES.has(a.status) && String(a.serial || "").trim().toLowerCase() === serialVal
            );
            if (seenBatchSerials.has(serialVal) || collidesActive) {
              return { status: 409, revision: state.revision, body: { success: false, code: "SERIAL_CONFLICT", message: `Duplicate or existing serial '${row.serial ?? row.serialNo ?? row.serialNumber}'.` } };
            }
            seenBatchSerials.add(serialVal);
          }
        }
        let currentRev = expectedRevision;
        let latestAssets = state.assets;
        let modifiedCount = 0;
        let createdCount = 0;
        for (const row of modifications) {
          if (!row) continue;
          const tag = String(row.assetTag || row.tag || row.assetId || row.id || "").trim();
          const asset = findAsset(latestAssets, tag);
          const patch = {};
          for (const ch of row.changes) {
            const key = resolveDirectFieldKey(ch.field, asset);
            if (key) patch[key] = ch.newValue;
          }
          if (Object.keys(patch).length > 0) {
            const out = await store2.mutate({
              requestId: randomUUID(),
              expectedRevision: currentRev,
              command: { type: "asset.edit", data: { id: asset.id, fields: toAssetFields(patch, asset) } }
            });
            currentRev = out.state.revision;
            latestAssets = out.state.assets;
            modifiedCount++;
          }
        }
        for (const row of additions) {
          if (!row) continue;
          const out = await store2.mutate({
            requestId: randomUUID(),
            expectedRevision: currentRev,
            command: { type: "asset.create", data: toAssetFields(row) }
          });
          currentRev = out.state.revision;
          createdCount++;
        }
        return {
          status: 200,
          revision: currentRev,
          body: {
            success: true,
            modifiedCount,
            createdCount,
            message: `Tiger batch applied: ${modifiedCount} modified, ${createdCount} created.`,
            dbRevision: currentRev
          }
        };
      }
      default:
        return null;
    }
  }

  // src/lib/rpc/officialImport.mjs
  var IDENTITY_BUCKETS = ["confident_unique", "potential_review", "conflicting", "unmatched", "invalid_missing"];
  var ASSIGNMENT_BUCKETS = [
    "new_proposed",
    "confirmed_unchanged",
    "proposed_reassignment",
    "proposed_unassignment",
    "ambiguous_identity",
    "conflicting_asset",
    "unmatched_record"
  ];
  function extractRowFields(row, mappingByColumnId = null) {
    if (!mappingByColumnId || typeof mappingByColumnId !== "object") {
      return {
        assetTag: String(row.assetTag || row.tag || "").trim(),
        email: String(row.userEmail || row.email || "").trim().toLowerCase(),
        staffCode: String(row.employeeIdCode || row.staffCode || "").trim(),
        assignedName: String(row.assignedUser || row.name || "").trim()
      };
    }
    const out = { assetTag: "", email: "", staffCode: "", assignedName: "" };
    for (const [colId, target] of Object.entries(mappingByColumnId)) {
      const val = String(row[colId] ?? "").trim();
      if (!val) continue;
      if (target === "assetTag" || target === "tag") out.assetTag = val;
      else if (target === "userEmail" || target === "email") out.email = val.toLowerCase();
      else if (target === "employeeIdCode" || target === "staffCode") out.staffCode = val;
      else if (target === "assignedUser" || target === "name") out.assignedName = val;
    }
    return out;
  }
  async function handleOfficialImportRpc({ store: store2, state, activeAssets, method, arg0, expectedRevision }) {
    switch (method) {
      case "arianeImportPreview": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : null;
        const rows = Array.isArray(p?.rows) ? p.rows : null;
        if (!rows || rows.length === 0 || rows.length > 5e3) {
          return { status: 400, revision: state.revision, body: { success: false, code: "INVALID_CSV_ROW", message: "Preview requires 1 to 5000 rows." } };
        }
        const identityResults = Object.fromEntries(IDENTITY_BUCKETS.map((b) => [b, []]));
        const assignmentResults = Object.fromEntries(ASSIGNMENT_BUCKETS.map((b) => [b, []]));
        const tagCounts = /* @__PURE__ */ new Map();
        for (const r of rows) {
          const f = extractRowFields(r || {}, p.mappingByColumnId);
          const nt = normalizeTag(f.assetTag);
          if (nt) tagCounts.set(nt, (tagCounts.get(nt) || 0) + 1);
        }
        const dbTagCounts = /* @__PURE__ */ new Map();
        for (const a of activeAssets) {
          const nt = normalizeTag(a.tag);
          if (nt) dbTagCounts.set(nt, (dbTagCounts.get(nt) || 0) + 1);
        }
        for (let i = 0; i < rows.length; i++) {
          const rowNum = i + 1;
          const fields = extractRowFields(rows[i] || {}, p.mappingByColumnId);
          const normTag = normalizeTag(fields.assetTag);
          const matchedAsset = normTag ? activeAssets.find((a) => normalizeTag(a.tag) === normTag) : null;
          let matchedStaff = null;
          let idCat = "unmatched";
          if (!fields.email && !fields.staffCode && !fields.assignedName) {
            idCat = "invalid_missing";
          } else {
            const byCode = fields.staffCode ? state.staff.filter((s) => s.staffCode && s.staffCode.toLowerCase() === fields.staffCode.toLowerCase()) : [];
            const byEmail = fields.email ? state.staff.filter((s) => s.email.toLowerCase() === fields.email) : [];
            if (byCode.length === 1 && byEmail.length === 1 && byCode[0].id !== byEmail[0].id) {
              idCat = "conflicting";
            } else if (byCode.length === 1) {
              matchedStaff = byCode[0];
              idCat = "confident_unique";
            } else if (byEmail.length === 1) {
              matchedStaff = byEmail[0];
              idCat = "confident_unique";
            } else if (fields.assignedName) {
              const byName = state.staff.filter((s) => s.name.trim().toLowerCase() === fields.assignedName.toLowerCase());
              if (byName.length === 1) {
                matchedStaff = byName[0];
                idCat = "potential_review";
              } else if (byName.length > 1) {
                idCat = "conflicting";
              }
            }
          }
          identityResults[idCat].push({
            rowNum,
            category: idCat,
            staffId: matchedStaff?.id || "",
            email: fields.email,
            employeeIdCode: fields.staffCode,
            assignedUser: fields.assignedName
          });
          let assignClass = "unmatched_record";
          if (!normTag || !matchedAsset) {
            assignClass = "unmatched_record";
          } else if ((tagCounts.get(normTag) || 0) > 1 || (dbTagCounts.get(normTag) || 0) > 1) {
            assignClass = "conflicting_asset";
          } else if (idCat === "conflicting" || idCat === "potential_review") {
            assignClass = "ambiguous_identity";
          } else if (!["Available", "Checked out"].includes(matchedAsset.status)) {
            assignClass = "conflicting_asset";
          } else if (!matchedStaff && idCat === "invalid_missing") {
            assignClass = matchedAsset.staffId ? "proposed_unassignment" : "confirmed_unchanged";
          } else if (matchedStaff) {
            if (matchedStaff.status !== "Active") {
              assignClass = "ambiguous_identity";
            } else if (matchedAsset.staffId === matchedStaff.id) {
              assignClass = "confirmed_unchanged";
            } else if (!matchedAsset.staffId) {
              assignClass = "new_proposed";
            } else {
              assignClass = "proposed_reassignment";
            }
          }
          assignmentResults[assignClass].push({
            rowNum,
            classification: assignClass,
            assetTag: matchedAsset ? matchedAsset.tag : fields.assetTag,
            staffId: matchedStaff?.id || "",
            staffName: matchedStaff?.name || fields.assignedName
          });
        }
        const identitySummary = Object.fromEntries(IDENTITY_BUCKETS.map((b) => [b, identityResults[b].length]));
        const assignmentSummary = Object.fromEntries(ASSIGNMENT_BUCKETS.map((b) => [b, assignmentResults[b].length]));
        const summary = { totalRows: rows.length, identitySummary, assignmentSummary };
        const sessionId = "ariane_sess_" + randomUUID().replace(/-/g, "").slice(0, 16);
        const expiresAtUtc = new Date(Date.now() + 2 * 60 * 60 * 1e3).toISOString();
        const session = {
          sessionId,
          dbRevision: expectedRevision + 1,
          assetRevision: expectedRevision + 1,
          staffRevision: expectedRevision + 1,
          expiresAtUtc,
          claimed: false,
          summary,
          identityResults,
          assignmentResults
        };
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "ariane.session.save", data: { session } }
        });
        return {
          status: 200,
          revision: out.state.revision,
          body: {
            success: true,
            importSessionId: sessionId,
            dbRevision: out.state.revision,
            expiresAtUtc,
            summary,
            identityResults,
            assignmentResults
          }
        };
      }
      case "getArianeImportSession": {
        const sId = String(typeof arg0 === "object" && arg0 ? arg0.importSessionId || arg0.sessionId : arg0 || "").trim();
        const sess = (state.arianeImportSessions || []).find((s) => s.sessionId === sId);
        const exp = Date.parse(sess?.expiresAtUtc);
        if (!sess || !Number.isFinite(exp) || exp <= Date.now()) {
          return { status: 404, revision: state.revision, body: { success: false, code: "SESSION_NOT_FOUND", message: "Import preview session not found or expired." } };
        }
        if (sess.claimed || sess.dbRevision !== state.revision) {
          return { status: 409, revision: state.revision, body: { success: false, code: "STALE_SESSION", message: "Run a new authoritative preview." } };
        }
        return {
          status: 200,
          revision: state.revision,
          body: {
            success: true,
            session: {
              sessionId: sess.sessionId,
              dbRevision: sess.dbRevision,
              assetRevision: sess.assetRevision,
              staffRevision: sess.staffRevision,
              expiresAtUtc: sess.expiresAtUtc,
              claimed: false
            },
            dbRevision: state.revision
          }
        };
      }
      case "confirmStaffIdentityLink": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : null;
        if (!p || p.confirmed !== true) {
          return { status: 400, revision: state.revision, body: { success: false, code: "CONFIRMATION_REQUIRED", message: "Explicit confirmation of one employee identity link is required." } };
        }
        const staffId = String(p.staffId || "").trim();
        const code = String(p.employeeIdCode || "").trim().toUpperCase();
        const reason = String(p.reason || "").trim();
        const sessionId = String(p.importSessionId || "").trim();
        if (!staffId || !code || reason.length < 3 || !sessionId) {
          return { status: 400, revision: state.revision, body: { success: false, code: "INVALID_CONFIRMATION_INPUT", message: "Staff ID, external code, reason, and preview session are required." } };
        }
        if (!/^[A-Z0-9_-]{2,30}$/.test(code)) {
          return { status: 400, revision: state.revision, body: { success: false, code: "INVALID_ID_CODE", message: "External code must contain 2 to 30 letters, digits, underscores, or hyphens." } };
        }
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "ariane.identity.confirm", data: { sessionId, staffId, employeeIdCode: code, reason } }
        });
        return {
          status: 200,
          revision: out.state.revision,
          body: { success: true, staffId, employeeIdCode: code, message: "Staff identity link confirmed.", dbRevision: out.state.revision }
        };
      }
      case "arianeAssignmentCommit": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : {};
        const sessionId = String(p.importSessionId || "").trim();
        if (!sessionId) {
          return { status: 400, revision: state.revision, body: { success: false, code: "INVALID_INPUT", message: "Import session ID is required." } };
        }
        const selectedRows = Array.isArray(p.selectedRows) ? p.selectedRows : null;
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "ariane.commit", data: { sessionId, selectedRows } }
        });
        const full = await store2.read();
        const committed = (full.arianeImportSessions || []).find((s) => s.sessionId === sessionId);
        const appliedCount = committed?.commitSummary?.appliedCount ?? 0;
        const skippedCount = committed?.commitSummary?.skippedCount ?? 0;
        return {
          status: 200,
          revision: out.state.revision,
          body: {
            success: true,
            importSessionId: sessionId,
            appliedCount,
            skippedCount,
            message: `Committed ${appliedCount} assignment(s) (${skippedCount} skipped).`,
            dbRevision: out.state.revision
          }
        };
      }
      default:
        return null;
    }
  }

  // src/lib/rpc/reconciliation.mjs
  function extractTigerRow(row = {}) {
    const tag = String(row.assetTag ?? row["Asset Tag ID"] ?? row.tag ?? "").trim();
    const serial = String(row.serial ?? row.serialNo ?? row.serialNumber ?? row["Serial No"] ?? "").trim();
    const model = String(row.model ?? row.deviceName ?? row.description ?? row["Description / Model"] ?? "").trim();
    const category = String(row.category ?? row.Category ?? "").trim();
    const site = String(row.site ?? row.Site ?? "").trim();
    const location = String(row.location ?? row.Location ?? "").trim();
    const status = String(row.status ?? row.Status ?? "").trim();
    const assignedUser = String(row.assignedUser ?? row["Assigned to"] ?? row.assignedTo ?? "").trim();
    return { tag, serial, model, category, site, location, status, assignedUser };
  }
  function pickBestRealityAsset(candidates, tiger, matchedSet) {
    if (!candidates || candidates.length === 0) return null;
    if (candidates.length === 1) return candidates[0];
    const tSer = tiger.serial.toLowerCase();
    const tModel = tiger.model.toLowerCase();
    const tSite = tiger.site.toLowerCase();
    let best = candidates[0];
    let bestScore = -1;
    for (const cand of candidates) {
      let score = 0;
      if (!matchedSet.has(cand.id)) score += 3;
      const cSer = String(cand.serial || "").trim().toLowerCase();
      if (tSer && cSer && cSer === tSer) score += 10;
      const cModel = String(cand.model || "").trim().toLowerCase();
      if (tModel && cModel && cModel === tModel) score += 4;
      const cSite = String(cand.site || "").trim().toLowerCase();
      if (tSite && cSite && cSite === tSite) score += 2;
      if (score > bestScore) {
        bestScore = score;
        best = cand;
      }
    }
    return best;
  }
  function compareRowAgainstReality(row, index, activeAssets, staffMap, matchedIds = []) {
    const tiger = extractTigerRow(row);
    const normTag = normalizeTag(tiger.tag);
    const matchedSet = new Set(matchedIds);
    const tagMatches = normTag ? activeAssets.filter((a) => normalizeTag(a.tag) === normTag) : [];
    let asset = pickBestRealityAsset(tagMatches, tiger, matchedSet);
    if (!asset && tiger.serial) {
      const serLow = tiger.serial.toLowerCase();
      const serMatches = activeAssets.filter((a) => a.serial && a.serial.trim().toLowerCase() === serLow);
      asset = pickBestRealityAsset(serMatches, tiger, matchedSet);
    }
    if (!asset) {
      return {
        matchedAssetId: null,
        item: {
          itemId: `ITEM-${index + 1}-${normTag || "ROW"}`,
          assetTag: tiger.tag,
          serial: tiger.serial,
          site: tiger.site,
          status: tiger.status,
          classification: "missing_in_reality",
          diffs: [{ field: "Presence", reality: "(Missing)", tiger: tiger.tag || tiger.serial }],
          reality: null,
          tiger
        }
      };
    }
    const owner = asset.staffId ? staffMap.get(asset.staffId) : null;
    const reality = {
      tag: asset.tag,
      serial: asset.serial || "",
      model: asset.model || "",
      category: asset.category || "",
      site: asset.site || "",
      location: asset.location || "",
      status: asset.status || "",
      assignedUser: owner ? owner.name : "Unassigned"
    };
    const diffs = [];
    for (const [label, key] of [
      ["Serial No", "serial"],
      ["Model", "model"],
      ["Category", "category"],
      ["Site", "site"],
      ["Location", "location"],
      ["Status", "status"],
      ["Assigned to", "assignedUser"]
    ]) {
      const tVal = String(tiger[key] || "").trim();
      const rVal = String(reality[key] || "").trim();
      if (tVal && tVal.toLowerCase() !== rVal.toLowerCase()) {
        diffs.push({ field: label, reality: rVal, tiger: tVal });
      }
    }
    return {
      matchedAssetId: asset.id,
      item: {
        itemId: `ITEM-${index + 1}-${normalizeTag(asset.tag)}`,
        assetId: asset.id,
        assetTag: asset.tag,
        serial: asset.serial || tiger.serial,
        site: asset.site || tiger.site,
        status: asset.status,
        classification: diffs.length > 0 ? "diff" : "match",
        diffs,
        reality,
        tiger
      }
    };
  }
  function appendMissingInTiger(items, matchedIds, activeAssets, staffMap) {
    const matched = new Set(matchedIds);
    const tagCounts = /* @__PURE__ */ new Map();
    for (const a of activeAssets) {
      const nt = normalizeTag(a.tag);
      if (nt) tagCounts.set(nt, (tagCounts.get(nt) || 0) + 1);
    }
    const out = [...items];
    for (const a of activeAssets) {
      if (matched.has(a.id)) continue;
      const owner = a.staffId ? staffMap.get(a.staffId) : null;
      const nt = normalizeTag(a.tag);
      const suffix = (tagCounts.get(nt) || 0) > 1 ? `-${String(a.id).slice(0, 8)}` : "";
      out.push({
        itemId: `ITEM-REAL-${nt || "ASSET"}${suffix}`,
        assetId: a.id,
        assetTag: a.tag,
        serial: a.serial || "",
        site: a.site || "",
        status: a.status,
        classification: "missing_in_tiger",
        diffs: [{ field: "Presence", reality: a.tag, tiger: "(Missing)" }],
        reality: {
          tag: a.tag,
          serial: a.serial || "",
          model: a.model || "",
          category: a.category || "",
          site: a.site || "",
          location: a.location || "",
          status: a.status || "",
          assignedUser: owner ? owner.name : "Unassigned"
        },
        tiger: null
      });
    }
    return out;
  }
  function recomputeSummary(items) {
    const matchedCount = items.filter((i) => i.classification === "match").length;
    const diffCount = items.filter((i) => i.classification === "diff").length;
    const missingInRealityCount = items.filter((i) => i.classification === "missing_in_reality").length;
    const missingInTigerCount = items.filter((i) => i.classification === "missing_in_tiger").length;
    return {
      totalItems: items.length,
      matchedCount,
      diffCount,
      missingInRealityCount,
      missingInTigerCount,
      actionableCount: diffCount + missingInRealityCount + missingInTigerCount
    };
  }
  function snapshotFreshness(state, session) {
    return {
      isStale: session.assetRevision !== state.revision,
      sessionRevision: session.assetRevision,
      currentRevision: state.revision
    };
  }
  async function handleReconciliationRpc({ store: store2, state, staffMap, activeAssets, method, arg0, args, expectedRevision }) {
    switch (method) {
      case "createReconciliationSession": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : null;
        const rows = Array.isArray(p?.rows) ? p.rows : [];
        if (!p || rows.length === 0) {
          return { status: 400, revision: state.revision, body: { success: false, message: "No valid data rows provided for reconciliation comparison." } };
        }
        const fileName = String(p.fileName || "AssetTiger_Snapshot.csv");
        const nowIso = (/* @__PURE__ */ new Date()).toISOString();
        const sessionId = "REC-" + nowIso.slice(0, 10).replace(/-/g, "") + "-" + randomUUID().slice(0, 6).toUpperCase();
        const matchedIds = [];
        let items = rows.map((row, idx) => {
          const res = compareRowAgainstReality(row, idx, activeAssets, staffMap, matchedIds);
          if (res.matchedAssetId) matchedIds.push(res.matchedAssetId);
          return res.item;
        });
        items = appendMissingInTiger(items, matchedIds, activeAssets, staffMap);
        const summary = recomputeSummary(items);
        const session = {
          sessionId,
          createdAt: nowIso,
          createdBy: "IT Admin",
          sourceFileName: fileName,
          fileRowCount: rows.length,
          status: "COMPLETED",
          phase: "COMPLETED",
          totalSourceRows: rows.length,
          processedSourceRows: rows.length,
          nextExpectedOffset: rows.length,
          assetRevision: expectedRevision + 1,
          summary,
          matchedRealityTags: matchedIds,
          items
        };
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "reconciliation.save", data: { session } }
        });
        return {
          status: 200,
          revision: out.state.revision,
          body: { success: true, sessionId, session, summary, dbRevision: out.state.revision }
        };
      }
      case "listReconciliationSessions": {
        const list = (state.reconciliationSessions || []).map((s) => ({
          sessionId: s.sessionId,
          createdAt: s.createdAt,
          createdBy: s.createdBy,
          sourceFileName: s.sourceFileName,
          fileRowCount: s.fileRowCount,
          status: s.status,
          snapshotFreshness: snapshotFreshness(state, s),
          summary: s.summary,
          itemCount: Array.isArray(s.items) ? s.items.length : 0
        }));
        return { status: 200, revision: state.revision, body: { success: true, sessions: list, dbRevision: state.revision } };
      }
      case "getReconciliationSession": {
        const isObj = arg0 && typeof arg0 === "object";
        const targetId = String(isObj ? arg0.sessionId || arg0.id || "" : arg0 || "").trim();
        const includeItems = isObj ? Boolean(arg0.includeItems) : Boolean(args[1]);
        if (!targetId) {
          return { status: 400, revision: state.revision, body: { success: false, message: "Missing sessionId argument." } };
        }
        const found = (state.reconciliationSessions || []).find((s) => s.sessionId === targetId);
        if (!found) {
          return { status: 404, revision: state.revision, body: { success: false, code: "SESSION_NOT_FOUND", message: `Reconciliation session '${targetId}' not found.` } };
        }
        const sessionView = includeItems ? found : { ...found, items: void 0, itemCount: (found.items || []).length };
        return {
          status: 200,
          revision: state.revision,
          body: { success: true, session: sessionView, snapshotFreshness: snapshotFreshness(state, found), dbRevision: state.revision }
        };
      }
      case "deleteReconciliationSession": {
        const targetId = String(arg0 && typeof arg0 === "object" ? arg0.sessionId || arg0.id || "" : arg0 || "").trim();
        if (!targetId) {
          return { status: 400, revision: state.revision, body: { success: false, message: "Missing sessionId argument." } };
        }
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "reconciliation.delete", data: { sessionId: targetId } }
        });
        return {
          status: 200,
          revision: out.state.revision,
          body: { success: true, message: `Reconciliation session '${targetId}' removed successfully.`, dbRevision: out.state.revision }
        };
      }
      case "startReconciliationJob": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : null;
        const totalRows = p ? Number(p.fileRowCount ?? (Array.isArray(p.rows) ? p.rows.length : 0)) : 0;
        if (!p || !Number.isFinite(totalRows) || totalRows <= 0) {
          return { status: 400, revision: state.revision, body: { success: false, message: "No valid data rows provided for reconciliation job." } };
        }
        const fileName = String(p.fileName || "AssetTiger_Snapshot.csv");
        const nowIso = (/* @__PURE__ */ new Date()).toISOString();
        const sessionId = "REC-" + nowIso.slice(0, 10).replace(/-/g, "") + "-" + randomUUID().slice(0, 6).toUpperCase();
        const jobRecord = {
          sessionId,
          createdAt: nowIso,
          createdBy: "IT Admin",
          sourceFileName: fileName,
          sourceHeaders: Array.isArray(p.headers) ? p.headers : [],
          fileRowCount: totalRows,
          status: "PROCESSING",
          phase: "COMPARING",
          totalSourceRows: totalRows,
          processedSourceRows: 0,
          nextExpectedOffset: 0,
          assetRevision: expectedRevision + 1,
          summary: recomputeSummary([]),
          matchedRealityTags: [],
          items: []
        };
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "reconciliation.save", data: { session: jobRecord } }
        });
        return {
          status: 200,
          revision: out.state.revision,
          body: {
            success: true,
            jobId: sessionId,
            sessionId,
            totalSourceRows: totalRows,
            processedSourceRows: 0,
            nextExpectedOffset: 0,
            assetRevision: jobRecord.assetRevision,
            phase: "COMPARING",
            status: "PROCESSING",
            dbRevision: out.state.revision
          }
        };
      }
      case "processReconciliationBatch": {
        const p = arg0 && typeof arg0 === "object" ? arg0 : null;
        const sessionId = String(p?.sessionId || p?.id || "").trim();
        if (!sessionId) {
          return { status: 400, revision: state.revision, body: { success: false, message: "Missing sessionId." } };
        }
        const found = (state.reconciliationSessions || []).find((s) => s.sessionId === sessionId);
        if (!found) {
          return { status: 404, revision: state.revision, body: { success: false, code: "SESSION_NOT_FOUND", message: `Reconciliation session '${sessionId}' not found.` } };
        }
        if (found.status === "COMPLETED") {
          return { status: 409, revision: state.revision, body: { success: false, code: "SESSION_ALREADY_COMPLETED", message: "Reconciliation session is already completed." } };
        }
        if (p.expectedOffset !== void 0 && p.expectedOffset !== null && Number(p.expectedOffset) !== Number(found.nextExpectedOffset || 0)) {
          return { status: 409, revision: state.revision, body: { success: false, code: "OFFSET_MISMATCH", message: `Expected offset ${found.nextExpectedOffset || 0}, got ${p.expectedOffset}.` } };
        }
        const batchRows = Array.isArray(p.batchRows) ? p.batchRows : p.batchRows ? [p.batchRows] : [];
        const baseOffset = Number(found.processedSourceRows || 0);
        const matchedIds = [...found.matchedRealityTags || []];
        let nextItems = [...found.items || []];
        batchRows.forEach((row, idx) => {
          const res = compareRowAgainstReality(row, baseOffset + idx, activeAssets, staffMap, matchedIds);
          if (res.matchedAssetId) matchedIds.push(res.matchedAssetId);
          nextItems.push(res.item);
        });
        const processedSourceRows = baseOffset + batchRows.length;
        const isComplete = Boolean(p.isLastBatch) || processedSourceRows >= Number(found.totalSourceRows || 0);
        if (isComplete) {
          nextItems = appendMissingInTiger(nextItems, matchedIds, activeAssets, staffMap);
        }
        const summary = recomputeSummary(nextItems);
        const nextSession = {
          ...found,
          assetRevision: found.assetRevision === state.revision ? expectedRevision + 1 : found.assetRevision,
          status: isComplete ? "COMPLETED" : "PROCESSING",
          phase: isComplete ? "COMPLETED" : "COMPARING",
          processedSourceRows,
          nextExpectedOffset: processedSourceRows,
          matchedRealityTags: matchedIds,
          items: nextItems,
          summary
        };
        const out = await store2.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: "reconciliation.save", data: { session: nextSession } }
        });
        return {
          status: 200,
          revision: out.state.revision,
          body: {
            success: true,
            sessionId,
            status: nextSession.status,
            phase: nextSession.phase,
            processedSourceRows,
            totalSourceRows: nextSession.totalSourceRows,
            nextExpectedOffset: processedSourceRows,
            summary,
            dbRevision: out.state.revision
          }
        };
      }
      case "getReconciliationJobProgress": {
        const targetId = String(arg0 && typeof arg0 === "object" ? arg0.sessionId || arg0.id || "" : arg0 || "").trim();
        if (!targetId) {
          return { status: 400, revision: state.revision, body: { success: false, message: "Missing sessionId." } };
        }
        const found = (state.reconciliationSessions || []).find((s) => s.sessionId === targetId);
        if (!found) {
          return { status: 404, revision: state.revision, body: { success: false, code: "SESSION_NOT_FOUND", message: `Reconciliation session '${targetId}' not found.` } };
        }
        const total = Math.max(1, Number(found.totalSourceRows || 1));
        const percentComplete = found.status === "COMPLETED" ? 100 : Math.min(99, Math.round(Number(found.processedSourceRows || 0) / total * 100));
        return {
          status: 200,
          revision: state.revision,
          body: {
            success: true,
            sessionId: found.sessionId,
            status: found.status,
            phase: found.phase,
            totalSourceRows: found.totalSourceRows,
            processedSourceRows: found.processedSourceRows,
            nextExpectedOffset: found.nextExpectedOffset,
            percentComplete,
            summary: found.summary,
            dbRevision: state.revision
          }
        };
      }
      case "getReconciliationSessionResultsPage": {
        const isObj = arg0 && typeof arg0 === "object";
        const targetId = String(isObj ? arg0.sessionId || arg0.id || "" : arg0 || "").trim();
        const page = Math.max(1, Number(isObj ? arg0.page ?? 1 : args[1] ?? 1));
        const pageSize = Number(isObj ? arg0.pageSize ?? 50 : args[2] ?? 50);
        const filter = String(isObj ? arg0.filter ?? "diffs" : args[3] ?? "diffs");
        const search = String(isObj ? arg0.search ?? "" : args[4] ?? "").trim().toLowerCase();
        const site = String(isObj ? arg0.site ?? "" : args[5] ?? "").trim().toLowerCase();
        if (!targetId) {
          return { status: 400, revision: state.revision, body: { success: false, message: "Missing sessionId." } };
        }
        if (![50, 100, 150, 200].includes(pageSize)) {
          return { status: 400, revision: state.revision, body: { success: false, code: "INVALID_PAGE_SIZE", message: "Invalid pageSize. Supported sizes: 50, 100, 150, 200." } };
        }
        const found = (state.reconciliationSessions || []).find((s) => s.sessionId === targetId);
        if (!found) {
          return { status: 404, revision: state.revision, body: { success: false, code: "SESSION_NOT_FOUND", message: `Reconciliation session '${targetId}' not found.` } };
        }
        const allItems = found.items || [];
        const availableSites = [...new Set(allItems.map((i) => i.site).filter(Boolean))].sort();
        const hasUnspecifiedSites = allItems.some((i) => !i.site);
        const filtered = allItems.filter((item) => {
          if (filter === "diffs" && item.classification === "match") return false;
          if (filter === "matched" && item.classification !== "match") return false;
          if (filter === "missing_in_reality" && item.classification !== "missing_in_reality") return false;
          if (filter === "missing_in_tiger" && item.classification !== "missing_in_tiger") return false;
          if (site && String(item.site || "").toLowerCase() !== site) return false;
          if (search && ![item.assetTag, item.serial, item.site, item.status].some((x) => String(x || "").toLowerCase().includes(search))) return false;
          return true;
        });
        const totalCount = filtered.length;
        const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
        const safePage = Math.min(page, totalPages);
        const rows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
        return {
          status: 200,
          revision: state.revision,
          body: {
            success: true,
            sessionId: targetId,
            page: safePage,
            pageSize,
            totalCount,
            totalPages,
            hasPrevious: safePage > 1,
            hasNext: safePage < totalPages,
            rows,
            snapshotFreshness: snapshotFreshness(state, found),
            summary: found.summary,
            availableSites,
            hasUnspecifiedSites,
            dbRevision: state.revision
          }
        };
      }
      case "getReconciliationSessionItem": {
        const isObj = arg0 && typeof arg0 === "object";
        const targetId = String(isObj ? arg0.sessionId || arg0.id || "" : arg0 || "").trim();
        const itemId = String(isObj ? arg0.itemId || "" : args[1] || "").trim();
        if (!targetId || !itemId) {
          return { status: 400, revision: state.revision, body: { success: false, message: "Missing sessionId or itemId." } };
        }
        const found = (state.reconciliationSessions || []).find((s) => s.sessionId === targetId);
        if (!found) {
          return { status: 404, revision: state.revision, body: { success: false, code: "SESSION_NOT_FOUND", message: `Reconciliation session '${targetId}' not found.` } };
        }
        const item = (found.items || []).find((i) => i.itemId === itemId);
        if (!item) {
          return { status: 404, revision: state.revision, body: { success: false, message: `Item '${itemId}' not found in session '${targetId}'.` } };
        }
        return {
          status: 200,
          revision: state.revision,
          body: { success: true, sessionId: targetId, item, snapshotFreshness: snapshotFreshness(state, found), dbRevision: state.revision }
        };
      }
      default:
        return null;
    }
  }

  // src/lib/rpc/hardware.mjs
  var INACTIVE_FLEET_STATUSES = /* @__PURE__ */ new Set(["Retired", "Disposed", "Sold"]);
  var FOCUSED_CATEGORIES = /* @__PURE__ */ new Set([
    "Laptop",
    "Desktop",
    "Workstation",
    "MacBook",
    "Mac Studio",
    "Mac Mini",
    "iMac",
    "Computer",
    "Notebook",
    "Monitor",
    "Display",
    "Server"
  ]);
  var COMPUTING_CATEGORIES = /* @__PURE__ */ new Set([
    "Laptop",
    "Desktop",
    "Workstation",
    "MacBook",
    "Mac Studio",
    "Mac Mini",
    "iMac",
    "Computer",
    "Notebook",
    "Server"
  ]);
  var BUILTIN_COMPONENTS = [
    { componentId: "battery", label: "battery", categories: [], builtin: true },
    { componentId: "storage", label: "storage", categories: [], builtin: true },
    { componentId: "memory", label: "memory", categories: [], builtin: true },
    { componentId: "cpu", label: "cpu", categories: [], builtin: true },
    { componentId: "gpu", label: "gpu", categories: [], builtin: true }
  ];
  var JOURNAL_CATEGORIES = [
    { categoryId: "upgrade", label: "Upgrade" },
    { categoryId: "maintenance", label: "Maintenance" },
    { categoryId: "health", label: "Health Check" },
    { categoryId: "custom", label: "Custom" }
  ];
  var DEFAULT_ROLES = [
    { roleId: "ad", label: "AD (Art Director)", builtIn: true, archived: false },
    { roleId: "designer", label: "Designer", builtIn: true, archived: false },
    { roleId: "retoucher", label: "Retoucher", builtIn: true, archived: false },
    { roleId: "3d_designer", label: "3D Designer", builtIn: true, archived: false },
    { roleId: "ugc", label: "UGC", builtIn: true, archived: false },
    { roleId: "qa_traffic", label: "QA/Traffic", builtIn: true, archived: false },
    { roleId: "admin_team", label: "Admin team", builtIn: true, archived: false }
  ];
  var SENIORITY_LABELS = {
    intern: "Intern",
    junior: "Junior",
    intermediate: "Intermediate",
    senior: "Senior"
  };
  var DEFAULT_POLICY = {
    version: 1,
    freshDays: 90,
    serviceLifeEstimatePercent: 75,
    classes: {
      laptop: { categories: ["Laptop", "MacBook", "Notebook"], components: ["battery", "storage", "memory", "cpu"] },
      desktop: { categories: ["Desktop", "Workstation", "Mac Studio", "Mac Mini", "iMac", "Server"], components: ["storage", "memory", "cpu"] },
      other: { categories: ["Monitor", "Display"], components: ["storage", "memory"] }
    }
  };
  function defaultImpactSuggestions() {
    const s = {
      enabled: true,
      cap: 20,
      secondaryPercent: 50,
      "type.memory": true,
      "type.storage": true,
      "type.battery": true
    };
    const rows = [
      ["ram8to16", "ram", "8 GB", "16 GB", 12],
      ["ram16to24", "ram", "16 GB", "24 GB", 6],
      ["ram16to32", "ram", "16 GB", "32 GB", 10],
      ["ram32to64", "ram", "32 GB", "64 GB", 5],
      ["diskToSsd", "medium", "HDD", "SSD", 15],
      ["sataToNvme", "medium", "SATA SSD", "NVMe SSD", 3],
      ["expansionPressure", "shortage", null, null, 3],
      ["expansionNoPressure", "noShortage", null, null, 0],
      ["batteryReplacement", "battery", null, null, 0]
    ];
    for (const [id2, kind, before, after, percent] of rows) {
      s[`${id2}.kind`] = kind;
      if (before) s[`${id2}.before`] = before;
      if (after) s[`${id2}.after`] = after;
      s[`${id2}.percent`] = percent;
      s[`${id2}.enabled`] = true;
    }
    return s;
  }
  function err(revision, status, code, message) {
    return { status, revision, body: { success: false, code, message } };
  }
  function ok(revision, body) {
    return { status: 200, revision, body: { success: true, dbRevision: revision, ...body } };
  }
  function findAssetCaseInsensitive(list, ref) {
    const clean = String(ref || "").trim();
    if (!clean) return null;
    const low = clean.toLowerCase();
    return list.find((a) => a.id.toLowerCase() === low || a.tag.toLowerCase() === low) || null;
  }
  function parseAsOf(raw, today) {
    if (!raw) return today;
    const s = String(raw).trim();
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return null;
    const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    if (Number.isNaN(dt.getTime())) return null;
    if (dt.toISOString().slice(0, 10) !== s) return null;
    return dt;
  }
  function isoDate(dt) {
    return dt.toISOString().slice(0, 10);
  }
  function parsePage(raw, fallback, min, max) {
    if (raw === void 0 || raw === null || raw === "") return fallback;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < min || n > max) return null;
    return n;
  }
  function getHardwareState(state) {
    const hw = state.hardware && typeof state.hardware === "object" ? state.hardware : {};
    return {
      roles: Array.isArray(hw.roles) ? hw.roles : [],
      policies: hw.policies && typeof hw.policies === "object" ? hw.policies : {},
      titleMappings: hw.titleMappings && typeof hw.titleMappings === "object" ? hw.titleMappings : {},
      titleDepartmentMappings: hw.titleDepartmentMappings && typeof hw.titleDepartmentMappings === "object" ? hw.titleDepartmentMappings : {},
      seniorityMappings: hw.seniorityMappings && typeof hw.seniorityMappings === "object" ? hw.seniorityMappings : {},
      staffMappings: hw.staffMappings && typeof hw.staffMappings === "object" ? hw.staffMappings : {},
      assessments: hw.assessments && typeof hw.assessments === "object" ? hw.assessments : {},
      physicalConditions: hw.physicalConditions && typeof hw.physicalConditions === "object" ? hw.physicalConditions : {},
      deviceSpecifications: hw.deviceSpecifications && typeof hw.deviceSpecifications === "object" ? hw.deviceSpecifications : {},
      workContexts: hw.workContexts && typeof hw.workContexts === "object" ? hw.workContexts : {},
      upgrades: hw.upgrades && typeof hw.upgrades === "object" ? hw.upgrades : {},
      journalEntries: hw.journalEntries && typeof hw.journalEntries === "object" ? hw.journalEntries : {},
      requests: Array.isArray(hw.requests) ? hw.requests : []
    };
  }
  function getRoleCatalog(hw) {
    const byId = new Map(DEFAULT_ROLES.map((r) => [r.roleId, { ...r }]));
    for (const r of Array.isArray(hw.roles) ? hw.roles : []) {
      if (r && r.roleId) byId.set(r.roleId, { ...byId.get(r.roleId), ...r });
    }
    return Array.from(byId.values());
  }
  function getWorkloadPolicy(hw, roles) {
    const stored = hw.policies?.workload && typeof hw.policies.workload === "object" ? hw.policies.workload : {};
    const roleMap = {};
    for (const r of roles) {
      roleMap[r.roleId] = { label: r.label, archived: Boolean(r.archived), baseline: {}, seniorities: {} };
    }
    return {
      version: Number(stored.version || 0),
      global: stored.global || {},
      roles: { ...roleMap, ...stored.roles || {} },
      seniorityLabels: SENIORITY_LABELS,
      comparators: stored.comparators || { cpu: {}, gpu: {} }
    };
  }
  function titleDeptPairKey(rawTitle, rawDepartment) {
    const t = String(rawTitle || "").trim().toLowerCase();
    const d = String(rawDepartment || "").trim().toLowerCase();
    return t && d ? JSON.stringify([t, d]) : "";
  }
  function impactScopeKey(scope, roleId, seniorityId) {
    if (scope === "role") return `role:${roleId}`;
    if (scope === "seniority") return `seniority:${roleId}:${seniorityId}`;
    return "global";
  }
  function buildMappingView(staffList, storedMap, kind, sourceId = "staff_directory") {
    const mapObj = storedMap && typeof storedMap === "object" ? storedMap : {};
    const sourcesByKey = /* @__PURE__ */ new Map();
    const blankStaffIds = [];
    for (const st of staffList) {
      let rawValue = "";
      let key = "";
      if (kind === "title") {
        rawValue = String(st.title || "").trim();
        key = rawValue.toLowerCase();
      } else if (kind === "titleDepartment") {
        const t = String(st.title || "").trim();
        const d = String(st.department || "").trim();
        if (t && d) {
          rawValue = `${t} / ${d}`;
          key = titleDeptPairKey(t, d);
        }
      } else {
        rawValue = String(st.seniority || st.level || "").trim();
        key = rawValue.toLowerCase();
      }
      if (!rawValue || !key) {
        blankStaffIds.push(st.id);
        continue;
      }
      if (!sourcesByKey.has(key)) {
        sourcesByKey.set(key, {
          sourceId,
          sourceKey: key,
          rawValues: /* @__PURE__ */ new Set(),
          rawDepartments: /* @__PURE__ */ new Set(),
          staffIds: /* @__PURE__ */ new Set(),
          observations: []
        });
      }
      const entry = sourcesByKey.get(key);
      entry.rawValues.add(rawValue);
      if (st.department) entry.rawDepartments.add(st.department);
      entry.staffIds.add(st.id);
      entry.observations.push({
        staffId: st.id,
        sourceKey: key,
        rawValue,
        rawDepartment: st.department || ""
      });
    }
    const allKeys = /* @__PURE__ */ new Set([...sourcesByKey.keys(), ...Object.keys(mapObj)]);
    const mappings = [];
    const sources = [];
    for (const key of Array.from(allKeys).sort()) {
      const rec = mapObj[key] || null;
      const obs = sourcesByKey.get(key);
      const status = rec && (rec.roleId || rec.seniorityId) ? "mapped" : "unmapped";
      if (rec) {
        mappings.push({ sourceId, sourceKey: key, status, record: rec });
      }
      sources.push({
        sourceId,
        sourceKey: key,
        rawValues: obs ? Array.from(obs.rawValues) : [],
        rawDepartments: obs ? Array.from(obs.rawDepartments) : [],
        staffIds: obs ? Array.from(obs.staffIds) : [],
        staffCount: obs ? obs.staffIds.size : 0,
        status,
        mapping: rec ? { sourceId, sourceKey: key, status, record: rec } : null,
        observations: obs ? obs.observations : []
      });
    }
    return { sourceId, mappings, sources, blankStaffIds };
  }
  function resolveStaffWorkload(state, staff, hw, sourceId = "staff_directory") {
    const staffMap = hw.staffMappings && typeof hw.staffMappings === "object" ? hw.staffMappings : {};
    const titleMaps = hw.titleMappings && typeof hw.titleMappings === "object" ? hw.titleMappings : {};
    const seniorMaps = hw.seniorityMappings && typeof hw.seniorityMappings === "object" ? hw.seniorityMappings : {};
    const roles = getRoleCatalog(hw);
    const roleById = new Map(roles.map((r) => [r.roleId, r]));
    const direct = staffMap[staff.id] || null;
    const titleKey = String(staff.title || "").trim().toLowerCase();
    const titleDeptKey = titleDeptPairKey(staff.title, staff.department);
    const titleDeptMaps = hw.titleDepartmentMappings && typeof hw.titleDepartmentMappings === "object" ? hw.titleDepartmentMappings : {};
    const seniorKey = String(staff.seniority || staff.level || "").trim().toLowerCase();
    let roleId = direct?.roleId || null;
    let roleStatus = roleId ? "approved_staff_mapping" : "unmapped";
    let roleProvenance = direct || null;
    if (!roleId && titleDeptKey && titleDeptMaps[titleDeptKey]?.roleId) {
      roleId = titleDeptMaps[titleDeptKey].roleId;
      roleStatus = "approved_source_mapping";
      roleProvenance = [titleDeptMaps[titleDeptKey]];
    } else if (!roleId && titleKey && titleMaps[titleKey]?.roleId) {
      roleId = titleMaps[titleKey].roleId;
      roleStatus = "approved_source_mapping";
      roleProvenance = [titleMaps[titleKey]];
    }
    if (roleId && (!roleById.has(roleId) || roleById.get(roleId).archived)) {
      roleId = null;
      roleStatus = "role_unavailable";
    }
    let seniorityId = direct?.seniorityId || null;
    let seniorityStatus = seniorityId ? "approved_staff_mapping" : "unmapped";
    let seniorityProvenance = direct || null;
    if (!seniorityId && seniorKey && seniorMaps[seniorKey]?.seniorityId) {
      seniorityId = seniorMaps[seniorKey].seniorityId;
      seniorityStatus = "approved_source_mapping";
      seniorityProvenance = [seniorMaps[seniorKey]];
    }
    if (seniorityId && !Object.hasOwn(SENIORITY_LABELS, seniorityId)) {
      seniorityId = null;
      seniorityStatus = "mapping_conflict";
    }
    return {
      staffId: staff.id,
      sourceId,
      advisoryOnly: true,
      requiresAssignmentConfirmation: true,
      roleId,
      seniorityId,
      roleStatus,
      seniorityStatus,
      roleProvenance,
      seniorityProvenance,
      imported: {
        title: staff.title || "",
        level: staff.level || "",
        seniority: staff.seniority || "",
        titleSources: titleKey ? [{ sourceKey: titleKey, rawValue: staff.title }] : [],
        senioritySources: seniorKey ? [{ sourceKey: seniorKey, rawValue: staff.seniority || staff.level }] : [],
        sourceHistory: []
      }
    };
  }
  function evaluateAsset(state, asset, asOf, staffMap) {
    const hw = getHardwareState(state);
    const storedAssessments = Array.isArray(hw.assessments?.[asset.id]) ? hw.assessments[asset.id] : hw.assessments?.[asset.id] ? [hw.assessments[asset.id]] : [];
    const storedPhysical = Array.isArray(hw.physicalConditions?.[asset.id]) ? hw.physicalConditions[asset.id] : hw.physicalConditions?.[asset.id] ? [hw.physicalConditions[asset.id]] : [];
    const latestPhys = storedPhysical.length > 0 ? storedPhysical[storedPhysical.length - 1] : null;
    const physScore = latestPhys && typeof latestPhys.score === "number" && Number.isFinite(latestPhys.score) ? latestPhys.score : null;
    const physicalCondition = latestPhys ? {
      state: physScore !== null ? "assessed" : "recorded",
      score: physScore,
      assessedOn: latestPhys.assessedOn || null,
      source: latestPhys.source || null
    } : { state: "unknown", score: null };
    const storedSpecs = Array.isArray(hw.deviceSpecifications?.[asset.id]) ? hw.deviceSpecifications[asset.id] : hw.deviceSpecifications?.[asset.id] ? [hw.deviceSpecifications[asset.id]] : [];
    const latestSpec = storedSpecs.length > 0 ? storedSpecs[storedSpecs.length - 1] : null;
    const specEvidence = latestSpec ? "recorded" : "insufficient_data";
    const specObservedOn = latestSpec?.observedOn || null;
    const hwUpgrades = Array.isArray(hw.upgrades?.[asset.id]) ? hw.upgrades[asset.id] : hw.upgrades?.[asset.id] ? [hw.upgrades[asset.id]] : [];
    const seenUpgradeIds = new Set(hwUpgrades.map((u) => u.eventId).filter(Boolean));
    const journalUpgrades = (Array.isArray(asset.journal) ? asset.journal : []).filter((j) => (j.kind === "upgrade" || j.type === "Upgrade") && !seenUpgradeIds.has(j.id)).map((j) => ({
      eventId: j.id,
      assetId: asset.id,
      component: "hardware",
      previous: j.previousSpec || "",
      next: j.newSpec || "",
      reason: j.reason || "",
      upgradedOn: (j.at || "").slice(0, 10) || null,
      source: "journal",
      evidence: [j.text || "Journal upgrade"],
      recordState: "completed",
      followupStatus: "none"
    }));
    const upgrades = [...hwUpgrades, ...journalUpgrades];
    const life = computeLifecycle(asset, asOf);
    let eolBucket = "missing_eol";
    let approvedEol = null;
    let remainingDays = null;
    if (asset.purchaseDate) {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(asset.purchaseDate);
      if (m) {
        const eolDate = new Date(Date.UTC(Number(m[1]) + life.usefulLifeYears, Number(m[2]) - 1, Number(m[3])));
        approvedEol = isoDate(eolDate);
        remainingDays = Math.round((eolDate.getTime() - asOf.getTime()) / 864e5);
        if (remainingDays < 0) eolBucket = "past";
        else if (remainingDays <= 90) eolBucket = "3m";
        else if (remainingDays <= 180) eolBucket = "6m";
        else if (remainingDays <= 365) eolBucket = "12m";
        else eolBucket = "later";
      }
    }
    const staff = asset.staffId ? staffMap.get(asset.staffId) : null;
    const workloadInfo = staff ? resolveStaffWorkload(state, staff, hw) : null;
    const hwWorkCtx = hw.workContexts?.[asset.id] || null;
    const effectiveRoleId = hwWorkCtx?.roleId || workloadInfo?.roleId || null;
    const effectiveSeniorityId = (hwWorkCtx?.roleId ? hwWorkCtx.seniorityId : null) || workloadInfo?.seniorityId || null;
    const hasAssessments = storedAssessments.length > 0;
    const hasPhysical = storedPhysical.length > 0;
    const conditionState = hasAssessments ? "assessed" : hasPhysical ? "provisional" : "insufficient_data";
    const conditionScore = hasAssessments ? storedAssessments[storedAssessments.length - 1].score ?? null : physScore;
    const conditionStatus = hasAssessments ? storedAssessments[storedAssessments.length - 1].status || "healthy" : physScore !== null ? physScore >= 75 ? "healthy" : physScore >= 45 ? "degraded" : "critical" : "unknown";
    const conditionSource = hasAssessments ? "assessment" : hasPhysical ? "physical_condition" : "none";
    const lifecycleState = life.stage === "Unknown" ? "unknown" : life.stage === "End of Life" ? "threshold_reached" : "within_threshold";
    const remainingYears = life.ageYears === null ? null : Number((life.usefulLifeYears - life.ageYears).toFixed(2));
    const readiness = !COMPUTING_CATEGORIES.has(asset.category) && !FOCUSED_CATEGORIES.has(asset.category) ? "not_applicable" : effectiveRoleId ? "insufficient_data" : "not_configured";
    const evaluation = {
      assetId: asset.id,
      physicalCondition,
      condition: {
        state: conditionState,
        status: conditionStatus,
        score: conditionScore,
        inputs: storedAssessments
      },
      lifecycle: {
        state: lifecycleState,
        stage: life.stage,
        usefulLifeYears: life.usefulLifeYears,
        ageYears: life.ageYears,
        remainingYears,
        bookValue: life.bookValue
      },
      workload: {
        state: readiness,
        roleId: effectiveRoleId,
        seniorityId: effectiveSeniorityId,
        comparisons: []
      },
      reviewSchedule: { dueCount: 0, soonCount: 0, missingCount: hasAssessments || hasPhysical ? 0 : 1, nextDueOn: null },
      upgradeFollowups: [],
      workloadPolicyVersion: Number(hw.policies?.workload?.version || 0),
      recommendation: {
        action: life.stage === "End of Life" ? "plan_replacement" : "no_action",
        reason: life.stage === "End of Life" ? "Asset has reached configured useful life threshold." : "Insufficient or nominal hardware evidence."
      },
      lastUpgrade: upgrades[0] || null,
      upgradeCount: upgrades.length,
      trends: [],
      trend: "Insufficient comparable dated observations for a trend."
    };
    return {
      assetId: asset.id,
      assetTag: asset.tag,
      tag: asset.tag,
      site: asset.site,
      category: asset.category,
      status: asset.status,
      staffId: asset.staffId || null,
      staffName: staff?.name || "",
      condition: conditionStatus,
      conditionEvidence: conditionState,
      conditionSource,
      staleComponents: [],
      conflictingComponents: [],
      invalidComponents: [],
      assignmentMissing: asset.status === "Checked out" && !staff,
      readiness,
      roleId: effectiveRoleId,
      seniorityId: effectiveSeniorityId,
      comparisons: [],
      reviewPriority: life.stage === "End of Life" ? 2 : 0,
      reviewReasons: life.stage === "End of Life" ? [{ code: "lifecycle_threshold", priority: 2 }] : [],
      scheduleReview: evaluation.reviewSchedule,
      lifecycleBaseline: { state: lifecycleState, remainingYears, purchasePrecision: asset.purchaseDate ? "day" : "missing", dateIssue: asset.purchaseDate ? null : "missing" },
      approvedEol,
      eolBucket,
      remainingDays,
      serviceLifeEstimate: approvedEol,
      planIssue: approvedEol ? null : "missing_plan",
      specEvidence,
      shortfallOrUnknownFields: [],
      specObservedOn,
      evaluation,
      upgrades,
      assessments: storedAssessments
    };
  }
  function buildImpactView(hw, p, previewMode = false) {
    const scope = typeof p.scope === "string" ? p.scope : "global";
    if (!["global", "role", "seniority"].includes(scope)) {
      return { error: ["INVALID_SCHEMA", "Scope and selectors must agree."] };
    }
    const roleId = p.roleId ? String(p.roleId).trim() : null;
    const seniorityId = p.seniorityId ? String(p.seniorityId).trim() : null;
    if (scope !== "global" !== Boolean(roleId) || scope === "seniority" !== Boolean(seniorityId)) {
      return { error: ["INVALID_SCHEMA", "Scope and selectors must agree."] };
    }
    const roles = getRoleCatalog(hw);
    if (roleId && !roles.some((r) => r.roleId === roleId)) {
      return { error: ["ROLE_REFERENCE", "Unknown canonical role."] };
    }
    if (seniorityId && !Object.hasOwn(SENIORITY_LABELS, seniorityId)) {
      return { error: ["SENIORITY_REFERENCE", "Unknown canonical seniority."] };
    }
    const suggestions = defaultImpactSuggestions();
    const stored = hw.policies?.impact && typeof hw.policies.impact === "object" ? hw.policies.impact : {};
    const scopeKey = impactScopeKey(scope, roleId, seniorityId);
    const globalVals = stored.global && typeof stored.global === "object" ? stored.global : {};
    const roleVals = roleId && stored[`role:${roleId}`] && typeof stored[`role:${roleId}`] === "object" ? stored[`role:${roleId}`] : {};
    const own = { ...stored[scopeKey] || {} };
    if (previewMode) {
      if (!p.patch || typeof p.patch !== "object" || Array.isArray(p.patch)) {
        return { error: ["INVALID_SCHEMA", "Submit 1-220 impact fields."] };
      }
      const keys = Object.keys(p.patch);
      if (keys.length < 1 || keys.length > 220) {
        return { error: ["INVALID_SCHEMA", "Submit 1-220 impact fields."] };
      }
      for (const k of keys) {
        if (p.patch[k] === "inherit") delete own[k];
        else own[k] = p.patch[k];
      }
    }
    const effective = {
      ...suggestions,
      ...globalVals,
      ...scope === "seniority" ? roleVals : {},
      ...own
    };
    const origin = {};
    for (const k of Object.keys(effective)) {
      if (Object.hasOwn(own, k)) origin[k] = scope;
      else if (scope === "seniority" && Object.hasOwn(roleVals, k)) origin[k] = "role";
      else origin[k] = "global";
    }
    return {
      policyVersion: Number(stored.version || 0),
      scope,
      roleId,
      seniorityId,
      values: own,
      effective,
      origin,
      suggestions
    };
  }
  function parseCapacityGb(val) {
    const m = typeof val === "string" ? /^([1-9][0-9]{0,6})\s*GB$/i.exec(val.trim()) : null;
    if (!m) return null;
    const n = Number(m[1]);
    return n <= 1e6 ? n : null;
  }
  function matchImpactRule(policy, comp, before, after) {
    const cleanBefore = String(before || "").trim().toLowerCase();
    const cleanAfter = String(after || "").trim().toLowerCase();
    if (comp === "memory") {
      if (policy["type.memory"] === false) return { exclusionReason: "Memory impact estimates are disabled by policy." };
      const b = parseCapacityGb(before);
      const a = parseCapacityGb(after);
      if (!b || !a || a <= b) {
        return { exclusionReason: "Transition, units or required pressure evidence insufficient." };
      }
      for (const k of Object.keys(policy)) {
        if (!k.endsWith(".kind") || policy[k] !== "ram") continue;
        const id2 = k.slice(0, -5);
        const rb = String(policy[`${id2}.before`] || "").trim().toLowerCase();
        const ra = String(policy[`${id2}.after`] || "").trim().toLowerCase();
        if (rb === cleanBefore && ra === cleanAfter && policy[`${id2}.enabled`] === true) {
          return {
            ruleId: id2,
            ruleLabel: `${id2} (ram)`,
            estimatePercent: Number(policy[`${id2}.percent`] ?? 0),
            status: "estimated"
          };
        }
      }
      return { exclusionReason: "No matching rule." };
    }
    if (comp === "storage") {
      if (policy["type.storage"] === false) return { exclusionReason: "Storage impact estimates are disabled by policy." };
      for (const k of Object.keys(policy)) {
        if (!k.endsWith(".kind") || policy[k] !== "medium") continue;
        const id2 = k.slice(0, -5);
        const rb = String(policy[`${id2}.before`] || "").trim().toLowerCase();
        const ra = String(policy[`${id2}.after`] || "").trim().toLowerCase();
        if (rb === cleanBefore && ra === cleanAfter && policy[`${id2}.enabled`] === true) {
          return {
            ruleId: id2,
            ruleLabel: `${id2} (medium)`,
            estimatePercent: Number(policy[`${id2}.percent`] ?? 0),
            status: "estimated"
          };
        }
      }
      return { exclusionReason: "No matching rule." };
    }
    if (comp === "battery") {
      if (policy["type.battery"] === false) return { exclusionReason: "Battery impact estimates are disabled by policy." };
      for (const k of Object.keys(policy)) {
        if (!k.endsWith(".kind") || policy[k] !== "battery") continue;
        const id2 = k.slice(0, -5);
        if (policy[`${id2}.enabled`] === true) {
          return {
            ruleId: id2,
            ruleLabel: `${id2} (battery)`,
            estimatePercent: Number(policy[`${id2}.percent`] ?? 0),
            status: "estimated"
          };
        }
      }
      return { exclusionReason: "No matching rule." };
    }
    return { exclusionReason: "No matching rule." };
  }
  function inferUpgradeComponent(rawComp, text) {
    const direct = resolveComponentId(rawComp, null);
    if (direct) return direct;
    const low = String(text || "").toLowerCase();
    if (/\b(memory|ram)\b/.test(low)) return "memory";
    if (/\b(storage|ssd|hdd|nvme|disk)\b/.test(low)) return "storage";
    if (/\bbattery\b/.test(low)) return "battery";
    return "hardware";
  }
  function evaluateImpactEstimate(state, hw, p, activeAssets, staffMap) {
    const assetId = typeof p.assetId === "string" ? p.assetId.trim() : "";
    const asset = findAssetCaseInsensitive(activeAssets, assetId);
    if (!asset) return { status: 404, code: "ASSET_NOT_FOUND", message: "Asset not found." };
    const scenario = p.scenario;
    if (scenario !== "hypothetical" && scenario !== "recorded") {
      return { status: 400, code: "INVALID_SCHEMA", message: "Select one scenario and its corresponding inputs." };
    }
    const list = scenario === "hypothetical" ? p.components : p.eventIds;
    if (!Array.isArray(list) || list.length < 1 || list.length > 16) {
      return { status: 400, code: "INVALID_SCHEMA", message: "Select 1-16 upgrade components or events." };
    }
    const hwWorkCtx = hw.workContexts?.[asset.id] || null;
    const staff = asset.staffId ? staffMap.get(asset.staffId) : null;
    const staffWorkload = staff ? resolveStaffWorkload(state, staff, hw) : null;
    const reqRoleId = p.roleId ? String(p.roleId).trim() : null;
    const reqSeniorityId = p.seniorityId ? String(p.seniorityId).trim() : null;
    const resolvedRoleId = reqRoleId || hwWorkCtx?.roleId || staffWorkload?.roleId || null;
    const resolvedSeniorityId = reqSeniorityId || (hwWorkCtx?.roleId ? hwWorkCtx.seniorityId : null) || staffWorkload?.seniorityId || null;
    const scope = resolvedRoleId && resolvedSeniorityId ? "seniority" : resolvedRoleId ? "role" : "global";
    let cfg = buildImpactView(hw, { scope, roleId: resolvedRoleId, seniorityId: resolvedRoleId ? resolvedSeniorityId : null }, false);
    if (cfg.error) {
      cfg = buildImpactView(hw, { scope: "global" }, false);
    }
    const policy = cfg.effective;
    const entries = [];
    const hwUpgrades = Array.isArray(hw.upgrades?.[asset.id]) ? hw.upgrades[asset.id] : [];
    for (const item of list) {
      if (scenario === "hypothetical") {
        const comp = String(item?.component || "");
        if (!["memory", "storage", "battery"].includes(comp)) {
          return { status: 400, code: "INVALID_SCHEMA", message: "Unsupported component." };
        }
        const before = item?.before || null;
        const after = item?.after || null;
        const evidenceStatus = item?.source && item?.evidenceRef && before && after ? "operator_attested_before_proposed_after" : "insufficient";
        const entry = {
          component: comp,
          before,
          after,
          eventId: null,
          upgradedOn: null,
          source: item?.source || null,
          evidenceRef: item?.evidenceRef || null,
          pressure: item?.pressure ?? null,
          pressureEvidence: item?.pressureEvidence || null,
          ruleId: null,
          ruleLabel: null,
          estimatePercent: null,
          exclusionReason: null,
          status: "unavailable",
          evidenceStatus
        };
        if (comp === "memory" || evidenceStatus !== "insufficient" && (comp === "storage" || comp === "battery")) {
          const matched = matchImpactRule(policy, comp, before, after);
          if (matched.status === "estimated") {
            entry.ruleId = matched.ruleId;
            entry.ruleLabel = matched.ruleLabel;
            entry.estimatePercent = matched.estimatePercent;
            entry.status = "estimated";
          } else {
            entry.exclusionReason = matched.exclusionReason;
          }
        } else {
          entry.exclusionReason = evidenceStatus === "insufficient" ? "Missing confirmed baseline or attributable upgrade evidence." : "No matching rule.";
        }
        entries.push(entry);
      } else {
        const id2 = String(item || "").trim();
        const hwUpg = hwUpgrades.find((u) => u.eventId === id2) || null;
        const j = (asset.journal || []).find((x) => x.id === id2 && (x.kind === "upgrade" || x.type === "Upgrade")) || null;
        const found = hwUpg || j;
        if (!found) {
          entries.push({
            component: null,
            before: null,
            after: null,
            eventId: id2,
            upgradedOn: null,
            source: null,
            evidenceRef: null,
            pressure: null,
            pressureEvidence: null,
            ruleId: null,
            ruleLabel: null,
            estimatePercent: null,
            exclusionReason: "Missing confirmed baseline or attributable upgrade evidence.",
            status: "unavailable",
            evidenceStatus: "insufficient"
          });
          continue;
        }
        const comp = inferUpgradeComponent(hwUpg?.component, j?.text);
        const before = hwUpg?.previous ?? j?.previousSpec ?? null;
        const after = hwUpg?.next ?? j?.newSpec ?? null;
        const matched = matchImpactRule(policy, comp, before, after);
        entries.push({
          component: comp,
          before,
          after,
          eventId: id2,
          upgradedOn: hwUpg?.upgradedOn || (j?.at ? String(j.at).slice(0, 10) : null),
          source: hwUpg?.source || "journal",
          evidenceRef: Array.isArray(hwUpg?.evidence) ? hwUpg.evidence[0] : j?.text || null,
          pressure: null,
          pressureEvidence: null,
          ruleId: matched.ruleId || null,
          ruleLabel: matched.ruleLabel || null,
          estimatePercent: matched.estimatePercent ?? null,
          exclusionReason: matched.status === "estimated" ? null : matched.exclusionReason || "No matching rule.",
          status: matched.status === "estimated" ? "estimated" : "unavailable",
          evidenceStatus: "recorded_upgrade"
        });
      }
    }
    const eligible = entries.filter((e) => e.status === "estimated" && e.estimatePercent !== null).sort((a, b) => b.estimatePercent - a.estimatePercent);
    const cap = Number(policy.cap ?? 20);
    const factor = Number(policy.secondaryPercent ?? 50);
    let combined = null;
    if (eligible.length > 0) {
      let raw = eligible[0].estimatePercent;
      for (let i = 1; i < eligible.length; i += 1) {
        raw += eligible[i].estimatePercent * factor / 100;
      }
      combined = Math.min(cap, raw);
    }
    const status = combined === null ? "unavailable" : eligible.length < entries.length ? "partial" : "estimated";
    return {
      status: 200,
      body: {
        success: true,
        assetId: asset.id,
        scenario,
        policyVersion: cfg.policyVersion,
        dbRevision: state.revision,
        roleId: cfg.roleId,
        seniorityId: cfg.seniorityId,
        components: entries,
        status,
        combinedPercent: combined,
        capPercent: cap,
        secondaryPercent: factor,
        assessment: eligible.length ? `Estimated planning impact: ${status} (${eligible.length} of ${entries.length} eligible).` : "No eligible components. See individual exclusions."
      }
    };
  }
  function handleFleetReportView(ctx, view, p, asOf) {
    const { state, activeAssets, staffMap } = ctx;
    const hw = getHardwareState(state);
    const page = parsePage(p.page, 1, 1, 1e5);
    const pageSize = parsePage(p.pageSize, 20, 1, 200);
    if (page === null || pageSize === null) {
      return err(state.revision, 400, "INVALID_PAGE", "Use whole page numbers and sizes.");
    }
    const siteFilter = typeof p.site === "string" ? p.site.trim() : "";
    const catFilter = typeof p.category === "string" ? p.category.trim() : "";
    const statusFilter = typeof p.status === "string" ? p.status.trim() : "";
    const search = typeof p.search === "string" ? p.search.trim().toLowerCase() : "";
    const eolHorizon = typeof p.eolHorizon === "string" ? p.eolHorizon.trim() : "all";
    const attentionScope = typeof p.attentionScope === "string" ? p.attentionScope.trim() : "all";
    const evaluated = activeAssets.filter((a) => {
      if (statusFilter) {
        if (a.status !== statusFilter) return false;
      } else if (INACTIVE_FLEET_STATUSES.has(a.status)) {
        return false;
      }
      if (siteFilter && a.site !== siteFilter) return false;
      if (catFilter && a.category !== catFilter) return false;
      return true;
    }).map((a) => evaluateAsset(state, a, asOf, staffMap)).filter((d) => !search || `${d.tag} ${d.site} ${d.category} ${d.staffName}`.toLowerCase().includes(search));
    const baselineCounts = { thresholdReached: 0, withinThreshold: 0, unknown: 0 };
    const eolCounts = { past: 0, "3m": 0, "6m": 0, "12m": 0, later: 0, missing_eol: 0, insufficient_plan: 0 };
    for (const d of evaluated) {
      if (d.lifecycleBaseline.state === "threshold_reached") baselineCounts.thresholdReached += 1;
      else if (d.lifecycleBaseline.state === "within_threshold") baselineCounts.withinThreshold += 1;
      else baselineCounts.unknown += 1;
      eolCounts[d.eolBucket] = (eolCounts[d.eolBucket] || 0) + 1;
    }
    const summary = {
      fleetCount: evaluated.length,
      eligibleBeforeHorizon: evaluated.length,
      lifecycleBaseline: baselineCounts,
      eol: {
        past: eolCounts.past,
        next3Months: eolCounts["3m"],
        next6Months: eolCounts["3m"] + eolCounts["6m"],
        next12Months: eolCounts["3m"] + eolCounts["6m"] + eolCounts["12m"],
        later: eolCounts.later,
        missingEol: eolCounts.missing_eol,
        insufficientPlan: eolCounts.insufficient_plan,
        invalidPlan: 0
      }
    };
    const coverage = {
      population: "complete",
      lifecycleBaseline: baselineCounts.unknown === evaluated.length && evaluated.length > 0 ? "unavailable" : baselineCounts.unknown > 0 ? "partial" : "complete",
      eol: eolCounts.missing_eol === evaluated.length && evaluated.length > 0 ? "unavailable" : eolCounts.missing_eol > 0 ? "partial" : "complete"
    };
    let rows = evaluated;
    if (view === "fleetOverview") {
      const attention = evaluated.filter((d) => d.reviewPriority > 0 || d.assignmentMissing);
      const assessedCount = evaluated.filter((d) => d.conditionEvidence === "assessed").length;
      const provisionalCount = evaluated.filter((d) => d.conditionEvidence === "provisional").length;
      const missingEvidenceCount = evaluated.filter((d) => d.conditionEvidence === "insufficient_data").length;
      summary.scheduledChecks = { dueDevices: 0, soonDevices: 0, missingEvidenceDevices: missingEvidenceCount };
      summary.attentionGroups = { recorded: attention.length, evidence: missingEvidenceCount };
      summary.attentionDevices = attention.length;
      summary.conditionEvidence = { assessed: assessedCount, provisional: provisionalCount, insufficient_data: missingEvidenceCount };
      coverage.attention = missingEvidenceCount === 0 && evaluated.length > 0 ? "complete" : "partial";
      rows = attentionScope === "recorded" ? attention : evaluated;
    } else if (view === "deviceChanges") {
      const changes = (state.activity || []).map((act) => ({
        eventId: act.id,
        assetId: act.entityId || null,
        kind: act.action || "change",
        month: (act.at || "").slice(0, 7),
        previous: act.previous || "",
        next: act.next || "",
        atUtc: act.at || "",
        summary: act.label || ""
      }));
      coverage.changes = "partial";
      summary.recordedTransitions = changes.length;
      summary.changedDevicesCount = new Set(changes.map((c) => c.assetId).filter(Boolean)).size;
      summary.byKind = {};
      summary.byMonth = {};
      summary.statusPairCount = 0;
      summary.statusTransitions = [];
      rows = changes;
    } else if (view === "upgradeReporting") {
      const upgrades = evaluated.flatMap((d) => d.upgrades);
      const byComponent = {};
      for (const u of upgrades) {
        const c = String(u.component || "hardware");
        byComponent[c] = (byComponent[c] || 0) + 1;
      }
      coverage.upgrades = upgrades.length > 0 ? "complete" : "partial";
      summary.upgradedDevicesCount = new Set(upgrades.map((u) => u.assetId)).size;
      summary.totalUpgrades = upgrades.length;
      summary.recordedEvents = upgrades.length;
      summary.unconfirmedEvents = 0;
      summary.byComponent = byComponent;
      summary.byFollowup = {};
      summary.awaitingFollowupCheck = 0;
      rows = upgrades;
    } else if (view === "workloadReadiness") {
      const workloadDevices = evaluated.filter((d) => d.readiness !== "not_applicable");
      summary.workloadApplicableCount = workloadDevices.length;
      summary.workloadNotApplicableCount = evaluated.length - workloadDevices.length;
      summary.readiness = {
        meets_minimum: 0,
        meets_target: 0,
        below_minimum: 0,
        insufficient_data: workloadDevices.filter((d) => d.readiness === "insufficient_data").length,
        not_configured: workloadDevices.filter((d) => d.readiness === "not_configured").length
      };
      summary.byRole = [];
      summary.minimumShortfalls = [];
      coverage.readiness = "partial";
      rows = workloadDevices;
    } else if (view === "eolForecast") {
      summary.serviceLifeEstimatePercent = hw.policies?.base?.serviceLifeEstimatePercent ?? DEFAULT_POLICY.serviceLifeEstimatePercent;
      summary.lifecycleByCategory = [];
      summary.lifecycleYearOnly = 0;
      summary.lifecycleDateIssues = { year_only: 0, missing: baselineCounts.unknown, ambiguous: 0, invalid: 0, future: 0, incomplete: 0 };
      if (eolHorizon === "age_reached") rows = evaluated.filter((d) => d.lifecycleBaseline.state === "threshold_reached");
      else if (eolHorizon === "age_within") rows = evaluated.filter((d) => d.lifecycleBaseline.state === "within_threshold");
      else if (eolHorizon === "age_unknown") rows = evaluated.filter((d) => d.lifecycleBaseline.state === "unknown");
      else if (eolHorizon === "past") rows = evaluated.filter((d) => d.eolBucket === "past");
      else if (eolHorizon === "3m") rows = evaluated.filter((d) => d.eolBucket === "3m");
      else if (eolHorizon === "6m") rows = evaluated.filter((d) => d.eolBucket === "3m" || d.eolBucket === "6m");
      else if (eolHorizon === "12m") rows = evaluated.filter((d) => d.eolBucket === "3m" || d.eolBucket === "6m" || d.eolBucket === "12m");
      else if (eolHorizon === "missing") rows = evaluated.filter((d) => d.eolBucket === "missing_eol" || d.eolBucket === "insufficient_plan");
    }
    const skip = (page - 1) * pageSize;
    const items = rows.slice(skip, skip + pageSize);
    const hasNext = skip + items.length < rows.length;
    return ok(state.revision, {
      view,
      reportContractVersion: 30,
      policyVersion: Number(hw.policies?.workload?.version || 0),
      asOf: isoDate(asOf),
      generatedAtUtc: (/* @__PURE__ */ new Date()).toISOString(),
      timezone: "Asia/Ho_Chi_Minh",
      population: "current_active_inventory",
      filters: { site: siteFilter, category: catFilter, status: statusFilter, search, eolHorizon, attentionScope, page, pageSize },
      coverage,
      sourceLimitations: { unattributedLogs: 0, ambiguousLogs: 0, undatedLogs: 0, unattributedUpgrades: 0, ambiguousUpgrades: 0, undatedUpgrades: 0 },
      summary,
      total: rows.length,
      page,
      pageSize,
      hasNext,
      nextPage: hasNext ? page + 1 : null,
      items
    });
  }
  async function handleHardwareRpc(ctx) {
    if (ctx.method === "hardwareWrite") return handleHardwareWrite(ctx);
    if (ctx.method !== "hardwareRead") return null;
    const { state, activeAssets, staffMap, arg0 } = ctx;
    const p = arg0 && typeof arg0 === "object" ? arg0 : {};
    const view = typeof p.view === "string" ? p.view.trim() : "";
    const today = /* @__PURE__ */ new Date();
    const todayUtc = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    const asOf = parseAsOf(p.asOf, todayUtc);
    if (!asOf) return err(state.revision, 400, "INVALID_DATE", "Invalid asOf date.");
    if (asOf.getTime() > todayUtc.getTime()) {
      return err(state.revision, 400, "FUTURE_EVALUATION", "Evidence evaluations cannot be future dated.");
    }
    const hw = getHardwareState(state);
    const roles = getRoleCatalog(hw);
    const workloadPolicy = getWorkloadPolicy(hw, roles);
    switch (`hardwareRead:${view}`) {
      case "hardwareRead:config": {
        const titleMap = buildMappingView(state.staff, hw.titleMappings, "title", p.sourceId);
        const seniorMap = buildMappingView(state.staff, hw.seniorityMappings, "seniority", p.sourceId);
        return ok(state.revision, {
          view: "config",
          policy: hw.policies?.base || DEFAULT_POLICY,
          workloads: [],
          workloadPolicy,
          roleCatalog: roles,
          customRoles: roles.filter((r) => !r.builtIn),
          titleMappings: titleMap.mappings,
          seniorityMappings: seniorMap.mappings,
          workloadPolicyCapabilities: {
            customRoles: true,
            titleMappings: true,
            seniorityMappings: true,
            staffWorkloadMappings: true,
            roleArchival: true,
            hardDeleteRoles: false,
            automaticAssignment: false,
            deviceExceptions: false,
            modelNameRanking: false,
            timezone: "Asia/Ho_Chi_Minh",
            scheduling: "explicit_refresh_and_domain_writes"
          }
        });
      }
      case "hardwareRead:roleCatalog":
        return ok(state.revision, { view: "roleCatalog", roles });
      case "hardwareRead:titleMappings":
        return ok(state.revision, {
          view: "titleMappings",
          ...buildMappingView(state.staff, hw.titleMappings, "title", p.sourceId || "staff_directory")
        });
      case "hardwareRead:titleDepartmentMappings":
        return ok(state.revision, {
          view: "titleDepartmentMappings",
          ...buildMappingView(state.staff, hw.titleDepartmentMappings, "titleDepartment", p.sourceId || "staff_directory")
        });
      case "hardwareRead:workloadLevelPreset":
        return ok(state.revision, {
          view: "workloadLevelPreset",
          presets: Object.entries(SENIORITY_LABELS).map(([id2, label]) => ({ seniorityId: id2, label }))
        });
      case "hardwareRead:seniorityMappings":
        return ok(state.revision, {
          view: "seniorityMappings",
          ...buildMappingView(state.staff, hw.seniorityMappings, "seniority", p.sourceId || "staff_directory")
        });
      case "hardwareRead:staffWorkloadSuggestion": {
        const sid = typeof p.staffId === "string" ? p.staffId.trim() : "";
        const staff = staffMap.get(sid);
        if (!staff) return err(state.revision, 404, "STAFF_NOT_FOUND", "Staff member not found.");
        return ok(state.revision, {
          view: "staffWorkloadSuggestion",
          ...resolveStaffWorkload(state, staff, hw, p.sourceId || "staff_directory")
        });
      }
      case "hardwareRead:staffEffectiveWorkload": {
        const sid = typeof p.staffId === "string" ? p.staffId.trim() : "";
        const staff = staffMap.get(sid);
        if (!staff) return err(state.revision, 404, "STAFF_NOT_FOUND", "Staff member not found.");
        return ok(state.revision, {
          view: "staffEffectiveWorkload",
          ...resolveStaffWorkload(state, staff, hw, p.sourceId || "staff_directory")
        });
      }
      case "hardwareRead:workloadPreview": {
        const roleId = p.roleId ? String(p.roleId).trim() : "";
        const seniorityId = p.seniorityId ? String(p.seniorityId).trim() : "";
        const componentId = p.componentId ? String(p.componentId).trim() : "device";
        if (roleId && !roles.some((r) => r.roleId === roleId)) {
          return err(state.revision, 400, "ROLE_REFERENCE", "Unknown local role.");
        }
        if (seniorityId && (!roleId || !Object.hasOwn(SENIORITY_LABELS, seniorityId))) {
          return err(state.revision, 400, "SENIORITY_REFERENCE", "Unknown local seniority.");
        }
        if (componentId !== "device" && !BUILTIN_COMPONENTS.some((c) => c.componentId === componentId)) {
          return err(state.revision, 400, "COMPONENT_REFERENCE", "Unknown component.");
        }
        return ok(state.revision, {
          view: "workloadPreview",
          effectivePolicy: workloadPolicy.roles[roleId] || workloadPolicy.global || {},
          routineConfig: { intervalDays: 180, componentId },
          followupConfig: componentId !== "device" ? { intervalDays: 30, componentId } : null
        });
      }
      case "hardwareRead:asset": {
        const aid = typeof p.assetId === "string" ? p.assetId.trim() : "";
        const asset = findAssetCaseInsensitive(activeAssets, aid);
        if (!asset) return err(state.revision, 404, "ASSET_NOT_FOUND", "Asset not found.");
        const ev = evaluateAsset(state, asset, asOf, staffMap);
        const staff = asset.staffId ? staffMap.get(asset.staffId) : null;
        const hwPhysical = Array.isArray(hw.physicalConditions?.[asset.id]) ? hw.physicalConditions[asset.id] : [];
        const hwSpecs = Array.isArray(hw.deviceSpecifications?.[asset.id]) ? hw.deviceSpecifications[asset.id] : [];
        const hwWorkCtx = hw.workContexts?.[asset.id] || null;
        const hwJournal = Array.isArray(hw.journalEntries?.[asset.id]) ? hw.journalEntries[asset.id] : [];
        return ok(state.revision, {
          view: "asset",
          assetId: asset.id,
          assignmentStaffId: asset.staffId || "",
          evaluation: ev.evaluation,
          policy: hw.policies?.base || DEFAULT_POLICY,
          components: BUILTIN_COMPONENTS,
          journalCategories: JOURNAL_CATEGORIES,
          journalEntries: [...hwJournal, ...Array.isArray(asset.journal) ? asset.journal : []],
          physicalConditions: hwPhysical,
          workContext: hwWorkCtx || { roleId: ev.roleId, seniorityId: ev.seniorityId, notes: "" },
          effectiveWorkContext: {
            roleId: ev.roleId,
            seniorityId: ev.seniorityId,
            roleStatus: ev.roleId ? "resolved" : null
          },
          staffRole: staff ? { title: staff.title || "", seniority: staff.seniority || "", level: staff.level || "" } : null,
          assessments: ev.assessments,
          plans: [],
          upgrades: ev.upgrades,
          deviceSpecifications: hwSpecs,
          alerts: []
        });
      }
      case "hardwareRead:fleet": {
        const page = parsePage(p.page, 1, 1, 1e5);
        const pageSize = parsePage(p.pageSize, 20, 1, 200);
        if (page === null || pageSize === null) {
          return err(state.revision, 400, "INVALID_PAGE", "Use whole page numbers and sizes.");
        }
        const query = typeof p.search === "string" ? p.search.trim().toLowerCase() : "";
        const operationalAssets = activeAssets.filter((a) => !INACTIVE_FLEET_STATUSES.has(a.status));
        const all = operationalAssets.map((a) => evaluateAsset(state, a, asOf, staffMap));
        const filtered = query ? all.filter((d) => `${d.tag} ${d.site} ${d.category}`.toLowerCase().includes(query)) : all;
        const condCounts = /* @__PURE__ */ new Map();
        for (const d of all) {
          const st = d.condition || "unknown";
          condCounts.set(st, (condCounts.get(st) || 0) + 1);
        }
        if (!condCounts.has("unknown")) condCounts.set("unknown", 0);
        const summary = {
          fleetCount: all.length,
          assessed: all.filter((d) => d.evaluation.condition.state === "assessed").length,
          provisional: all.filter((d) => d.evaluation.condition.state === "provisional").length,
          insufficientData: all.filter((d) => d.evaluation.condition.state === "insufficient_data").length,
          condition: [...condCounts.entries()].map(([status, count]) => ({ status, count })),
          lifecycle: [],
          workload: [],
          componentsNeedingAttention: 0,
          staleComponents: 0,
          inactiveCount: activeAssets.filter((a) => INACTIVE_FLEET_STATUSES.has(a.status)).length
        };
        const skip = (page - 1) * pageSize;
        return ok(state.revision, {
          view: "fleet",
          total: filtered.length,
          page,
          pageSize,
          summary,
          items: filtered.slice(skip, skip + pageSize)
        });
      }
      case "hardwareRead:fleetOverview":
        return handleFleetReportView(ctx, "fleetOverview", p, asOf);
      case "hardwareRead:deviceChanges":
        return handleFleetReportView(ctx, "deviceChanges", p, asOf);
      case "hardwareRead:upgradeReporting":
        return handleFleetReportView(ctx, "upgradeReporting", p, asOf);
      case "hardwareRead:workloadReadiness":
        return handleFleetReportView(ctx, "workloadReadiness", p, asOf);
      case "hardwareRead:eolForecast":
        return handleFleetReportView(ctx, "eolForecast", p, asOf);
      case "hardwareRead:impactConfig": {
        const res = buildImpactView(hw, p, false);
        if (res.error) return err(state.revision, 400, res.error[0], res.error[1]);
        return ok(state.revision, { view: "impactConfig", ...res });
      }
      case "hardwareRead:impactPreview": {
        const res = buildImpactView(hw, p, true);
        if (res.error) return err(state.revision, 400, res.error[0], res.error[1]);
        return ok(state.revision, { view: "impactPreview", ...res });
      }
      case "hardwareRead:impactEstimate": {
        const res = evaluateImpactEstimate(state, hw, p, activeAssets, staffMap);
        if (res.status !== 200) return err(state.revision, res.status, res.code, res.message);
        return { status: 200, revision: state.revision, body: res.body };
      }
      case "hardwareRead:fleetUpgradePreview": {
        const aid = typeof p.assetId === "string" ? p.assetId.trim() : "";
        const asset = findAssetCaseInsensitive(state.assets, aid);
        if (!asset) return err(state.revision, 404, "ASSET_NOT_FOUND", "Asset not found.");
        if (asset.deletedAt || INACTIVE_FLEET_STATUSES.has(asset.status)) {
          return err(state.revision, 400, "ASSET_REFERENCE", "Inactive inventory is not eligible for prospective fleet upgrades.");
        }
        if (!FOCUSED_CATEGORIES.has(asset.category) || !COMPUTING_CATEGORIES.has(asset.category)) {
          return err(state.revision, 400, "ASSET_REFERENCE", "Computer specification upgrades are not applicable to this category.");
        }
        const ev = evaluateAsset(state, asset, asOf, staffMap);
        return ok(state.revision, {
          view: "fleetUpgradePreview",
          assetId: asset.id,
          asOf: isoDate(asOf),
          roleId: ev.roleId,
          seniorityId: ev.seniorityId,
          policyVersion: Number(hw.policies?.workload?.version || 0),
          specObservedOn: ev.specObservedOn,
          state: "unavailable",
          message: ev.roleId ? "Workload requirements or specification evidence are incomplete; verify them before proposing upgrades." : "No configured workload context.",
          items: []
        });
      }
      default:
        return err(state.revision, 400, "UNKNOWN_VIEW", "Unsupported hardware view.");
    }
  }
  var RESERVED_ROLE_IDS = /* @__PURE__ */ new Set([
    "global",
    "catalog",
    "inherit",
    "device",
    "seniority",
    "roles",
    "baseline",
    "components",
    "requirements",
    "review",
    "followup",
    "comparators",
    "senioritylabels",
    "constructor",
    "prototype",
    "keys",
    "values",
    "count",
    "length",
    "item"
  ]);
  var BUILTIN_ROLE_IDS = /* @__PURE__ */ new Set(["ad", "designer", "retoucher", "3d_designer", "ugc", "qa_traffic", "admin_team"]);
  var INVALID_DEPT_KEYS = /* @__PURE__ */ new Set([
    "#value!",
    "#n/a",
    "#ref!",
    "#div/0!",
    "#name?",
    "#num!",
    "#null!",
    "unknown",
    "n/a",
    "-"
  ]);
  var COMPONENT_ALIASES = {
    ssd: "storage",
    hdd: "storage",
    "hard drive": "storage",
    disk: "storage",
    "solid state drive": "storage",
    ram: "memory",
    processor: "cpu",
    "graphics card": "gpu",
    graphics: "gpu"
  };
  function normalizeKeyText(val, max = 200) {
    if (typeof val !== "string") return null;
    const trimmed = val.trim();
    if (!trimmed || trimmed.length > max) return null;
    return trimmed.replace(/\s+/g, " ").toLowerCase();
  }
  function reqText(val, max = 2e3) {
    if (typeof val !== "string") return null;
    const t = val.trim();
    if (!t || t.length > max) return null;
    return t;
  }
  function optText(val, max = 2e3) {
    if (val === void 0 || val === null) return "";
    if (typeof val !== "string") return null;
    const t = val.trim();
    if (t.length > max) return null;
    return t;
  }
  function resolveComponentId(rawComp, rawCompName) {
    const c = typeof rawComp === "string" && rawComp.trim() ? rawComp.trim().toLowerCase() : typeof rawCompName === "string" && rawCompName.trim() ? rawCompName.trim().toLowerCase() : "";
    if (!c) return null;
    if (BUILTIN_COMPONENTS.some((b) => b.componentId === c)) return c;
    return COMPONENT_ALIASES[c] || null;
  }
  function validateEvidenceList(ev) {
    if (!Array.isArray(ev) || ev.length < 1 || ev.length > 20) return null;
    const out = [];
    for (const item of ev) {
      const s = reqText(item, 500);
      if (!s) return null;
      out.push(s);
    }
    return out;
  }
  function upsertRoleCatalogAndPolicy(nextHw, roleList, policyObj) {
    nextHw.roles = roleList;
    if (!nextHw.policies || typeof nextHw.policies !== "object") nextHw.policies = {};
    nextHw.policies.workload = policyObj;
  }
  function validateUniqueRoleLabel(roles, label, excludeRoleId = null) {
    const key = normalizeKeyText(label, 100);
    if (!key) return false;
    return !roles.some((r) => r.roleId !== excludeRoleId && normalizeKeyText(r.label, 100) === key);
  }
  function applyMappingEntry(mapObj, key, kind, p, roles) {
    const action = p?.action;
    if (action !== "set" && action !== "remove") {
      return { error: [400, "INVALID_MAPPING", "Use set or remove; removal is a versioned tombstone."] };
    }
    const reason = reqText(p.reason, 2e3);
    if (!reason) return { error: [400, "REQUIRED_FIELD", "Reason is required."] };
    const targetField = kind === "seniority" ? "seniorityId" : "roleId";
    let target = "";
    if (action === "set") {
      if (kind === "seniority") {
        target = reqText(p.seniorityId, 100) || "";
        if (!Object.hasOwn(SENIORITY_LABELS, target)) {
          return { error: [400, "SENIORITY_REFERENCE", "Choose an approved planning seniority."] };
        }
      } else {
        target = reqText(p.roleId, 100) || "";
        const role = roles.find((r) => r.roleId === target);
        if (!role) return { error: [400, "ROLE_REFERENCE", "Select an existing workload role."] };
        if (role.archived) return { error: [400, "ROLE_ARCHIVED", "Reactivate the role before creating a new reference."] };
      }
    } else if (p[targetField] !== void 0 && p[targetField] !== null && p[targetField] !== "") {
      return { error: [400, "INVALID_MAPPING", "Remove does not accept a replacement target."] };
    }
    const prev = mapObj[key] || null;
    if (action === "remove" && (!prev || prev.status === "removed") || action === "set" && prev?.status === "active" && prev[targetField] === target) {
      return { unchanged: true, record: prev };
    }
    const record = {
      eventId: `HWStaffMap-${randomUUID().slice(0, 8)}`,
      sourceId: typeof p.sourceId === "string" && p.sourceId.trim() ? p.sourceId.trim() : "staff_directory",
      sourceKey: key,
      version: Number(prev?.version || 0) + 1,
      status: action === "set" ? "active" : "removed",
      reason,
      [targetField]: target,
      ...kind === "titleDepartment" ? { rawTitle: reqText(p.rawTitle, 200), rawDepartment: reqText(p.rawDepartment, 200) } : {},
      ...kind === "title" ? { rawTitle: reqText(p.rawTitle, 200) } : {},
      ...kind === "seniority" ? { rawSeniority: reqText(p.rawSeniority, 200) } : {},
      recordedAtUtc: (/* @__PURE__ */ new Date()).toISOString()
    };
    mapObj[key] = record;
    return { unchanged: false, record };
  }
  async function handleHardwareWrite(ctx) {
    const { store: store2, state, staffMap, activeAssets, arg0, expectedRevision } = ctx;
    const req = arg0 && typeof arg0 === "object" && !Array.isArray(arg0) ? arg0 : null;
    if (!req) return err(state.revision, 400, "INVALID_SCHEMA", "Hardware write request object is required.");
    const command = reqText(req.command, 100);
    if (!command) return err(state.revision, 400, "INVALID_SCHEMA", "Command is required.");
    const payload = req.payload && typeof req.payload === "object" && !Array.isArray(req.payload) ? req.payload : null;
    if (!payload) return err(state.revision, 400, "INVALID_SCHEMA", "Payload object is required.");
    const requestId = reqText(req.requestId, 100);
    if (!requestId) return err(state.revision, 400, "INVALID_SCHEMA", "requestId is required.");
    const digest = createHash("sha256").update(JSON.stringify({ command, payload })).digest("base64");
    const hw = getHardwareState(state);
    const prior = hw.requests.find((r) => r && r.requestId === requestId);
    if (prior) {
      if (prior.digest !== digest) {
        return err(state.revision, 409, "REQUEST_ID_REUSE", "Request ID was used for a different command.");
      }
      return {
        status: 200,
        revision: state.revision,
        body: { success: true, duplicate: true, result: prior.result, dbRevision: state.revision }
      };
    }
    if (req.expectedRevision !== void 0 && req.expectedRevision !== null) {
      const expected = Number(req.expectedRevision);
      if (!Number.isInteger(expected) || expected < 1 || expected !== state.revision) {
        return err(state.revision, 409, "REVISION_CONFLICT", "Database changed. Reload before submitting again.");
      }
    }
    const today = /* @__PURE__ */ new Date();
    const todayUtc = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    const nextHw = structuredClone(hw);
    const roles = getRoleCatalog(nextHw);
    const workloadPolicy = getWorkloadPolicy(nextHw, roles);
    let result = null;
    let entityId = null;
    let assetJournalAppend = null;
    switch (`hardwareWrite:${command}`) {
      case "hardwareWrite:createRole": {
        const roleId = reqText(payload.roleId, 64);
        const label = reqText(payload.label, 100);
        const reason = reqText(payload.reason, 2e3);
        if (!roleId || !label || !reason) return err(state.revision, 400, "INVALID_SCHEMA", "roleId, label, and reason are required.");
        if (!/^[a-z0-9][a-z0-9_]{0,63}$/.test(roleId) || RESERVED_ROLE_IDS.has(roleId)) {
          return err(state.revision, 400, "ROLE_ID_RESERVED", "Use a nonreserved lowercase role ID with letters, digits and underscores.");
        }
        if (roles.some((r) => r.roleId === roleId)) {
          return err(state.revision, 409, "ROLE_ID_CONFLICT", "The role ID already exists; archived IDs cannot be reused.");
        }
        if (roles.length >= 107) return err(state.revision, 400, "ROLE_LIMIT", "At most 100 custom roles are supported.");
        if (!validateUniqueRoleLabel(roles, label)) {
          return err(state.revision, 409, "ROLE_LABEL_CONFLICT", "Role display labels must be distinct, including archived roles.");
        }
        const newRole = { roleId, label, builtIn: false, archived: false };
        roles.push(newRole);
        workloadPolicy.version = Number(workloadPolicy.version || 0) + 1;
        workloadPolicy.roles[roleId] = { label, archived: false, baseline: {}, seniorities: {} };
        upsertRoleCatalogAndPolicy(nextHw, roles, workloadPolicy);
        result = { policy: workloadPolicy, role: newRole, unchanged: false };
        break;
      }
      case "hardwareWrite:updateRoleLabel": {
        const roleId = reqText(payload.roleId, 64);
        const label = reqText(payload.label, 100);
        const reason = reqText(payload.reason, 2e3);
        if (!roleId || !label || !reason) return err(state.revision, 400, "INVALID_SCHEMA", "roleId, label, and reason are required.");
        const role = roles.find((r) => r.roleId === roleId);
        if (!role) return err(state.revision, 400, "ROLE_REFERENCE", "Unknown workload role.");
        if (!validateUniqueRoleLabel(roles, label, roleId)) {
          return err(state.revision, 409, "ROLE_LABEL_CONFLICT", "Role display labels must be distinct, including archived roles.");
        }
        if (role.label === label) {
          result = { policy: workloadPolicy, role, unchanged: true };
          break;
        }
        role.label = label;
        workloadPolicy.version = Number(workloadPolicy.version || 0) + 1;
        if (workloadPolicy.roles[roleId]) workloadPolicy.roles[roleId].label = label;
        upsertRoleCatalogAndPolicy(nextHw, roles, workloadPolicy);
        result = { policy: workloadPolicy, role, unchanged: false };
        break;
      }
      case "hardwareWrite:archiveRole": {
        const roleId = reqText(payload.roleId, 64);
        const reason = reqText(payload.reason, 2e3);
        if (!roleId || !reason) return err(state.revision, 400, "INVALID_SCHEMA", "roleId and reason are required.");
        if (BUILTIN_ROLE_IDS.has(roleId)) return err(state.revision, 400, "BUILTIN_ROLE_IMMUTABLE", "Built-in roles cannot be archived.");
        const role = roles.find((r) => r.roleId === roleId);
        if (!role) return err(state.revision, 400, "ROLE_REFERENCE", "Unknown workload role.");
        if (role.archived) {
          result = { policy: workloadPolicy, role, unchanged: true };
          break;
        }
        role.archived = true;
        workloadPolicy.version = Number(workloadPolicy.version || 0) + 1;
        if (workloadPolicy.roles[roleId]) workloadPolicy.roles[roleId].archived = true;
        upsertRoleCatalogAndPolicy(nextHw, roles, workloadPolicy);
        result = { policy: workloadPolicy, role, unchanged: false };
        break;
      }
      case "hardwareWrite:reactivateRole": {
        const roleId = reqText(payload.roleId, 64);
        const reason = reqText(payload.reason, 2e3);
        if (!roleId || !reason) return err(state.revision, 400, "INVALID_SCHEMA", "roleId and reason are required.");
        const role = roles.find((r) => r.roleId === roleId);
        if (!role) return err(state.revision, 400, "ROLE_REFERENCE", "Unknown workload role.");
        if (!role.archived) {
          result = { policy: workloadPolicy, role, unchanged: true };
          break;
        }
        role.archived = false;
        workloadPolicy.version = Number(workloadPolicy.version || 0) + 1;
        if (workloadPolicy.roles[roleId]) workloadPolicy.roles[roleId].archived = false;
        upsertRoleCatalogAndPolicy(nextHw, roles, workloadPolicy);
        result = { policy: workloadPolicy, role, unchanged: false };
        break;
      }
      case "hardwareWrite:initializeWorkloadLevels": {
        const reason = reqText(payload.reason, 2e3);
        if (!reason) return err(state.revision, 400, "INVALID_SCHEMA", "reason is required.");
        const presets = [
          { roleId: "level_1", label: "Level 1" },
          { roleId: "level_2", label: "Level 2" },
          { roleId: "level_3", label: "Level 3" },
          { roleId: "3d_designer", label: "3D" }
        ];
        let added = 0;
        for (const def of presets) {
          if (roles.some((r) => r.roleId === def.roleId)) continue;
          if (roles.length >= 107) return err(state.revision, 400, "ROLE_LIMIT", "Workload role catalog is full.");
          roles.push({ roleId: def.roleId, label: def.label, builtIn: false, archived: false });
          workloadPolicy.roles[def.roleId] = { label: def.label, archived: false, baseline: {}, seniorities: {} };
          added += 1;
        }
        if (added > 0) workloadPolicy.version = Number(workloadPolicy.version || 0) + 1;
        upsertRoleCatalogAndPolicy(nextHw, roles, workloadPolicy);
        result = { policy: workloadPolicy, unchanged: added === 0, addedCount: added };
        break;
      }
      case "hardwareWrite:workloadPolicy": {
        const scope = reqText(payload.scope, 32);
        const reason = reqText(payload.reason, 2e3);
        const patch = payload.patch && typeof payload.patch === "object" && !Array.isArray(payload.patch) ? payload.patch : null;
        if (!scope || !reason || !patch) return err(state.revision, 400, "INVALID_WORKLOAD_POLICY", "scope, patch, and reason are required.");
        if (!["global", "role", "seniority", "catalog"].includes(scope)) {
          return err(state.revision, 400, "INVALID_WORKLOAD_POLICY", "Unknown policy scope.");
        }
        const roleId = optText(payload.roleId, 100);
        const seniorityId = optText(payload.seniorityId, 100);
        if (scope === "role" || scope === "seniority") {
          const role = roles.find((r) => r.roleId === roleId);
          if (!role) return err(state.revision, 400, "ROLE_REFERENCE", "Select a canonical role ID.");
          if (role.archived) return err(state.revision, 400, "ROLE_ARCHIVED", "Reactivate the role before changing its policies.");
          if (scope === "role" && seniorityId) return err(state.revision, 400, "INVALID_WORKLOAD_POLICY", "Use seniority scope for a seniority selector.");
          if (scope === "seniority" && !Object.hasOwn(SENIORITY_LABELS, seniorityId)) {
            return err(state.revision, 400, "SENIORITY_REFERENCE", "Select a canonical seniority ID.");
          }
        } else if (roleId || seniorityId) {
          return err(state.revision, 400, "INVALID_WORKLOAD_POLICY", "Role selectors do not belong to this scope.");
        }
        if (scope === "global") {
          workloadPolicy.global = { ...workloadPolicy.global || {}, ...patch };
        } else if (scope === "role") {
          workloadPolicy.roles[roleId].baseline = { ...workloadPolicy.roles[roleId].baseline || {}, ...patch };
        } else if (scope === "seniority") {
          if (!workloadPolicy.roles[roleId].seniorities) workloadPolicy.roles[roleId].seniorities = {};
          workloadPolicy.roles[roleId].seniorities[seniorityId] = {
            ...workloadPolicy.roles[roleId].seniorities[seniorityId] || {},
            ...patch
          };
        } else if (scope === "catalog") {
          if (patch.roleLabels && typeof patch.roleLabels === "object") {
            for (const [id2, lbl] of Object.entries(patch.roleLabels)) {
              const role = roles.find((r) => r.roleId === id2);
              if (!role) return err(state.revision, 400, "ROLE_REFERENCE", "Unknown role ID.");
              const cleanLbl = reqText(lbl, 100);
              if (!cleanLbl) return err(state.revision, 400, "INVALID_SCHEMA", "Invalid role label.");
              role.label = cleanLbl;
              if (workloadPolicy.roles[id2]) workloadPolicy.roles[id2].label = cleanLbl;
            }
          }
        }
        workloadPolicy.version = Number(workloadPolicy.version || 0) + 1;
        upsertRoleCatalogAndPolicy(nextHw, roles, workloadPolicy);
        result = { policy: workloadPolicy, unchanged: false };
        break;
      }
      case "hardwareWrite:policy": {
        const prevBase = nextHw.policies?.base || DEFAULT_POLICY;
        const freshDays = payload.freshDays !== void 0 ? Number(payload.freshDays) : prevBase.freshDays;
        if (!Number.isFinite(freshDays) || freshDays < 1 || freshDays > 3650) {
          return err(state.revision, 400, "INVALID_POLICY", "freshDays must be between 1 and 3650.");
        }
        const serviceLifeEstimatePercent = payload.serviceLifeEstimatePercent !== void 0 ? Number(payload.serviceLifeEstimatePercent) : prevBase.serviceLifeEstimatePercent;
        if (serviceLifeEstimatePercent !== void 0 && (!Number.isFinite(serviceLifeEstimatePercent) || serviceLifeEstimatePercent < 0 || serviceLifeEstimatePercent > 100)) {
          return err(state.revision, 400, "INVALID_POLICY", "serviceLifeEstimatePercent must be 0-100.");
        }
        const nextBase = {
          ...structuredClone(prevBase),
          ...structuredClone(payload),
          freshDays,
          serviceLifeEstimatePercent,
          version: Number(prevBase.version || 1) + 1
        };
        nextHw.policies.base = nextBase;
        result = { eventId: `HWP-${randomUUID().slice(0, 8)}`, version: nextBase.version, policy: nextBase };
        break;
      }
      case "hardwareWrite:impactPolicy": {
        const scope = reqText(payload.scope, 32);
        const reason = reqText(payload.reason, 500);
        const patch = payload.patch && typeof payload.patch === "object" && !Array.isArray(payload.patch) ? payload.patch : null;
        if (!scope || !reason || !patch) return err(state.revision, 400, "INVALID_SCHEMA", "scope, patch, and reason are required.");
        const keys = Object.keys(patch);
        if (keys.length < 1 || keys.length > 220) return err(state.revision, 400, "INVALID_SCHEMA", "Submit 1-220 impact fields.");
        if (!["global", "role", "seniority"].includes(scope)) {
          return err(state.revision, 400, "INVALID_SCHEMA", "Scope and selectors must agree.");
        }
        const roleId = payload.roleId ? reqText(payload.roleId, 100) : null;
        const seniorityId = payload.seniorityId ? reqText(payload.seniorityId, 100) : null;
        if (scope !== "global" !== Boolean(roleId) || scope === "seniority" !== Boolean(seniorityId)) {
          return err(state.revision, 400, "INVALID_SCHEMA", "Scope and selectors must agree.");
        }
        if (roleId) {
          const role = roles.find((r) => r.roleId === roleId);
          if (!role) return err(state.revision, 400, "ROLE_REFERENCE", "Unknown canonical role.");
          if (role.archived) return err(state.revision, 400, "ROLE_ARCHIVED", "Archived scopes are read-only.");
        }
        if (seniorityId && !Object.hasOwn(SENIORITY_LABELS, seniorityId)) {
          return err(state.revision, 400, "SENIORITY_REFERENCE", "Unknown canonical seniority.");
        }
        if (!nextHw.policies.impact || typeof nextHw.policies.impact !== "object") nextHw.policies.impact = {};
        const scopeKey = impactScopeKey(scope, roleId, seniorityId);
        const own = { ...nextHw.policies.impact[scopeKey] || {} };
        for (const k of keys) {
          if (patch[k] === "inherit") delete own[k];
          else own[k] = patch[k];
        }
        const nextVersion = Number(nextHw.policies.impact.version || 0) + 1;
        nextHw.policies.impact.version = nextVersion;
        nextHw.policies.impact[scopeKey] = own;
        result = { policyVersion: nextVersion, scope, roleId, seniorityId };
        break;
      }
      case "hardwareWrite:titleMapping": {
        const key = normalizeKeyText(payload.rawTitle, 200);
        if (!key) return err(state.revision, 400, "REQUIRED_FIELD", "rawTitle is required.");
        const res = applyMappingEntry(nextHw.titleMappings, key, "title", payload, roles);
        if (res.error) return err(state.revision, res.error[0], res.error[1], res.error[2]);
        result = res;
        break;
      }
      case "hardwareWrite:seniorityMapping": {
        const key = normalizeKeyText(payload.rawSeniority, 200);
        if (!key) return err(state.revision, 400, "REQUIRED_FIELD", "rawSeniority is required.");
        const res = applyMappingEntry(nextHw.seniorityMappings, key, "seniority", payload, roles);
        if (res.error) return err(state.revision, res.error[0], res.error[1], res.error[2]);
        result = res;
        break;
      }
      case "hardwareWrite:titleDepartmentMapping": {
        const tKey = normalizeKeyText(payload.rawTitle, 200);
        const dKey = normalizeKeyText(payload.rawDepartment, 200);
        if (!tKey || !dKey) return err(state.revision, 400, "REQUIRED_FIELD", "rawTitle and rawDepartment are required.");
        if (INVALID_DEPT_KEYS.has(dKey)) {
          return err(state.revision, 400, "DEPARTMENT_REFERENCE", "Correct the source department before mapping this title.");
        }
        const pairKey = titleDeptPairKey(tKey, dKey);
        const res = applyMappingEntry(nextHw.titleDepartmentMappings, pairKey, "titleDepartment", payload, roles);
        if (res.error) return err(state.revision, res.error[0], res.error[1], res.error[2]);
        result = res;
        break;
      }
      case "hardwareWrite:titleDepartmentMappingBatch": {
        const reason = reqText(payload.reason, 2e3);
        if (!reason || !Array.isArray(payload.mappings) || payload.mappings.length < 1 || payload.mappings.length > 250) {
          return err(state.revision, 400, "INVALID_MAPPING", "Provide 1-250 reviewed mapping changes.");
        }
        const seen = /* @__PURE__ */ new Set();
        const results = [];
        let changedCount = 0;
        let unchangedCount = 0;
        for (const row of payload.mappings) {
          const tKey = normalizeKeyText(row?.rawTitle, 200);
          const dKey = normalizeKeyText(row?.rawDepartment, 200);
          if (!tKey || !dKey) return err(state.revision, 400, "INVALID_MAPPING", "Each row requires rawTitle and rawDepartment.");
          if (INVALID_DEPT_KEYS.has(dKey)) {
            return err(state.revision, 400, "DEPARTMENT_REFERENCE", "Correct the source department before mapping this title.");
          }
          const pairKey = titleDeptPairKey(tKey, dKey);
          if (seen.has(pairKey)) {
            return err(state.revision, 409, "MAPPING_IDENTITY", "A title and department pair occurs more than once in the batch.");
          }
          seen.add(pairKey);
          const res = applyMappingEntry(
            nextHw.titleDepartmentMappings,
            pairKey,
            "titleDepartment",
            { ...row, sourceId: payload.sourceId, reason },
            roles
          );
          if (res.error) return err(state.revision, res.error[0], res.error[1], res.error[2]);
          results.push(res);
          if (res.unchanged) unchangedCount += 1;
          else changedCount += 1;
        }
        result = { results, changedCount, unchangedCount };
        break;
      }
      case "hardwareWrite:staffWorkloadMapping": {
        const staffId = reqText(payload.staffId, 100);
        const reason = reqText(payload.reason, 2e3);
        if (!staffId || !reason) return err(state.revision, 400, "INVALID_SCHEMA", "staffId and reason are required.");
        const staff = staffMap.get(staffId);
        if (!staff) return err(state.revision, 404, "STAFF_NOT_FOUND", "Staff member not found.");
        const roleId = optText(payload.roleId, 100);
        const seniorityId = optText(payload.seniorityId, 100);
        if (roleId) {
          const role = roles.find((r) => r.roleId === roleId);
          if (!role) return err(state.revision, 400, "ROLE_REFERENCE", "Select an existing workload role.");
          if (role.archived) return err(state.revision, 400, "ROLE_ARCHIVED", "Reactivate the role before creating a new reference.");
        }
        if (seniorityId && !Object.hasOwn(SENIORITY_LABELS, seniorityId)) {
          return err(state.revision, 400, "SENIORITY_REFERENCE", "Unknown planning seniority.");
        }
        const prev = nextHw.staffMappings[staff.id] || null;
        if (prev && prev.roleId === roleId && prev.seniorityId === seniorityId) {
          result = { unchanged: true, record: prev };
          break;
        }
        const record = {
          eventId: `HWStaffPlan-${randomUUID().slice(0, 8)}`,
          staffId: staff.id,
          roleId,
          seniorityId,
          version: Number(prev?.version || 0) + 1,
          reason,
          recordedAtUtc: (/* @__PURE__ */ new Date()).toISOString()
        };
        nextHw.staffMappings[staff.id] = record;
        entityId = staff.id;
        result = { unchanged: false, record };
        break;
      }
      case "hardwareWrite:workContext": {
        const aid = reqText(payload.assetId, 100);
        const notes = optText(payload.notes, 4e3);
        if (!aid || notes === null) return err(state.revision, 400, "INVALID_SCHEMA", "assetId and valid notes are required.");
        const asset = findAssetCaseInsensitive(activeAssets, aid);
        if (!asset) return err(state.revision, 404, "ASSET_NOT_FOUND", "Asset not found.");
        if (payload.expectedStaffId !== void 0 && String(payload.expectedStaffId || "") !== String(asset.staffId || "")) {
          return err(state.revision, 409, "ASSIGNMENT_CONFLICT", "Assignment changed; reload before saving this employee context.");
        }
        const roleId = optText(payload.roleId, 100);
        const seniorityId = optText(payload.seniorityId, 100);
        if (roleId && !roles.some((r) => r.roleId === roleId)) {
          return err(state.revision, 400, "ROLE_REFERENCE", "Select a canonical local role ID.");
        }
        if (seniorityId && (!roleId || !Object.hasOwn(SENIORITY_LABELS, seniorityId))) {
          return err(state.revision, 400, "SENIORITY_REFERENCE", "Select a canonical seniority with a local role.");
        }
        const record = {
          eventId: `HWContext-${randomUUID().slice(0, 8)}`,
          assetId: asset.id,
          staffId: asset.staffId || "",
          profileId: optText(payload.profileId, 100),
          roleId,
          seniorityId,
          notes,
          jobFunction: optText(payload.jobFunction, 100),
          seniority: optText(payload.seniority, 100),
          customTitle: optText(payload.customTitle, 200),
          recordedAtUtc: (/* @__PURE__ */ new Date()).toISOString()
        };
        nextHw.workContexts[asset.id] = record;
        entityId = asset.id;
        result = record;
        break;
      }
      case "hardwareWrite:assessment": {
        const aid = reqText(payload.assetId, 100);
        const asset = findAssetCaseInsensitive(activeAssets, aid);
        if (!asset) return err(state.revision, 404, "ASSET_NOT_FOUND", "Asset not found.");
        const component = resolveComponentId(payload.component, payload.componentName);
        if (!component) return err(state.revision, 400, "COMPONENT_REFERENCE", "Valid component is required.");
        const method = reqText(payload.method, 100);
        const metric = reqText(payload.metric, 100);
        const units = reqText(payload.units, 100);
        const source = reqText(payload.source, 200);
        const evidence = validateEvidenceList(payload.evidence);
        const assessedDate = parseAsOf(payload.assessedOn, null);
        if (!method || !metric || !units || !source || !evidence || !assessedDate) {
          return err(state.revision, 400, "INVALID_SCHEMA", "assessment requires valid component, method, metric, units, assessedOn, source, and evidence.");
        }
        if (assessedDate.getTime() > todayUtc.getTime()) {
          return err(state.revision, 400, "FUTURE_EVIDENCE", "Assessment date cannot be in the future.");
        }
        const numScore = Number(payload.rawValue);
        const score = Number.isFinite(numScore) && numScore >= 0 && numScore <= 100 ? numScore : null;
        const record = {
          eventId: `HWAssess-${randomUUID().slice(0, 8)}`,
          assetId: asset.id,
          component,
          method,
          metric,
          units,
          rawValue: payload.rawValue,
          score,
          status: score === null ? "unknown" : score >= 75 ? "healthy" : score >= 45 ? "degraded" : "critical",
          assessedOn: isoDate(assessedDate),
          source,
          evidence,
          notes: optText(payload.notes, 2e3),
          recordedAtUtc: (/* @__PURE__ */ new Date()).toISOString()
        };
        if (!Array.isArray(nextHw.assessments[asset.id])) nextHw.assessments[asset.id] = [];
        nextHw.assessments[asset.id].push(record);
        entityId = asset.id;
        result = record;
        break;
      }
      case "hardwareWrite:physicalCondition": {
        const aid = reqText(payload.assetId, 100);
        const asset = findAssetCaseInsensitive(activeAssets, aid);
        if (!asset) return err(state.revision, 404, "ASSET_NOT_FOUND", "Asset not found.");
        const assessedDate = parseAsOf(payload.assessedOn, null);
        const source = reqText(payload.source, 200);
        const evidence = validateEvidenceList(payload.evidence);
        if (!assessedDate || !source || !evidence) {
          return err(state.revision, 400, "EVIDENCE_REQUIRED", "Provide valid assessedOn, source, and 1-20 inspection references.");
        }
        if (assessedDate.getTime() > todayUtc.getTime()) {
          return err(state.revision, 400, "FUTURE_EVIDENCE", "Assessment date cannot be in the future.");
        }
        const score = payload.score === null || payload.score === void 0 ? null : Number(payload.score);
        if (score !== null && (!Number.isFinite(score) || score < 0 || score > 100)) {
          return err(state.revision, 400, "INVALID_SCORE", "Physical condition score must be 0-100 or null.");
        }
        const record = {
          eventId: `HWPhysical-${randomUUID().slice(0, 8)}`,
          assetId: asset.id,
          score,
          method: "manual",
          assessedOn: isoDate(assessedDate),
          source,
          evidence,
          notes: optText(payload.notes, 2e3),
          recordedAtUtc: (/* @__PURE__ */ new Date()).toISOString()
        };
        if (!Array.isArray(nextHw.physicalConditions[asset.id])) nextHw.physicalConditions[asset.id] = [];
        nextHw.physicalConditions[asset.id].push(record);
        entityId = asset.id;
        result = record;
        break;
      }
      case "hardwareWrite:deviceSpecifications": {
        const aid = reqText(payload.assetId, 100);
        const asset = findAssetCaseInsensitive(activeAssets, aid);
        if (!asset) return err(state.revision, 404, "ASSET_NOT_FOUND", "Asset not found.");
        const obsDate = parseAsOf(payload.observedOn, null);
        const source = reqText(payload.source, 200);
        const evidence = validateEvidenceList(payload.evidence);
        const specs = payload.specifications && typeof payload.specifications === "object" && !Array.isArray(payload.specifications) ? payload.specifications : null;
        if (!obsDate || !source || !evidence || !specs) {
          return err(state.revision, 400, "INVALID_SCHEMA", "specifications, observedOn, source, and evidence are required.");
        }
        if (obsDate.getTime() > todayUtc.getTime()) {
          return err(state.revision, 400, "FUTURE_EVIDENCE", "Specification observation cannot be future dated.");
        }
        const record = {
          eventId: `HWSpecs-${randomUUID().slice(0, 8)}`,
          assetId: asset.id,
          specifications: structuredClone(specs),
          observedOn: isoDate(obsDate),
          source,
          evidence,
          recordedAtUtc: (/* @__PURE__ */ new Date()).toISOString()
        };
        if (!Array.isArray(nextHw.deviceSpecifications[asset.id])) nextHw.deviceSpecifications[asset.id] = [];
        nextHw.deviceSpecifications[asset.id].push(record);
        entityId = asset.id;
        result = record;
        break;
      }
      case "hardwareWrite:upgrade": {
        const aid = reqText(payload.assetId, 100);
        const asset = findAssetCaseInsensitive(activeAssets, aid);
        if (!asset) return err(state.revision, 404, "ASSET_NOT_FOUND", "Asset not found.");
        const component = resolveComponentId(payload.component, payload.componentName);
        if (!component) return err(state.revision, 400, "NOT_UPGRADABLE", "A valid applicable component is required for historical upgrades.");
        const upgDate = parseAsOf(payload.upgradedOn, null);
        const previous = reqText(payload.previous, 1e3);
        const nextVal = reqText(payload.next, 1e3);
        const reason = reqText(payload.reason, 2e3);
        const source = reqText(payload.source, 200);
        const evidence = validateEvidenceList(payload.evidence);
        if (!upgDate || !previous || !nextVal || !reason || !source || !evidence) {
          return err(state.revision, 400, "INVALID_SCHEMA", "upgrade requires component, upgradedOn, previous, next, reason, source, and evidence.");
        }
        if (upgDate.getTime() > todayUtc.getTime()) {
          return err(state.revision, 400, "FUTURE_UPGRADE", "Upgrade history cannot be future dated.");
        }
        const upgDateStr = isoDate(upgDate);
        const existingUpgrades = Array.isArray(nextHw.upgrades[asset.id]) ? nextHw.upgrades[asset.id] : [];
        if (existingUpgrades.some((u) => u.component === component && u.upgradedOn === upgDateStr && u.source === source && u.next === nextVal)) {
          return err(state.revision, 409, "DUPLICATE_UPGRADE", "Equivalent upgrade event already exists.");
        }
        const eventId = `HUpgrade-${randomUUID().slice(0, 8)}`;
        const record = {
          eventId,
          assetId: asset.id,
          component,
          upgradedOn: upgDateStr,
          previous,
          next: nextVal,
          reason,
          notes: optText(payload.notes, 2e3),
          source,
          operatorLabel: optText(payload.operatorLabel, 100),
          evidence,
          recordState: "completed",
          followupStatus: "none",
          recordedAtUtc: (/* @__PURE__ */ new Date()).toISOString()
        };
        nextHw.upgrades[asset.id] = [record, ...existingUpgrades];
        entityId = asset.id;
        assetJournalAppend = {
          assetId: asset.id,
          entry: {
            id: eventId,
            at: (/* @__PURE__ */ new Date()).toISOString(),
            kind: "upgrade",
            type: "Upgrade",
            text: `${component} upgrade (${previous} -> ${nextVal})`,
            previousSpec: previous,
            newSpec: nextVal,
            reason
          }
        };
        result = record;
        break;
      }
      case "hardwareWrite:journalEntry": {
        const aid = reqText(payload.assetId, 100);
        const asset = findAssetCaseInsensitive(activeAssets, aid);
        if (!asset) return err(state.revision, 404, "ASSET_NOT_FOUND", "Asset not found.");
        const occDate = parseAsOf(payload.occurredOn, null);
        const text = reqText(payload.text, 4e3);
        const source = reqText(payload.source, 200);
        const categoryId = reqText(payload.categoryId || "custom", 100);
        if (!occDate || !text || !source || !categoryId) {
          return err(state.revision, 400, "INVALID_SCHEMA", "journalEntry requires assetId, categoryId, occurredOn, text, and source.");
        }
        if (occDate.getTime() > todayUtc.getTime()) {
          return err(state.revision, 400, "FUTURE_EVIDENCE", "Journal date cannot be in the future.");
        }
        const record = {
          eventId: `HWJournal-${randomUUID().slice(0, 8)}`,
          assetId: asset.id,
          categoryId,
          categoryLabel: categoryId,
          occurredOn: isoDate(occDate),
          text,
          source,
          recordedAtUtc: (/* @__PURE__ */ new Date()).toISOString()
        };
        if (!Array.isArray(nextHw.journalEntries[asset.id])) nextHw.journalEntries[asset.id] = [];
        nextHw.journalEntries[asset.id].push(record);
        entityId = asset.id;
        result = record;
        break;
      }
      default:
        return err(state.revision, 400, "UNKNOWN_COMMAND", "Unsupported hardware command.");
    }
    nextHw.requests.unshift({ requestId, digest, result, atUtc: (/* @__PURE__ */ new Date()).toISOString() });
    nextHw.requests = nextHw.requests.slice(0, 128);
    const expectedRev = req.expectedRevision !== void 0 && req.expectedRevision !== null ? Number(req.expectedRevision) : expectedRevision;
    const out = await store2.mutate({
      requestId: randomUUID(),
      expectedRevision: expectedRev,
      command: {
        type: "hardware.apply",
        data: {
          hardware: nextHw,
          label: `hardwareWrite:${command}`,
          entityId,
          assetJournalAppend
        }
      }
    });
    return {
      status: 200,
      revision: out.state.revision,
      body: {
        success: true,
        duplicate: false,
        result,
        dbRevision: out.state.revision
      }
    };
  }

  // src/lib/rpc/dispatcher.mjs
  var RETIRED_TIGER_RPCS = /* @__PURE__ */ new Set([
    "tigerListQueue",
    "tigerAddItem",
    "tigerImportPreview",
    "tigerImportCommit",
    "tigerGetImportDraft",
    "tigerSaveImportDraft",
    "tigerImportCommitDraft",
    "tigerListImportBatches",
    "tigerTickField",
    "tigerClaimItem",
    "tigerDiscardItem",
    "tigerUpdateItem",
    "tigerCompleteItem",
    "tigerCompleteSelectedFields",
    "tigerGetItemDraft",
    "tigerSaveItemDraft",
    "tigerClearQueue"
  ]);
  var HANDLERS = [
    handleAssetsRpc,
    handleStaffRpc,
    handleChangeMgmtRpc,
    handleLogsSettingsRpc,
    handleAuditCapexRpc,
    handleOfficialImportRpc,
    handleReconciliationRpc,
    handleHardwareRpc
  ];
  async function dispatchRpc(store2, method, args = [], headerRevision = null) {
    const state = await store2.read();
    if (RETIRED_TIGER_RPCS.has(method)) {
      return {
        status: 410,
        revision: state.revision,
        body: {
          success: false,
          code: "TIGER_UPDATE_RETIRED",
          message: `Tiger Update RPC '${method}' is retired.`
        }
      };
    }
    const ctx = {
      store: store2,
      state,
      staffMap: new Map(state.staff.map((s) => [s.id, s])),
      activeAssets: state.assets.filter((a) => !a.deletedAt),
      recycleAssets: state.assets.filter((a) => a.deletedAt),
      method,
      args,
      arg0: Array.isArray(args) ? args[0] : void 0,
      expectedRevision: headerRevision ?? state.revision
    };
    for (const handle of HANDLERS) {
      const res = await handle(ctx);
      if (res !== null) return res;
    }
    return {
      status: 501,
      revision: state.revision,
      body: {
        success: false,
        code: "NOT_IMPLEMENTED",
        message: `Legacy RPC '${method}' is not yet enabled in Web Beta.`
      }
    };
  }

  // src/demo_entry.mjs
  var DOMAIN_ERROR_MESSAGES = {
    REVISION_CONFLICT: "Data changed in another tab or session. Reload or retry with the latest revision.",
    ASSIGNMENT_STATUS_CONFLICT: "Asset status Checked out requires an active staff assignee.",
    DUPLICATE_TAG: "An active asset with this Asset Tag already exists.",
    DUPLICATE_SERIAL: "An active asset with this Serial No already exists.",
    INVALID_TAG: "Asset Tag must contain alphanumeric characters.",
    INVALID_DATE: "Use a valid calendar date in YYYY-MM-DD format.",
    INVALID_NUMBER: "Enter a valid numeric value within the allowed range.",
    INVALID_EMAIL: "Enter a valid email address.",
    INVALID_STATUS: "The selected status value is not valid.",
    INVALID_ID: "The target record identifier is not valid.",
    INVALID_INPUT: "Invalid input. Check the submitted fields and try again.",
    REQUIRED_FIELD: "A required field is missing or empty.",
    STAFF_INACTIVE: "Cannot assign an asset to an offboarded or inactive staff member.",
    STAFF_OFFBOARDED: "Cannot assign or swap an asset for an offboarded staff member.",
    STAFF_HAS_ASSETS: "Unassign all active assets from this staff member before offboarding or deleting.",
    ASSET_NOT_ASSIGNABLE: "Replacement asset must be unassigned and have Available status.",
    UNASSIGN_FIRST: "Unassign the asset before deleting or retiring it.",
    NOT_ASSIGNED: "Asset is not currently assigned to the specified staff member.",
    NO_CHANGE: "No changes were needed for this record.",
    ASSET_NOT_FOUND: "Target asset was not found.",
    STAFF_NOT_FOUND: "Target staff member was not found.",
    PROPOSAL_NOT_FOUND: "Target audit history record was not found.",
    NOTE_NOT_FOUND: "Target asset note was not found.",
    LOG_NOT_FOUND: "Target log entry was not found.",
    LOG_VERSION_NOT_FOUND: "Target log version was not found.",
    SESSION_NOT_FOUND: "Session was not found or has expired.",
    STALE_SESSION: "Session is outdated because the database changed. Re-run preview and try again.",
    OFFICIAL_IMPORT_RECEIPT_IMMUTABLE: "Official import receipts (CHG-ARIANE-*) are read-only and cannot be deleted.",
    BATCH_TOO_LARGE: "Selection exceeds the maximum allowed batch size.",
    JOURNAL_LIMIT_REACHED: "This asset has reached the maximum device journal entry limit.",
    DUPLICATE_EMAIL: "A staff member with this email already exists.",
    DUPLICATE_STAFF_CODE: "A staff member with this staff code already exists."
  };
  var store = new Store();
  window.__ITAM_DEMO_RPC__ = async function demoRpc(method, args = [], expectedRevision = null) {
    const cleanMethod = String(method || "").trim();
    const cleanArgs = Array.isArray(args) ? args : [];
    try {
      const rev = Number.isSafeInteger(expectedRevision) && expectedRevision > 0 ? expectedRevision : null;
      return await dispatchRpc(store, cleanMethod, cleanArgs, rev);
    } catch (error) {
      let currentRevision = null;
      try {
        currentRevision = (await store.read()).revision;
      } catch (_) {
        currentRevision = null;
      }
      if (error instanceof DomainError) {
        const message = DOMAIN_ERROR_MESSAGES[error.code] || `Request failed: ${error.code}`;
        return {
          status: error.status || 400,
          revision: currentRevision ?? 1,
          body: {
            success: false,
            code: error.code,
            message,
            ...currentRevision !== null ? { currentRevision, dbRevision: currentRevision } : {}
          }
        };
      }
      console.error(`[Demo RPC Error] ${cleanMethod}:`, error);
      return {
        status: 500,
        revision: currentRevision ?? 1,
        body: {
          success: false,
          code: "ERR_INTERNAL",
          message: error?.message || "Internal demo RPC error"
        }
      };
    }
  };
  window.__ITAM_DEMO_RESET__ = async function demoReset() {
    const state = await store.reset();
    return { success: true, revision: state.revision };
  };
})();
