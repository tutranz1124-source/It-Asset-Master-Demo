import { createHash, randomUUID } from 'node:crypto';

export const STATUSES = ['Available', 'Checked out', 'In repair', 'Broken', 'Lost', 'Retired', 'Disposed', 'Sold'];
export const STAFF_STATUSES = ['Active', 'Offboarded'];
export const DEFAULT_SETTINGS = {
  sites: ['Demo Office A', 'Demo Office B', 'Demo Office C', 'Remote Hub'],
  categories: ['Laptop', 'Mac', 'Monitor', 'PC', 'Workstation', 'Server', 'Audio', 'Peripheral', 'Other'],
  departments: ['Design', 'Engineering', 'Operations', 'IT', 'Finance', 'People', 'Marketing', 'Sales'],
  locations: ['Demo Office A - Floor 3', 'Demo Office A - IT Cage', 'Demo Office B - Studio', 'Demo Office C - Hub', 'Remote / Home'],
};
export const DEFAULT_HARDWARE = {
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
  requests: [],
};

const JOURNAL_KINDS = ['note', 'upgrade'];
const JOURNAL_LIMIT = 100;

export class DomainError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

const bad = (code, status) => {
  throw new DomainError(code, status);
};

const plain = (v) => v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;

const exact = (v, keys) => {
  if (!plain(v) || Object.keys(v).some((k) => !keys.includes(k)) || keys.some((k) => !(k in v))) {
    bad('INVALID_INPUT');
  }
};

const string = (v, max = 120, required = true) => {
  if (typeof v !== 'string' || v.length > max || /[\u0000-\u001f\u007f]/.test(v)) bad('INVALID_INPUT');
  const s = v.trim();
  if (required && !s) bad('REQUIRED_FIELD');
  return s;
};

const multiline = (v, max = 2000, required = false) => {
  if (typeof v !== 'string' || v.length > max || v.includes('\0')) bad('INVALID_INPUT');
  const s = v.trim();
  if (required && !s) bad('REQUIRED_FIELD');
  return s;
};

const dateString = (v) => {
  if (typeof v !== 'string' || v.length > 10 || /[\u0000-\u001f\u007f]/.test(v)) bad('INVALID_INPUT');
  const s = v.trim();
  if (!s) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) bad('INVALID_DATE');
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() + 1 !== mo || dt.getUTCDate() !== d) {
    bad('INVALID_DATE');
  }
  return s;
};

const costValue = (v) => {
  if (v === null || v === '') return null;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1_000_000_000) {
    bad('INVALID_NUMBER');
  }
  return Object.is(v, -0) ? 0 : v;
};

const perfRateValue = (v) => {
  if (v === null || v === '') return null;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 100) {
    bad('INVALID_NUMBER');
  }
  return Object.is(v, -0) ? 0 : v;
};

const norm = (s) => s.trim().toLowerCase();

export function normalizeTag(raw) {
  return String(raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

const pick = (list, idVal, code) => {
  const x = list.find((r) => r.id === idVal);
  if (!x) bad(code, 404);
  return x;
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const id = (v) => {
  if (typeof v !== 'string' || !uuid.test(v)) bad('INVALID_ID');
  return v;
};

const enumValue = (v, values) => {
  if (!values.includes(v)) bad('INVALID_STATUS');
  return v;
};

const email = (v, required = true) => {
  const s = string(v, 254, required).toLowerCase();
  if (!s) return '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) bad('INVALID_EMAIL');
  return s;
};

const active = (s) => s.assets.filter((a) => !a.deletedAt);

export const SERIAL_EXEMPT_STATUSES = new Set(['Sold', 'Disposed', 'Retired']);

function checkAssetUnique(s, a, existing = null, restoreOpts = null) {
  const targetTag = normalizeTag(a.tag);
  if (!targetTag) bad('INVALID_TAG');
  const tagChanged = !existing || normalizeTag(existing.tag) !== targetTag;
  const serialChanged = !existing || norm(existing.serial || '') !== norm(a.serial || '');
  const deletedAtMs = restoreOpts?.deletedAt ? Date.parse(restoreOpts.deletedAt) : NaN;
  const allowLegacyTag = Boolean(restoreOpts?.allowLegacyTag);
  const allowLegacySerial = Boolean(restoreOpts?.allowLegacySerial);
  for (const other of active(s)) {
    if (other.id === a.id) continue;
    const otherPreExisted = Number.isFinite(deletedAtMs) && Number.isFinite(Date.parse(other.updatedAt)) && Date.parse(other.updatedAt) <= deletedAtMs;
    if (tagChanged && normalizeTag(other.tag) === targetTag) {
      if (!(allowLegacyTag || otherPreExisted)) bad('DUPLICATE_TAG', 409);
    }
    if (
      serialChanged &&
      a.serial &&
      other.serial &&
      !SERIAL_EXEMPT_STATUSES.has(a.status) &&
      !SERIAL_EXEMPT_STATUSES.has(other.status) &&
      norm(other.serial) === norm(a.serial)
    ) {
      if (!(allowLegacySerial || otherPreExisted)) bad('DUPLICATE_SERIAL', 409);
    }
  }
}

function checkStaffUnique(s, staff) {
  for (const other of s.staff) {
    if (other.id === staff.id) continue;
    if (norm(other.email) === norm(staff.email)) bad('DUPLICATE_EMAIL', 409);
    if (staff.staffCode && other.staffCode && norm(other.staffCode) === norm(staff.staffCode)) {
      bad('DUPLICATE_STAFF_CODE', 409);
    }
  }
}

const assetFields = [
  'tag',
  'serial',
  'category',
  'brand',
  'model',
  'site',
  'location',
  'department',
  'status',
  'purchaseDate',
  'cost',
  'condition',
  'verifyRequired',
  'replacementFixing',
  'eventDates',
  'eventDueDate',
  'lastDeviceHealthCheckDate',
  'performanceRate',
  'deviceHealthCheckNote',
  'notes',
];

function assetData(v) {
  exact(v, assetFields);
  const tag = string(v.tag, 80);
  if (!normalizeTag(tag)) bad('INVALID_TAG');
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
    deviceHealthCheckNote: multiline(v.deviceHealthCheckNote, 1000, false),
    notes: multiline(v.notes, 2000, false),
  };
}

const staffFields = [
  'name',
  'email',
  'staffCode',
  'site',
  'department',
  'title',
  'employmentType',
  'level',
  'seniority',
  'reportingManager',
  'managerEmail',
  'region',
  'status',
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
    status: enumValue(v.status, STAFF_STATUSES),
  };
}

function dedupeVocab(list) {
  if (!Array.isArray(list) || list.length > 100) bad('INVALID_INPUT');
  const seen = new Set();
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
  const seen = new Set();
  const out = [];
  for (const raw of [...base, ...extraValues]) {
    if (typeof raw !== 'string') continue;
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
  const cleaned = (Array.isArray(list) ? list : []).filter((p) => p && p.status !== 'Purged');
  if (cleaned.length <= limit) return cleaned;
  const isProtected = (p) => p.status === 'Pending Review' || p.status === 'Conflict - Needs Reconciliation';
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

export function normalizeState(raw) {
  const s = structuredClone(raw);
  const assets = (s.assets || []).map((a) => ({
    department: '',
    purchaseDate: '',
    cost: null,
    condition: '',
    verifyRequired: '',
    replacementFixing: '',
    eventDates: '',
    eventDueDate: '',
    lastDeviceHealthCheckDate: '',
    performanceRate: null,
    deviceHealthCheckNote: '',
    journal: [],
    ...a,
    journal: Array.isArray(a.journal) ? a.journal : [],
  }));
  const staff = (s.staff || []).map((st) => ({
    staffCode: '',
    employmentType: '',
    level: '',
    seniority: '',
    reportingManager: '',
    managerEmail: '',
    region: '',
    ...st,
  }));
  const settings = s.settings && plain(s.settings)
    ? {
        sites: Array.isArray(s.settings.sites) ? s.settings.sites : [...DEFAULT_SETTINGS.sites],
        categories: Array.isArray(s.settings.categories) ? s.settings.categories : [...DEFAULT_SETTINGS.categories],
        departments: Array.isArray(s.settings.departments) ? s.settings.departments : [...DEFAULT_SETTINGS.departments],
        locations: Array.isArray(s.settings.locations) ? s.settings.locations : [...DEFAULT_SETTINGS.locations],
      }
    : {
        sites: mergeVocab(DEFAULT_SETTINGS.sites, [...assets.map((a) => a.site), ...staff.map((st) => st.site)]),
        categories: mergeVocab(DEFAULT_SETTINGS.categories, assets.map((a) => a.category)),
        departments: mergeVocab(DEFAULT_SETTINGS.departments, [...assets.map((a) => a.department), ...staff.map((st) => st.department)]),
        locations: mergeVocab(DEFAULT_SETTINGS.locations, assets.map((a) => a.location)),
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
    hardware: plain(s.hardware)
      ? { ...structuredClone(DEFAULT_HARDWARE), ...s.hardware }
      : structuredClone(DEFAULT_HARDWARE),
  };
}

export function computeLifecycle(asset, asOf = new Date()) {
  const cat = String(asset?.category || '').toLowerCase();
  let usefulLifeYears = 3;
  if (/monitor|display/.test(cat)) usefulLifeYears = 5;
  else if (/server|workstation/.test(cat)) usefulLifeYears = 4;
  else if (/audio|peripheral/.test(cat)) usefulLifeYears = 2;

  if (!asset?.purchaseDate || asset.cost === null || asset.cost === undefined) {
    return { usefulLifeYears, ageYears: null, bookValue: null, stage: 'Unknown' };
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(asset.purchaseDate);
  if (!m) return { usefulLifeYears, ageYears: null, bookValue: null, stage: 'Unknown' };
  const purchaseMs = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const rawAge = (asOf.getTime() - purchaseMs) / (365.25 * 24 * 60 * 60 * 1000);
  const ageYears = Math.max(0, Number(rawAge.toFixed(2)));
  const accum = Math.min(asset.cost, asset.cost * (ageYears / usefulLifeYears));
  const bookValue = Math.max(0, Number((asset.cost - accum).toFixed(2)));
  const stage = ageYears >= usefulLifeYears ? 'End of Life' : ageYears < 1 ? 'New' : 'Active';
  return { usefulLifeYears, ageYears, bookValue, stage };
}

function assignmentInvariant(a) {
  if ((a.staffId !== null) !== (a.status === 'Checked out')) bad('ASSIGNMENT_STATUS_CONFLICT', 409);
}

function canonical(v) {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (plain(v)) return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
  return JSON.stringify(v);
}

export function validateEnvelope(v) {
  exact(v, ['requestId', 'expectedRevision', 'command']);
  id(v.requestId);
  if (!Number.isSafeInteger(v.expectedRevision) || v.expectedRevision < 1) bad('INVALID_REVISION');
  exact(v.command, ['type', 'data']);
  if (typeof v.command.type !== 'string' || !plain(v.command.data)) bad('INVALID_INPUT');
  return v;
}

export function publicState(s) {
  return {
    revision: s.revision,
    assets: s.assets,
    staff: s.staff,
    activity: s.activity,
    settings: s.settings,
  };
}

export function receiptFor(s, requestId) {
  return s.receipts.find((r) => r.id === requestId) || null;
}

function diffRecords(prev, next, fields) {
  const changes = [];
  for (const [key, label] of fields) {
    const oldVal = prev?.[key] ?? '';
    const newVal = next?.[key] ?? '';
    if (String(oldVal) !== String(newVal)) {
      changes.push({ field: label, oldValue: String(oldVal), newValue: String(newVal) });
    }
  }
  return changes;
}

const ASSET_DIFF_FIELDS = [
  ['tag', 'Asset Tag ID'],
  ['serial', 'Serial No'],
  ['category', 'Category'],
  ['brand', 'Brand'],
  ['model', 'Description / Model'],
  ['site', 'Site'],
  ['location', 'Location'],
  ['department', 'Department'],
  ['status', 'Status'],
  ['purchaseDate', 'Purchase Date'],
  ['cost', 'Cost (NZD)'],
  ['condition', 'Condition'],
  ['verifyRequired', 'Verify Required'],
  ['replacementFixing', 'Replacement/Fixing'],
  ['eventDates', 'Event Dates'],
  ['eventDueDate', 'Event Due Date'],
  ['lastDeviceHealthCheckDate', 'Last Device Health Check Date'],
  ['performanceRate', 'Performance Rate (%)'],
  ['deviceHealthCheckNote', 'Device Health Check Note'],
  ['notes', 'Notes'],
];

const STAFF_DIFF_FIELDS = [
  ['name', 'Name'],
  ['email', 'Email'],
  ['staffCode', 'Staff Code'],
  ['site', 'Site'],
  ['department', 'Department'],
  ['title', 'Title'],
  ['employmentType', 'Employment Type'],
  ['level', 'Level'],
  ['seniority', 'Seniority'],
  ['reportingManager', 'Reporting Manager'],
  ['managerEmail', 'Manager Email'],
  ['region', 'Region'],
  ['status', 'Status'],
];

function appendAssetAuditLog(s, asset, reason, rawChanges, beforeSnapshot, now, skip = false) {
  if (skip || !asset) return;
  const fieldsModified = rawChanges.map((c) => c.field).join(', ') || reason;
  const diffSummary = rawChanges.length
    ? rawChanges.map((c) => `${c.field}: ${c.oldValue || '—'} → ${c.newValue || '—'}`).join('; ')
    : `${reason}: ${asset.tag}`;
  let leanBefore = null;
  if (beforeSnapshot) {
    const { journal: _j, ...rest } = beforeSnapshot;
    leanBefore = structuredClone(rest);
  }
  const entry = {
    logId: `CL-${randomUUID().slice(0, 8).toUpperCase()}`,
    assetId: asset.id,
    assetTag: asset.tag,
    deviceName: asset.model || asset.brand || 'Hardware Asset',
    site: asset.site || 'Global',
    reason,
    status: 'Confirmed & Applied',
    timestamp: now,
    confirmedAt: now,
    requestedBy: 'Admin',
    confirmedBy: 'Admin',
    diffSummary,
    fieldsModified,
    rawChanges,
    beforeSnapshot: leanBefore,
    thread: [],
    threadCount: 0,
  };
  s.changeProposals.unshift(entry);
  s.changeProposals = s.changeProposals.slice(0, 500);
}

function appendStaffAuditLog(s, staff, action, rawChanges, summary, now) {
  if (!staff) return;
  const diffSummary = rawChanges.length
    ? rawChanges.map((c) => `${c.field}: ${c.oldValue || '—'} → ${c.newValue || '—'}`).join('; ')
    : summary;
  const entry = {
    logId: `SCL-${randomUUID().slice(0, 8).toUpperCase()}`,
    staffId: staff.id,
    staffName: staff.name || '',
    email: staff.email || '',
    staffCode: staff.staffCode || '',
    site: staff.site || '',
    department: staff.department || '',
    action,
    rawChanges,
    changes: rawChanges,
    diffSummary,
    summary: diffSummary,
    timestamp: now,
    performedBy: 'Admin',
    actor: 'Admin',
  };
  s.staffChangeLogs.unshift(entry);
  s.staffChangeLogs = s.staffChangeLogs.slice(0, 500);
}

export function chooseMutation(state, envelope, now = new Date().toISOString(), opts = {}) {
  const v = validateEnvelope(envelope);
  const skipAudit = Boolean(opts?.skipAuditLog);
  const digest = createHash('sha256').update(canonical({ expectedRevision: v.expectedRevision, command: v.command })).digest('hex');
  const previous = receiptFor(state, v.requestId);
  if (previous) {
    if (previous.digest !== digest) bad('REQUEST_ID_REUSED', 409);
    return { state: normalizeState(state), receipt: previous, replay: true };
  }
  if (v.expectedRevision !== state.revision) bad('REVISION_CONFLICT', 409);
  if (state.revision >= Number.MAX_SAFE_INTEGER) bad('REVISION_EXHAUSTED', 409);
  const s = normalizeState(state);
  const d = v.command.data;
  let entity = null;
  let label = '';

  switch (v.command.type) {
    case 'asset.create': {
      const a = { id: randomUUID(), ...assetData(d), staffId: null, deletedAt: null, journal: [], updatedAt: now };
      assignmentInvariant(a);
      checkAssetUnique(s, a);
      s.assets.push(a);
      appendAssetAuditLog(
        s,
        a,
        'Direct Asset Registration',
        [{ field: 'Asset Tag ID', oldValue: '', newValue: a.tag }, { field: 'Status', oldValue: '', newValue: a.status }],
        null,
        now,
        skipAudit
      );
      entity = a.id;
      label = a.tag;
      break;
    }
    case 'asset.edit': {
      exact(d, ['id', 'fields']);
      const a = pick(active(s), id(d.id), 'ASSET_NOT_FOUND');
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
        appendAssetAuditLog(s, a, 'Direct Asset Edit', changes, before, now, skipAudit);
      }
      entity = a.id;
      label = a.tag;
      break;
    }
    case 'asset.saveDirect': {
      exact(d, ['id', 'fields', 'hasStaffChange', 'targetStaffId']);
      if (typeof d.hasStaffChange !== 'boolean') bad('INVALID_INPUT');
      if (d.targetStaffId !== null && typeof d.targetStaffId !== 'string') bad('INVALID_INPUT');
      const a = pick(active(s), id(d.id), 'ASSET_NOT_FOUND');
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
          const staff = pick(s.staff, cleanStaffId, 'STAFF_NOT_FOUND');
          if (staff.status !== 'Active') bad('STAFF_OFFBOARDED', 409);
          if (!['Available', 'Checked out'].includes(next.status)) bad('ASSET_NOT_ASSIGNABLE', 409);
          next.staffId = staff.id;
          next.status = 'Checked out';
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
        changes.unshift({ field: 'Assigned to', oldValue: prevOwner?.name || '', newValue: nextOwner?.name || '' });
      }
      if (changes.length > 0) {
        const onlyAssignChanges =
          before.staffId !== a.staffId &&
          changes.every((c) => ['Assigned to', 'Status', 'Department'].includes(c.field));
        const reason = onlyAssignChanges
          ? (a.staffId ? 'Direct Asset Assignment' : 'Direct Asset Unassignment')
          : 'Direct Asset Edit';
        appendAssetAuditLog(s, a, reason, changes, before, now, skipAudit);
      }
      entity = a.id;
      label = a.tag;
      break;
    }
    case 'asset.assign': {
      exact(d, ['id', 'staffId']);
      const a = pick(active(s), id(d.id), 'ASSET_NOT_FOUND');
      const staff = pick(s.staff, id(d.staffId), 'STAFF_NOT_FOUND');
      if (staff.status !== 'Active') bad('STAFF_OFFBOARDED', 409);
      if (!['Available', 'Checked out'].includes(a.status)) bad('ASSET_NOT_ASSIGNABLE', 409);
      if (a.staffId === staff.id) bad('NO_CHANGE', 409);
      const before = structuredClone(a);
      const prevOwner = a.staffId ? s.staff.find((st) => st.id === a.staffId) : null;
      a.staffId = staff.id;
      a.status = 'Checked out';
      a.department = staff.department;
      a.updatedAt = now;
      appendAssetAuditLog(
        s,
        a,
        'Direct Asset Assignment',
        [
          { field: 'Assigned to', oldValue: prevOwner?.name || '', newValue: staff.name },
          { field: 'Status', oldValue: before.status, newValue: 'Checked out' },
        ],
        before,
        now,
        skipAudit
      );
      entity = a.id;
      label = a.tag;
      break;
    }
    case 'asset.unassign': {
      exact(d, ['id']);
      const a = pick(active(s), id(d.id), 'ASSET_NOT_FOUND');
      if (!a.staffId) bad('NOT_ASSIGNED', 409);
      const before = structuredClone(a);
      const prevOwner = s.staff.find((st) => st.id === a.staffId);
      a.staffId = null;
      a.status = 'Available';
      a.department = '';
      a.updatedAt = now;
      appendAssetAuditLog(
        s,
        a,
        'Direct Asset Unassignment',
        [
          { field: 'Assigned to', oldValue: prevOwner?.name || '', newValue: '' },
          { field: 'Status', oldValue: before.status, newValue: 'Available' },
        ],
        before,
        now,
        skipAudit
      );
      entity = a.id;
      label = a.tag;
      break;
    }
    case 'asset.delete': {
      exact(d, ['id']);
      const a = pick(active(s), id(d.id), 'ASSET_NOT_FOUND');
      if (a.staffId) bad('UNASSIGN_FIRST', 409);
      const before = structuredClone(a);
      const aNormTag = normalizeTag(a.tag);
      const aNormSer = a.serial ? norm(a.serial) : '';
      const others = active(s).filter((o) => o.id !== a.id);
      if (aNormTag && others.some((o) => normalizeTag(o.tag) === aNormTag)) {
        a.deletedWithDupTag = true;
      }
      if (
        aNormSer &&
        !SERIAL_EXEMPT_STATUSES.has(a.status) &&
        others.some((o) => o.serial && !SERIAL_EXEMPT_STATUSES.has(o.status) && norm(o.serial) === aNormSer)
      ) {
        a.deletedWithDupSerial = true;
      }
      a.deletedAt = now;
      a.updatedAt = now;
      appendAssetAuditLog(
        s,
        a,
        'Direct Asset Soft-Delete',
        [{ field: 'Deleted', oldValue: 'Active', newValue: 'Recycle Bin' }],
        before,
        now,
        skipAudit
      );
      entity = a.id;
      label = a.tag;
      break;
    }
    case 'asset.restore': {
      exact(d, ['id']);
      const a = pick(s.assets.filter((x) => x.deletedAt), id(d.id), 'ASSET_NOT_FOUND');
      checkAssetUnique(s, a, null, {
        deletedAt: a.deletedAt,
        allowLegacyTag: Boolean(a.deletedWithDupTag),
        allowLegacySerial: Boolean(a.deletedWithDupSerial),
      });
      assignmentInvariant(a);
      a.deletedAt = null;
      delete a.deletedWithDupTag;
      delete a.deletedWithDupSerial;
      a.updatedAt = now;
      appendAssetAuditLog(
        s,
        a,
        'Recycle Bin Restore',
        [{ field: 'Deleted', oldValue: 'Recycle Bin', newValue: 'Active' }],
        null,
        now,
        skipAudit
      );
      entity = a.id;
      label = a.tag;
      break;
    }
    case 'asset.notes.set': {
      exact(d, ['id', 'notes']);
      const a = pick(active(s), id(d.id), 'ASSET_NOT_FOUND');
      a.notes = multiline(d.notes, 2000, false);
      a.updatedAt = now;
      entity = a.id;
      label = a.tag;
      break;
    }
    case 'asset.journal.add': {
      exact(d, ['id', 'kind', 'text', 'previousSpec', 'newSpec', 'reason']);
      const a = pick(active(s), id(d.id), 'ASSET_NOT_FOUND');
      if (a.journal.length >= JOURNAL_LIMIT) bad('JOURNAL_LIMIT_REACHED', 409);
      const kind = enumValue(d.kind, JOURNAL_KINDS);
      const text = multiline(d.text, 2000, kind === 'note');
      const previousSpec = string(d.previousSpec, 250, false);
      const newSpec = string(d.newSpec, 250, false);
      const reason = string(d.reason, 250, false);
      if (kind === 'upgrade' && !newSpec && !text) bad('REQUIRED_FIELD');
      a.journal.unshift({ id: randomUUID(), at: now, kind, text, previousSpec, newSpec, reason });
      a.updatedAt = now;
      entity = a.id;
      label = a.tag;
      break;
    }
    case 'staff.create': {
      const staff = { id: randomUUID(), ...staffData(d), updatedAt: now };
      if (staff.status !== 'Active') bad('INVALID_STATUS');
      checkStaffUnique(s, staff);
      s.staff.push(staff);
      appendStaffAuditLog(
        s,
        staff,
        'CREATE',
        [
          { field: 'Name', oldValue: '', newValue: staff.name },
          { field: 'Email', oldValue: '', newValue: staff.email },
        ],
        `Created staff ${staff.name}`,
        now
      );
      entity = staff.id;
      label = staff.name;
      break;
    }
    case 'staff.edit': {
      exact(d, ['id', 'fields']);
      const staff = pick(s.staff, id(d.id), 'STAFF_NOT_FOUND');
      const before = structuredClone(staff);
      const prevDept = staff.department;
      const next = { ...staff, ...staffData(d.fields), updatedAt: now };
      if (next.status === 'Offboarded' && active(s).some((a) => a.staffId === staff.id)) bad('STAFF_HAS_ASSETS', 409);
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
        appendStaffAuditLog(s, staff, staff.status === 'Offboarded' && before.status !== 'Offboarded' ? 'OFFBOARD' : 'UPDATE', changes, `Updated staff ${staff.name}`, now);
      }
      entity = staff.id;
      label = staff.name;
      break;
    }
    case 'reconciliation.save': {
      exact(d, ['session']);
      if (!plain(d.session) || typeof d.session.sessionId !== 'string' || !d.session.sessionId.trim()) bad('INVALID_INPUT');
      s.reconciliationSessions = [
        d.session,
        ...s.reconciliationSessions.filter((x) => x.sessionId !== d.session.sessionId),
      ].slice(0, 15);
      entity = d.session.sessionId;
      label = String(d.session.sourceFileName || d.session.sessionId);
      break;
    }
    case 'reconciliation.delete': {
      exact(d, ['sessionId']);
      const sessionId = string(d.sessionId, 128);
      const idx = s.reconciliationSessions.findIndex((x) => x.sessionId === sessionId);
      if (idx === -1) bad('SESSION_NOT_FOUND', 404);
      s.reconciliationSessions.splice(idx, 1);
      entity = sessionId;
      label = sessionId;
      break;
    }
    case 'ariane.session.save': {
      exact(d, ['session']);
      if (!plain(d.session) || typeof d.session.sessionId !== 'string' || !d.session.sessionId.trim()) bad('INVALID_INPUT');
      const exp = Date.parse(d.session.expiresAtUtc);
      if (typeof d.session.expiresAtUtc !== 'string' || !Number.isFinite(exp)) bad('INVALID_INPUT');
      s.arianeImportSessions = [
        d.session,
        ...s.arianeImportSessions.filter((x) => x.sessionId !== d.session.sessionId),
      ].slice(0, 15);
      entity = d.session.sessionId;
      label = 'Ariane import preview';
      break;
    }
    case 'ariane.identity.confirm': {
      exact(d, ['sessionId', 'staffId', 'employeeIdCode', 'reason']);
      const sessionId = string(d.sessionId, 128);
      const sess = s.arianeImportSessions.find((x) => x.sessionId === sessionId);
      const exp = Date.parse(sess?.expiresAtUtc);
      if (!sess || !Number.isFinite(exp) || exp <= Date.parse(now)) bad('SESSION_NOT_FOUND', 404);
      if (sess.claimed || sess.dbRevision !== s.revision) bad('STALE_SESSION', 409);
      const staff = pick(s.staff, id(d.staffId), 'STAFF_NOT_FOUND');
      const code = string(d.employeeIdCode, 30).toUpperCase();
      if (staff.staffCode && norm(staff.staffCode) !== norm(code)) bad('CONFIRMED_CODE_OVERWRITE_BLOCKED', 409);
      if (s.staff.some((o) => o.id !== staff.id && o.staffCode && norm(o.staffCode) === norm(code))) {
        bad('DUPLICATE_STAFF_CODE', 409);
      }
      const prevCode = staff.staffCode || '';
      staff.staffCode = code;
      staff.updatedAt = now;
      sess.dbRevision = s.revision + 1;
      appendStaffAuditLog(
        s,
        staff,
        'IDENTITY_CONFIRM',
        [{ field: 'Staff Code', oldValue: prevCode, newValue: code }],
        `Confirmed identity link for ${staff.name}`,
        now
      );
      entity = staff.id;
      label = staff.name;
      break;
    }
    case 'ariane.commit': {
      exact(d, ['sessionId', 'selectedRows']);
      const sessionId = string(d.sessionId, 128);
      const sess = s.arianeImportSessions.find((x) => x.sessionId === sessionId);
      const exp = Date.parse(sess?.expiresAtUtc);
      if (!sess || !Number.isFinite(exp) || exp <= Date.parse(now)) bad('SESSION_NOT_FOUND', 404);
      if (sess.claimed || sess.dbRevision !== s.revision) bad('STALE_SESSION', 409);

      const selectedSet = Array.isArray(d.selectedRows) ? new Set(d.selectedRows.map(Number)) : null;
      const ar = sess.assignmentResults || {};
      let appliedCount = 0;
      let skippedCount = 0;

      for (const bucket of ['new_proposed', 'proposed_reassignment']) {
        for (const row of ar[bucket] || []) {
          if (selectedSet && !selectedSet.has(row.rowNum)) continue;
          const asset = active(s).find((a) => normalizeTag(a.tag) === normalizeTag(row.assetTag));
          const staff = s.staff.find((st) => st.id === row.staffId && st.status === 'Active');
          if (!asset || !staff || !['Available', 'Checked out'].includes(asset.status)) {
            skippedCount++;
            continue;
          }
          const before = structuredClone(asset);
          const prevOwner = asset.staffId ? s.staff.find((st) => st.id === asset.staffId) : null;
          asset.staffId = staff.id;
          asset.status = 'Checked out';
          asset.department = staff.department;
          asset.updatedAt = now;
          appendAssetAuditLog(
            s,
            asset,
            'Ariane Assignment Commit',
            [
              { field: 'Assigned to', oldValue: prevOwner?.name || '', newValue: staff.name },
              { field: 'Status', oldValue: before.status, newValue: 'Checked out' },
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
        asset.status = 'Available';
        asset.department = '';
        asset.updatedAt = now;
        appendAssetAuditLog(
          s,
          asset,
          'Ariane Unassignment Commit',
          [
            { field: 'Assigned to', oldValue: prevOwner?.name || '', newValue: '' },
            { field: 'Status', oldValue: before.status, newValue: 'Available' },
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
    case 'staff.delete': {
      exact(d, ['id']);
      const staff = pick(s.staff, id(d.id), 'STAFF_NOT_FOUND');
      if (active(s).some((a) => a.staffId === staff.id)) bad('STAFF_HAS_ASSETS', 409);
      s.staff = s.staff.filter((st) => st.id !== staff.id);
      appendStaffAuditLog(
        s,
        staff,
        'DELETE',
        [{ field: 'Deleted', oldValue: staff.status, newValue: 'Deleted' }],
        `Deleted staff ${staff.name}`,
        now
      );
      entity = staff.id;
      label = staff.name;
      break;
    }
    case 'staff.importSession.save': {
      exact(d, ['sessionId', 'fileName', 'rows', 'summary', 'results', 'expiresAtUtc']);
      const sessionId = string(d.sessionId, 64);
      if (!/^[a-f0-9]{32}$/i.test(sessionId)) bad('INVALID_INPUT');
      if (!Array.isArray(d.rows) || d.rows.length > 500 || !plain(d.summary) || !Array.isArray(d.results) || d.results.length > 500) {
        bad('INVALID_INPUT');
      }
      s.staffImportSessions = [
        {
          sessionId,
          fileName: string(d.fileName, 160, false) || 'staff_list.csv',
          rows: d.rows,
          summary: d.summary,
          results: d.results,
          expiresAtUtc: string(d.expiresAtUtc, 64),
        },
        ...s.staffImportSessions.filter((x) => x.sessionId !== sessionId),
      ].slice(0, 20);
      entity = sessionId;
      label = d.fileName || 'staff_list.csv';
      break;
    }
    case 'staff.importSession.consume': {
      exact(d, ['sessionId']);
      const sessionId = string(d.sessionId, 64);
      s.staffImportSessions = s.staffImportSessions.filter((x) => x.sessionId !== sessionId);
      entity = sessionId;
      label = 'Staff import commit';
      break;
    }
    case 'proposal.create': {
      const allowedProposalKeys = ['assetId', 'assetTag', 'deviceName', 'site', 'reason', 'diffSummary', 'fieldsModified', 'proposedAsset', 'rawChanges', 'requestedBy', 'requestedEmail'];
      const requiredProposalKeys = ['assetTag', 'deviceName', 'site', 'reason', 'diffSummary', 'fieldsModified', 'proposedAsset', 'rawChanges', 'requestedBy', 'requestedEmail'];
      if (!plain(d) || Object.keys(d).some((k) => !allowedProposalKeys.includes(k)) || requiredProposalKeys.some((k) => !(k in d))) {
        bad('INVALID_INPUT');
      }
      const assetIdVal = d.assetId ? string(d.assetId, 120, false) : null;
      const assetTag = string(d.assetTag, 80);
      if (!normalizeTag(assetTag)) bad('INVALID_TAG');
      const reason = string(d.reason, 120);
      if (reason === 'New Asset Proposal') {
        const targetNorm = normalizeTag(assetTag);
        if (active(s).some((a) => normalizeTag(a.tag) === targetNorm)) bad('DUPLICATE_TAG', 409);
        const ser = typeof d.proposedAsset?.serial === 'string' ? d.proposedAsset.serial.trim() : typeof d.proposedAsset?.serialNo === 'string' ? d.proposedAsset.serialNo.trim() : '';
        const proposedStatus = typeof d.proposedAsset?.status === 'string' && d.proposedAsset.status.trim() ? d.proposedAsset.status.trim() : 'Available';
        if (
          ser &&
          !SERIAL_EXEMPT_STATUSES.has(proposedStatus) &&
          active(s).some((a) => a.serial && !SERIAL_EXEMPT_STATUSES.has(a.status) && norm(a.serial) === norm(ser))
        ) {
          bad('DUPLICATE_SERIAL', 409);
        }
      }
      const logId = 'AML-' + randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase();
      s.changeProposals.unshift({
        logId,
        ...(assetIdVal ? { assetId: assetIdVal } : {}),
        assetTag,
        deviceName: string(d.deviceName, 160, false) || assetTag,
        site: string(d.site, 80, false) || 'Global',
        requestedBy: string(d.requestedBy, 160, false) || 'Staff',
        requestedEmail: string(d.requestedEmail, 254, false),
        reason,
        status: 'Pending Review',
        timestamp: now,
        diffSummary: string(d.diffSummary, 500, false),
        fieldsModified: string(d.fieldsModified, 250, false) || 'All Fields',
        proposedAsset: plain(d.proposedAsset) ? d.proposedAsset : {},
        rawChanges: Array.isArray(d.rawChanges) ? d.rawChanges.slice(0, 50) : [],
        thread: [],
        threadCount: 0,
      });
      s.changeProposals = capChangeProposals(s.changeProposals, 500);
      entity = logId;
      label = assetTag;
      break;
    }
    case 'proposal.comment.add': {
      exact(d, ['logId', 'author', 'authorEmail', 'role', 'tag', 'message', 'type']);
      const logId = string(d.logId, 80);
      const prop = s.changeProposals.find((p) => p.logId === logId);
      if (!prop) bad('PROPOSAL_NOT_FOUND', 404);
      const message = multiline(d.message, 2000, true);
      if (!Array.isArray(prop.thread)) prop.thread = [];
      prop.thread.push({
        messageId: 'MSG-' + randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase(),
        author: string(d.author, 160, false) || 'Staff',
        authorEmail: string(d.authorEmail, 254, false),
        role: string(d.role, 40, false) || 'Staff',
        tag: string(d.tag, 80, false) || 'general',
        message,
        timestamp: now,
        type: string(d.type, 40, false) || 'comment',
        acknowledgedBy: null,
        acknowledgedAt: null,
      });
      prop.threadCount = prop.thread.length;
      entity = logId;
      label = prop.assetTag || logId;
      break;
    }
    case 'proposal.comment.ack': {
      exact(d, ['logId', 'messageId', 'acknowledgedBy']);
      const logId = string(d.logId, 80);
      const messageId = string(d.messageId, 80);
      const prop = s.changeProposals.find((p) => p.logId === logId);
      if (!prop) bad('PROPOSAL_NOT_FOUND', 404);
      const msg = (prop.thread || []).find((m) => m.messageId === messageId);
      if (!msg) bad('MESSAGE_NOT_FOUND', 404);
      msg.acknowledgedBy = string(d.acknowledgedBy, 160, false) || 'IT Admin';
      msg.acknowledgedAt = now;
      entity = logId;
      label = prop.assetTag || logId;
      break;
    }
    case 'proposal.updateStatus': {
      exact(d, ['logId', 'status', 'actor', 'reason', 'supersededByLogId', 'beforeSnapshot', 'appliedAssetId']);
      const logId = string(d.logId, 80);
      const prop = s.changeProposals.find((p) => p.logId === logId);
      if (!prop) bad('PROPOSAL_NOT_FOUND', 404);
      const nextStatus = string(d.status, 60);
      const actor = string(d.actor, 160, false) || 'IT Admin';
      prop.status = nextStatus;
      if (nextStatus === 'Confirmed & Applied') {
        prop.confirmedBy = actor;
        prop.confirmedAt = now;
      } else if (nextStatus === 'Rejected') {
        prop.rejectedBy = actor;
        prop.rejectReason = string(d.reason, 500, false);
      } else if (nextStatus === 'Superseded') {
        prop.supersededBy = actor;
        prop.supersededAt = now;
        prop.supersededReason = string(d.reason, 500, false);
        if (d.supersededByLogId) prop.supersededByLogId = string(d.supersededByLogId, 80, false);
      } else if (nextStatus === 'Rolled Back') {
        prop.rolledBackAt = now;
      }
      if (d.beforeSnapshot !== undefined) prop.beforeSnapshot = d.beforeSnapshot;
      if (d.appliedAssetId !== undefined) prop.appliedAssetId = d.appliedAssetId;
      entity = logId;
      label = prop.assetTag || logId;
      break;
    }
    case 'assetNote.delete': {
      exact(d, ['noteId']);
      const noteId = string(d.noteId, 80);
      const idx = s.assetNotes.findIndex((n) => n.noteId === noteId);
      if (idx === -1) bad('NOTE_NOT_FOUND', 404);
      const removed = s.assetNotes[idx];
      s.assetNotes.splice(idx, 1);
      entity = noteId;
      label = removed.assetTag || noteId;
      break;
    }
    case 'assetNote.create': {
      exact(d, ['assetTag', 'noteText', 'tag', 'site', 'deviceName', 'authorName', 'authorEmail', 'authorRole']);
      const assetTag = string(d.assetTag, 80);
      const noteText = multiline(d.noteText, 2000, true);
      const tag = string(d.tag, 80, false) || 'general';
      const site = string(d.site, 80, false) || 'Global';
      const deviceName = string(d.deviceName, 160, false);
      const authorName = string(d.authorName, 160, false) || 'Staff';
      const authorEmail = string(d.authorEmail, 254, false);
      const authorRole = string(d.authorRole, 40, false) || 'Admin';
      const noteId = 'NOTE-' + randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase();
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
        status: 'Open',
        createdAt: now,
        reviewedBy: null,
        reviewedAt: null,
        resolutionComment: null,
        source: 'manual',
      });
      entity = noteId;
      label = assetTag;
      break;
    }
    case 'assetNote.updateStatus': {
      exact(d, ['noteId', 'status', 'reviewedBy', 'resolutionComment']);
      const noteId = string(d.noteId, 80);
      const note = s.assetNotes.find((n) => n.noteId === noteId);
      if (!note) bad('NOTE_NOT_FOUND', 404);
      note.status = string(d.status, 40);
      note.reviewedBy = string(d.reviewedBy, 160, false) || 'IT Admin';
      note.reviewedAt = now;
      note.resolutionComment = multiline(d.resolutionComment, 1000, false);
      entity = note.noteId;
      label = note.assetTag || note.noteId;
      break;
    }
    case 'notification.ack': {
      exact(d, ['alertId']);
      const alertId = string(d.alertId, 160);
      if (alertId === 'ALL') {
        for (const item of s.actionLogs) {
          if (item.alertType === 'OFFBOARD_ASSIGNED_ASSET' && item.status === 'Needs Attention') {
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
      label = 'Notification';
      break;
    }
    case 'settings.cascadeRename': {
      exact(d, ['domain', 'oldValue', 'newValue', 'cascade']);
      const domain = enumValue(d.domain, ['sites', 'categories', 'departments', 'locations']);
      const oldVal = string(d.oldValue, 80);
      const newVal = string(d.newValue, 80);
      s.settings[domain] = dedupeVocab(s.settings[domain].map((x) => (x === oldVal ? newVal : x)));
      if (d.cascade !== false) {
        const assetField = { sites: 'site', categories: 'category', departments: 'department', locations: 'location' }[domain];
        for (const a of s.assets) {
          if (a[assetField] === oldVal) {
            a[assetField] = newVal;
            a.updatedAt = now;
          }
        }
        if (domain === 'sites' || domain === 'departments') {
          const staffField = domain === 'sites' ? 'site' : 'department';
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
    case 'actionLog.create': {
      exact(d, ['logType', 'data']);
      const logType = enumValue(d.logType, ['activity_log', 'special_log']);
      if (!plain(d.data)) bad('INVALID_INPUT');
      const list = logType === 'special_log' ? s.specialLogs : s.actionLogs;
      const clientKey = typeof d.data.idempotencyKey === 'string' ? d.data.idempotencyKey.trim() : '';
      if (clientKey && list.some((x) => x.idempotencyKey === clientKey)) {
        entity = list.find((x) => x.idempotencyKey === clientKey).id;
        label = clientKey;
        break;
      }
      const newId = 'LOG-' + randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase();
      const entry = {
        ...d.data,
        id: newId,
        createdAt: now,
        updatedAt: now,
      };
      list.unshift(entry);
      s.logVersions.unshift({
        logId: newId,
        logType,
        historyRowIndex: 1,
        savedAt: now,
        snapshot: structuredClone(entry),
      });
      entity = newId;
      label = String(entry.title || newId);
      break;
    }
    case 'actionLog.update': {
      exact(d, ['logType', 'id', 'data']);
      const logType = enumValue(d.logType, ['activity_log', 'special_log']);
      const logId = string(d.id, 80);
      if (!plain(d.data)) bad('INVALID_INPUT');
      const list = logType === 'special_log' ? s.specialLogs : s.actionLogs;
      const idx = list.findIndex((x) => String(x.id) === logId);
      if (idx === -1) bad('LOG_NOT_FOUND', 404);
      const existing = list[idx];
      const existingVersions = s.logVersions.filter((v) => v.logId === logId && v.logType === logType);
      const nextIdx = existingVersions.reduce((m, v) => Math.max(m, Number(v.historyRowIndex) || 0), 0) + 1;
      s.logVersions.unshift({
        logId,
        logType,
        historyRowIndex: nextIdx,
        savedAt: now,
        snapshot: structuredClone(existing),
      });
      list[idx] = { ...existing, ...d.data, id: existing.id, updatedAt: now };
      entity = logId;
      label = String(list[idx].title || logId);
      break;
    }
    case 'actionLog.delete': {
      exact(d, ['logType', 'ids']);
      const logType = enumValue(d.logType, ['activity_log', 'special_log']);
      if (!Array.isArray(d.ids) || d.ids.length === 0) bad('INVALID_INPUT');
      const idSet = new Set(d.ids.map((x) => String(x).trim()).filter(Boolean));
      const list = logType === 'special_log' ? s.specialLogs : s.actionLogs;
      const toRemove = list.filter((x) => idSet.has(String(x.id)));
      if (toRemove.length === 0) bad('LOG_NOT_FOUND', 404);
      let nextRow = s.recycleBin.reduce((m, r) => Math.max(m, Number(r.recycleRow) || 0), 0) + 1;
      for (const item of toRemove) {
        s.recycleBin.unshift({
          recycleRow: nextRow++,
          logType,
          deletedAt: now,
          snapshot: structuredClone(item),
        });
      }
      if (logType === 'special_log') s.specialLogs = list.filter((x) => !idSet.has(String(x.id)));
      else s.actionLogs = list.filter((x) => !idSet.has(String(x.id)));
      entity = [...idSet][0];
      label = `Deleted ${toRemove.length} log(s)`;
      break;
    }
    case 'actionLog.rollback': {
      exact(d, ['logType', 'logId', 'historyRowIndex']);
      const logType = enumValue(d.logType, ['activity_log', 'special_log']);
      const logId = string(d.logId, 80);
      const hIndex = Number(d.historyRowIndex);
      const ver = s.logVersions.find(
        (v) => v.logId === logId && v.logType === logType && (hIndex < 0 || v.historyRowIndex === hIndex)
      );
      if (!ver || !ver.snapshot) bad('LOG_VERSION_NOT_FOUND', 404);
      const restored = structuredClone(ver.snapshot);
      restored.updatedAt = now;
      const list = logType === 'special_log' ? s.specialLogs : s.actionLogs;
      const idx = list.findIndex((x) => String(x.id) === logId);
      if (idx === -1) list.unshift(restored);
      else list[idx] = restored;
      entity = logId;
      label = String(restored.title || logId);
      break;
    }
    case 'asset.purge': {
      exact(d, ['id']);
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
        (r) => String(r.recycleRow) === target || String(r.snapshot?.id || r.snapshot?.logId || '') === target
      );
      if (rbIdx !== -1) {
        s.recycleBin.splice(rbIdx, 1);
        entity = target;
        label = `Purged #${target}`;
        break;
      }
      bad('ASSET_NOT_FOUND', 404);
      break;
    }
    case 'changeLog.delete': {
      exact(d, ['logId']);
      const logId = string(d.logId, 80);
      const idx = s.changeProposals.findIndex((p) => String(p.logId) === logId);
      if (idx === -1) bad('PROPOSAL_NOT_FOUND', 404);
      const prop = s.changeProposals[idx];
      if (/^CHG-ARIANE-/i.test(logId) || prop.officialImportReceipt) {
        bad('OFFICIAL_IMPORT_RECEIPT_IMMUTABLE', 403);
      }
      s.changeProposals.splice(idx, 1);
      const nextRow = s.recycleBin.reduce((m, r) => Math.max(m, Number(r.recycleRow) || 0), 0) + 1;
      s.recycleBin.unshift({
        recycleRow: nextRow,
        logType: 'change_log',
        deletedAt: now,
        snapshot: structuredClone(prop),
      });
      s.recycleBin = s.recycleBin.slice(0, 200);
      entity = logId;
      label = `Deleted audit log ${logId}`;
      break;
    }
    case 'changeLog.clear': {
      exact(d, []);
      const kept = [];
      const moved = [];
      for (const prop of s.changeProposals) {
        if (/^CHG-ARIANE-/i.test(String(prop.logId || '')) || prop.officialImportReceipt) {
          kept.push(prop);
        } else {
          moved.push(prop);
        }
      }
      let nextRow = s.recycleBin.reduce((m, r) => Math.max(m, Number(r.recycleRow) || 0), 0) + 1;
      for (const prop of moved) {
        s.recycleBin.unshift({
          recycleRow: nextRow++,
          logType: 'change_log',
          deletedAt: now,
          snapshot: structuredClone(prop),
        });
      }
      s.changeProposals = kept;
      s.recycleBin = s.recycleBin.slice(0, 200);
      entity = null;
      label = `Cleared ${moved.length} audit log(s)`;
      break;
    }
    case 'changeLog.deleteBatch': {
      exact(d, ['logIds']);
      if (!Array.isArray(d.logIds) || d.logIds.length === 0 || d.logIds.length > 200) {
        bad('INVALID_INPUT');
      }
      const cleanIds = [...new Set(d.logIds.map((x) => string(x, 80, false)).filter(Boolean))];
      if (cleanIds.length === 0) bad('INVALID_INPUT');
      const idSet = new Set(cleanIds);
      const kept = [];
      const moved = [];
      let protectedCount = 0;
      for (const prop of s.changeProposals) {
        const pid = String(prop.logId || '');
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
        if (protectedCount > 0) bad('OFFICIAL_IMPORT_RECEIPT_IMMUTABLE', 403);
        bad('PROPOSAL_NOT_FOUND', 404);
      }
      let nextRow = s.recycleBin.reduce((m, r) => Math.max(m, Number(r.recycleRow) || 0), 0) + 1;
      for (const prop of moved) {
        s.recycleBin.unshift({
          recycleRow: nextRow++,
          logType: 'change_log',
          deletedAt: now,
          snapshot: structuredClone(prop),
        });
      }
      s.changeProposals = kept;
      s.recycleBin = s.recycleBin.slice(0, 200);
      entity = moved.length === 1 ? String(moved[0].logId) : null;
      label = `Deleted ${moved.length} audit log(s)`;
      break;
    }
    case 'asset.bulkUpdate': {
      exact(d, ['ids', 'updates', 'unassignIfNeeded']);
      if (!Array.isArray(d.ids) || d.ids.length === 0 || d.ids.length > 200) bad('INVALID_INPUT');
      if (!plain(d.updates)) bad('INVALID_INPUT');
      if (typeof d.unassignIfNeeded !== 'boolean') bad('INVALID_INPUT');
      const allowedUpdateKeys = ['site', 'location', 'status', 'lastDeviceHealthCheckDate', 'verifyRequired'];
      const uKeys = Object.keys(d.updates);
      if (uKeys.length === 0 || uKeys.some((k) => !allowedUpdateKeys.includes(k))) bad('INVALID_INPUT');

      const hasSite = 'site' in d.updates;
      const hasLoc = 'location' in d.updates;
      const hasStatus = 'status' in d.updates;
      const hasHealthDate = 'lastDeviceHealthCheckDate' in d.updates;
      const hasVerify = 'verifyRequired' in d.updates;

      const cleanSite = hasSite ? string(d.updates.site, 80, true) : null;
      const cleanLoc = hasLoc ? string(d.updates.location, 120, false) : null;
      const cleanStatus = hasStatus ? enumValue(d.updates.status, STATUSES) : null;
      const cleanHealthDate = hasHealthDate ? dateString(d.updates.lastDeviceHealthCheckDate) : null;
      const cleanVerify = hasVerify ? string(d.updates.verifyRequired, 80, false) : null;

      let updatedCount = 0;
      const seenAssetIds = new Set();
      for (const rawRef of d.ids) {
        const ref = string(rawRef, 120, false);
        if (!ref) continue;
        const refLow = ref.toLowerCase();
        const refNormTag = normalizeTag(ref);
        const a = active(s).find(
          (x) => x.id.toLowerCase() === refLow || (refNormTag && normalizeTag(x.tag) === refNormTag)
        );
        if (!a || seenAssetIds.has(a.id)) continue;
        seenAssetIds.add(a.id);

        if (hasStatus && cleanStatus === 'Checked out' && !a.staffId) continue;
        if (hasStatus && cleanStatus !== 'Checked out' && a.staffId && !d.unassignIfNeeded) continue;

        const before = structuredClone(a);
        const prevOwner = a.staffId ? s.staff.find((st) => st.id === a.staffId) : null;
        let unassignedNow = false;
        if (hasStatus && cleanStatus !== 'Checked out' && a.staffId && d.unassignIfNeeded) {
          a.staffId = null;
          a.department = '';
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
          changes.unshift({ field: 'Assigned to', oldValue: prevOwner?.name || '', newValue: '' });
        }
        if (changes.length > 0) {
          a.updatedAt = now;
          appendAssetAuditLog(s, a, 'Bulk Asset Update', changes, before, now, skipAudit);
          updatedCount += 1;
        }
      }
      s.changeProposals = capChangeProposals(s.changeProposals, 500);
      entity = null;
      label = `Bulk updated ${updatedCount} asset(s)`;
      break;
    }
    case 'staff.bulkReturn': {
      exact(d, ['staffId', 'returns', 'returnNote', 'offboardStaff']);
      const staff = pick(s.staff, id(d.staffId), 'STAFF_NOT_FOUND');
      if (!Array.isArray(d.returns) || d.returns.length === 0 || d.returns.length > 100) bad('INVALID_INPUT');
      const sharedNote = multiline(d.returnNote ?? '', 1000, false);
      const offboardStaff = d.offboardStaff === true;
      const returnStatuses = ['Available', 'In repair', 'Broken'];
      const dateStr = String(now).slice(0, 10);

      let returnedCount = 0;
      const seenAssetIds = new Set();
      for (const item of d.returns) {
        if (!plain(item)) bad('INVALID_INPUT');
        const assetRef = string(item.assetId ?? '', 120, false);
        if (!assetRef) continue;
        const targetStatus = returnStatuses.includes(item.targetStatus) ? item.targetStatus : 'Available';
        const noteText = multiline(item.note ?? sharedNote, 1000, false);
        const refLow = assetRef.toLowerCase();
        const refNormTag = normalizeTag(assetRef);
        const a = active(s).find(
          (x) => (x.id.toLowerCase() === refLow || (refNormTag && normalizeTag(x.tag) === refNormTag)) && x.staffId === staff.id
        );
        if (!a || seenAssetIds.has(a.id)) continue;
        seenAssetIds.add(a.id);

        const before = structuredClone(a);
        const stamp = `[Return ${dateStr} from ${staff.name}]${noteText ? `: ${noteText}` : ''}`;
        const combinedNotes = [String(a.notes || '').trim(), stamp].filter(Boolean).join('\n').slice(0, 2000);
        a.staffId = null;
        a.status = targetStatus;
        a.department = '';
        a.notes = combinedNotes;
        a.updatedAt = now;
        assignmentInvariant(a);

        const changes = [
          { field: 'Assigned to', oldValue: staff.name, newValue: '' },
          ...diffRecords(before, a, ASSET_DIFF_FIELDS),
        ];
        appendAssetAuditLog(s, a, 'Bulk Offboarding Return', changes, before, now, skipAudit);
        returnedCount += 1;
      }

      let offboarded = false;
      if (offboardStaff && returnedCount > 0 && staff.status !== 'Offboarded') {
        const remaining = active(s).filter((a) => a.staffId === staff.id).length;
        if (remaining === 0) {
          const beforeStaff = structuredClone(staff);
          staff.status = 'Offboarded';
          staff.updatedAt = now;
          const staffChanges = diffRecords(beforeStaff, staff, STAFF_DIFF_FIELDS);
          appendStaffAuditLog(s, staff, 'OFFBOARD', staffChanges, `Offboarded ${staff.name} after returning ${returnedCount} device(s)`, now);
          offboarded = true;
        }
      }
      s.changeProposals = capChangeProposals(s.changeProposals, 500);
      entity = staff.id;
      label = `Returned ${returnedCount} asset(s) from ${staff.name}${offboarded ? ' (Offboarded)' : ''}`;
      break;
    }
    case 'asset.swap': {
      exact(d, ['staffId', 'oldAssetId', 'newAssetId', 'oldTargetStatus', 'note']);
      const staff = pick(s.staff, id(d.staffId), 'STAFF_NOT_FOUND');
      if (staff.status !== 'Active') bad('STAFF_OFFBOARDED', 409);
      const oldAsset = pick(active(s), id(d.oldAssetId), 'ASSET_NOT_FOUND');
      const newAsset = pick(active(s), id(d.newAssetId), 'ASSET_NOT_FOUND');
      if (oldAsset.id === newAsset.id) bad('INVALID_INPUT');
      if (oldAsset.staffId !== staff.id) bad('NOT_ASSIGNED', 409);
      if (newAsset.staffId || newAsset.status !== 'Available') bad('ASSET_NOT_ASSIGNABLE', 409);
      const oldTargetStatus = enumValue(d.oldTargetStatus, ['Available', 'In repair', 'Broken']);
      const cleanNote = multiline(d.note ?? '', 1000, false);
      const dateStr = String(now).slice(0, 10);

      const beforeOld = structuredClone(oldAsset);
      const oldStamp = `[Swap ${dateStr} -> replaced by ${newAsset.tag} for ${staff.name}]${cleanNote ? `: ${cleanNote}` : ''}`;
      oldAsset.staffId = null;
      oldAsset.status = oldTargetStatus;
      oldAsset.department = '';
      oldAsset.notes = [String(oldAsset.notes || '').trim(), oldStamp].filter(Boolean).join('\n').slice(0, 2000);
      oldAsset.updatedAt = now;
      assignmentInvariant(oldAsset);
      appendAssetAuditLog(
        s,
        oldAsset,
        'Asset Swap — Return Old',
        [
          { field: 'Assigned to', oldValue: staff.name, newValue: '' },
          ...diffRecords(beforeOld, oldAsset, ASSET_DIFF_FIELDS),
        ],
        beforeOld,
        now,
        skipAudit
      );

      const beforeNew = structuredClone(newAsset);
      const newStamp = `[Swap ${dateStr} <- replacing ${oldAsset.tag} for ${staff.name}]${cleanNote ? `: ${cleanNote}` : ''}`;
      newAsset.staffId = staff.id;
      newAsset.status = 'Checked out';
      newAsset.department = staff.department;
      newAsset.notes = [String(newAsset.notes || '').trim(), newStamp].filter(Boolean).join('\n').slice(0, 2000);
      newAsset.updatedAt = now;
      assignmentInvariant(newAsset);
      appendAssetAuditLog(
        s,
        newAsset,
        'Asset Swap — Assign New',
        [
          { field: 'Assigned to', oldValue: '', newValue: staff.name },
          ...diffRecords(beforeNew, newAsset, ASSET_DIFF_FIELDS),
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
    case 'system.compact': {
      exact(d, ['pruneExpiredSessions', 'pruneOldReconciliations']);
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
      const liveLogIds = new Set([
        ...s.actionLogs.map((l) => String(l.id)),
        ...s.specialLogs.map((l) => String(l.id)),
      ]);
      s.logVersions = s.logVersions.filter((v) => liveLogIds.has(String(v.logId))).slice(0, 500);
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
    case 'recycleBin.restore': {
      exact(d, ['ref']);
      const target = string(d.ref, 120);
      const rbIdx = s.recycleBin.findIndex(
        (r) => String(r.recycleRow) === target || String(r.snapshot?.id || r.snapshot?.logId || '') === target
      );
      if (rbIdx === -1) bad('ASSET_NOT_FOUND', 404);
      const [entry] = s.recycleBin.splice(rbIdx, 1);
      const restored = structuredClone(entry.snapshot || {});
      if (entry.logType === 'change_log') {
        if (!s.changeProposals.some((p) => String(p.logId) === String(restored.logId))) {
          s.changeProposals.unshift(restored);
        }
        s.changeProposals = capChangeProposals(s.changeProposals, 500);
        entity = String(restored.logId || entry.recycleRow);
        label = `Restored audit log ${entity}`;
        break;
      }
      restored.updatedAt = now;
      const list = entry.logType === 'special_log' ? s.specialLogs : s.actionLogs;
      if (!list.some((x) => String(x.id) === String(restored.id))) {
        list.unshift(restored);
      }
      entity = String(restored.id || entry.recycleRow);
      label = String(restored.title || `Restored #${entry.recycleRow}`);
      break;
    }
    case 'recycleBin.empty': {
      exact(d, []);
      const removedCount = s.assets.filter((a) => a.deletedAt).length + s.recycleBin.length;
      s.assets = s.assets.filter((a) => !a.deletedAt);
      s.recycleBin = [];
      entity = null;
      label = `Emptied ${removedCount} record(s)`;
      break;
    }
    case 'hardware.apply': {
      exact(d, ['hardware', 'label', 'entityId', 'assetJournalAppend']);
      if (!plain(d.hardware)) bad('INVALID_INPUT');
      const hwLabel = string(d.label, 200, true);
      s.hardware = { ...structuredClone(DEFAULT_HARDWARE), ...structuredClone(d.hardware) };
      if (d.assetJournalAppend !== null) {
        if (!plain(d.assetJournalAppend)) bad('INVALID_INPUT');
        const { assetId, entry } = d.assetJournalAppend;
        const asset = s.assets.find((a) => a.id === assetId && !a.deletedAt);
        if (!asset) bad('ASSET_NOT_FOUND', 404);
        if (!Array.isArray(asset.journal)) asset.journal = [];
        asset.journal.unshift(structuredClone(entry));
        asset.journal = asset.journal.slice(0, JOURNAL_LIMIT);
        asset.updatedAt = now;
      }
      entity = d.entityId === null ? null : string(d.entityId, 120, false);
      label = hwLabel;
      break;
    }
    case 'settings.update': {
      exact(d, ['sites', 'categories', 'departments', 'locations']);
      s.settings = {
        sites: dedupeVocab(d.sites),
        categories: dedupeVocab(d.categories),
        departments: dedupeVocab(d.departments),
        locations: dedupeVocab(d.locations),
      };
      label = 'Workspace settings';
      break;
    }
    default:
      bad('UNKNOWN_COMMAND');
  }

  s.revision++;
  s.activity.unshift({ id: randomUUID(), at: now, action: v.command.type, entityId: entity, label });
  s.activity = s.activity.slice(0, 250);
  const receipt = { id: v.requestId, digest, revision: s.revision, entityId: entity };
  s.receipts.unshift(receipt);
  s.receipts = s.receipts.slice(0, 256);
  return { state: s, receipt, replay: false };
}

export function syntheticState() {
  const now = '2026-01-01T00:00:00.000Z';
  const staff = [
    {
      id: '10000000-0000-4000-8000-000000000001',
      name: 'An Demo',
      email: 'an@example.invalid',
      staffCode: 'SR-001',
      site: 'Demo Office A',
      department: 'Design',
      title: 'Designer',
      employmentType: 'Full-time',
      level: 'L3',
      seniority: 'Mid',
      reportingManager: 'Lead Demo',
      managerEmail: 'lead@example.invalid',
      region: 'APAC',
      status: 'Active',
      updatedAt: now,
    },
    {
      id: '10000000-0000-4000-8000-000000000002',
      name: 'Binh Demo',
      email: 'binh@example.invalid',
      staffCode: 'SR-002',
      site: 'Demo Office B',
      department: 'Operations',
      title: 'QA',
      employmentType: 'Full-time',
      level: 'L2',
      seniority: 'Junior',
      reportingManager: 'Ops Lead',
      managerEmail: 'ops@example.invalid',
      region: 'LATAM',
      status: 'Active',
      updatedAt: now,
    },
    {
      id: '10000000-0000-4000-8000-000000000003',
      name: 'Case Demo',
      email: 'case@example.invalid',
      staffCode: 'SR-003',
      site: 'Demo Office A',
      department: 'Operations',
      title: 'Admin',
      employmentType: 'Contractor',
      level: 'L2',
      seniority: 'Mid',
      reportingManager: 'Ops Lead',
      managerEmail: 'ops@example.invalid',
      region: 'APAC',
      status: 'Offboarded',
      updatedAt: now,
    },
  ];
  const rows = [
    ['DEMO-001', 'Laptop', 'Dell', 'Latitude 5440', 'Demo Office A', 'Available', null, '', '2025-03-15', 1800, 'Good'],
    ['DEMO-002', 'Laptop', 'Apple', 'MacBook Air M3', 'Demo Office A', 'Checked out', staff[0].id, 'Design', '2024-11-01', 2400, 'Excellent'],
    ['DEMO-003', 'Monitor', 'Dell', 'U2723QE', 'Demo Office B', 'Checked out', staff[1].id, 'Operations', '2024-06-10', 950, 'Good'],
    ['DEMO-004', 'PC', 'HP', 'EliteDesk', 'Demo Office A', 'In repair', null, '', '2022-05-20', 1400, 'Fair'],
    ['DEMO-005', 'Laptop', 'ASUS', 'ExpertBook', 'Demo Office B', 'Available', null, '', '2025-01-12', 1650, 'Good'],
    ['DEMO-006', 'Monitor', 'LG', '27UN850', 'Demo Office A', 'Available', null, '', '2023-08-01', 780, 'Good'],
    ['DEMO-007', 'Laptop', 'Lenovo', 'ThinkPad T14', 'Demo Office B', 'Broken', null, '', '2021-09-01', 1900, 'Poor'],
  ];
  const assets = rows.map(([tag, category, brand, model, site, status, staffId, department, purchaseDate, cost, condition], i) => ({
    id: '20000000-0000-4000-8000-' + String(i + 1).padStart(12, '0'),
    tag,
    serial: 'SYNTHETIC-' + String(i + 1).padStart(3, '0'),
    category,
    brand,
    model,
    site,
    location: 'Demo office',
    department,
    status,
    staffId,
    purchaseDate,
    cost,
    condition,
    verifyRequired: '',
    replacementFixing: '',
    eventDates: '',
    eventDueDate: '',
    lastDeviceHealthCheckDate: '2026-01-01',
    performanceRate: 92,
    deviceHealthCheckNote: '',
    notes: 'Synthetic example',
    journal: i === 1 ? [{ id: '30000000-0000-4000-8000-000000000001', at: now, kind: 'note', text: 'Initial synthetic intake check passed.', previousSpec: '', newSpec: '', reason: '' }] : [],
    deletedAt: null,
    updatedAt: now,
  }));
  return {
    schema: 3,
    revision: 1,
    assets,
    staff,
    activity: [],
    receipts: [],
    settings: structuredClone(DEFAULT_SETTINGS),
    changeProposals: [],
    staffChangeLogs: [],
    assetNotes: [],
    actionLogs: [],
    specialLogs: [],
    logVersions: [],
    dismissedNotifications: [],
    recycleBin: [],
    reconciliationSessions: [],
    importProfiles: [],
    staffImportSessions: [],
    arianeImportSessions: [],
    hardware: structuredClone(DEFAULT_HARDWARE),
  };
}
