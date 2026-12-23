export function findAsset(assets, ref, includeDeleted = false) {
  if (!ref) return null;
  const target = String(ref).trim().toLowerCase();
  return (
    assets.find(
      (a) => (includeDeleted || !a.deletedAt) && (a.id.toLowerCase() === target || a.tag.toLowerCase() === target)
    ) || null
  );
}

export function findStaff(staffList, ref) {
  if (!ref) return null;
  const target = String(ref).trim().toLowerCase();
  return (
    staffList.find(
      (s) =>
        s.id.toLowerCase() === target ||
        s.email.toLowerCase() === target ||
        (s.staffCode && s.staffCode.toLowerCase() === target)
    ) || null
  );
}

export function findStaffByAny(staffList, ref) {
  if (!ref) return null;
  const target = String(ref).trim().toLowerCase();
  if (!target) return null;
  return (
    staffList.find(
      (s) =>
        s.id.toLowerCase() === target ||
        s.email.toLowerCase() === target ||
        (s.staffCode && s.staffCode.toLowerCase() === target) ||
        s.name.trim().toLowerCase() === target
    ) || null
  );
}

export const UNASSIGNED_SENTINELS = new Set(['unassigned', 'none', '-', 'n/a']);

export function resolveStaffExact(staffList, ref) {
  if (!ref) return { staff: null, ambiguous: false };
  const target = String(ref).trim().toLowerCase();
  if (!target) return { staff: null, ambiguous: false };
  const exact = staffList.find(
    (s) =>
      s.id.toLowerCase() === target ||
      s.email.toLowerCase() === target ||
      (s.staffCode && s.staffCode.toLowerCase() === target)
  );
  if (exact) return { staff: exact, ambiguous: false };
  const byName = staffList.filter((s) => s.name.trim().toLowerCase() === target);
  if (byName.length === 1) return { staff: byName[0], ambiguous: false };
  if (byName.length > 1) return { staff: null, ambiguous: true };
  return { staff: null, ambiguous: false };
}

function parseOptionalNumeric(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string') {
    const trimmed = v.trim();
    if (!trimmed) return null;
    const cleaned = trimmed.replace(/^\$\s*/, '').replace(/,/g, '').replace(/\s*%$/, '');
    return cleaned ? Number(cleaned) : NaN;
  }
  return Number(v);
}

export function toAssetFields(raw = {}, base = {}) {
  const costRaw = raw.cost ?? base.cost ?? null;
  const perfRaw = raw.performanceRate ?? base.performanceRate ?? null;
  return {
    tag: String(raw.tag ?? raw.assetTag ?? raw['Asset Tag ID'] ?? base.tag ?? ''),
    serial: String(raw.serial ?? raw.serialNo ?? raw.serialNumber ?? raw['Serial No'] ?? base.serial ?? ''),
    category: String(raw.category ?? base.category ?? 'Laptop'),
    brand: String(raw.brand ?? base.brand ?? ''),
    model: String(raw.model ?? raw.deviceName ?? raw.description ?? raw['Description / Model'] ?? base.model ?? ''),
    site: String(raw.site ?? base.site ?? 'Demo Office A'),
    location: String(raw.location ?? base.location ?? ''),
    department: String(raw.department ?? raw.dept ?? raw.userDepartment ?? base.department ?? ''),
    status: String(raw.status ?? base.status ?? 'Available'),
    purchaseDate: String(raw.purchaseDate ?? base.purchaseDate ?? ''),
    cost: parseOptionalNumeric(costRaw),
    condition: String(raw.condition ?? base.condition ?? ''),
    verifyRequired: String(raw.verifyRequired ?? base.verifyRequired ?? ''),
    replacementFixing: String(raw.replacementFixing ?? base.replacementFixing ?? ''),
    eventDates: String(raw.eventDates ?? base.eventDates ?? ''),
    eventDueDate: String(raw.eventDueDate ?? base.eventDueDate ?? ''),
    lastDeviceHealthCheckDate: String(raw.lastDeviceHealthCheckDate ?? base.lastDeviceHealthCheckDate ?? ''),
    performanceRate: parseOptionalNumeric(perfRaw),
    deviceHealthCheckNote: String(raw.deviceHealthCheckNote ?? base.deviceHealthCheckNote ?? ''),
    notes: String(raw.notes ?? base.notes ?? ''),
  };
}

export function toStaffFields(raw = {}, base = {}) {
  return {
    name: String(raw.name ?? raw.fullName ?? base.name ?? ''),
    email: String(raw.email ?? base.email ?? ''),
    staffCode: String(raw.staffCode ?? base.staffCode ?? ''),
    site: String(raw.site ?? base.site ?? 'Demo Office A'),
    department: String(raw.department ?? base.department ?? ''),
    title: String(raw.title ?? base.title ?? ''),
    employmentType: String(raw.employmentType ?? base.employmentType ?? ''),
    level: String(raw.level ?? base.level ?? ''),
    seniority: String(raw.seniority ?? base.seniority ?? ''),
    reportingManager: String(raw.reportingManager ?? base.reportingManager ?? ''),
    managerEmail: String(raw.managerEmail ?? base.managerEmail ?? ''),
    region: String(raw.region ?? base.region ?? ''),
    status: String(raw.status ?? base.status ?? 'Active'),
  };
}

export const DIRECT_FIELD_MAP = {
  Tag: 'tag',
  'Asset Tag ID': 'tag',
  'Serial No': 'serial',
  Serial: 'serial',
  Category: 'category',
  Brand: 'brand',
  Model: 'model',
  'Description / Model': 'model',
  Site: 'site',
  Location: 'location',
  Department: 'department',
  Status: 'status',
  'Purchase Date': 'purchaseDate',
  Cost: 'cost',
  'Cost (NZD)': 'cost',
  Condition: 'condition',
  'Verify Required': 'verifyRequired',
  'Replacement/Fixing': 'replacementFixing',
  'Event Dates': 'eventDates',
  'Event Due Date': 'eventDueDate',
  'Last Device Health Check Date': 'lastDeviceHealthCheckDate',
  'Performance Rate (%)': 'performanceRate',
  'Device Health Check Note': 'deviceHealthCheckNote',
  Notes: 'notes',
};

const LOWER_DIRECT_FIELD_MAP = Object.fromEntries(
  Object.entries(DIRECT_FIELD_MAP).map(([k, v]) => [k.trim().toLowerCase(), v])
);

export const EDITABLE_ASSET_FIELDS = new Set([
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
]);

export function resolveDirectFieldKey(rawField, _asset = {}) {
  const trimmed = String(rawField || '').trim();
  if (!trimmed) return null;
  if (Object.hasOwn(DIRECT_FIELD_MAP, trimmed)) return DIRECT_FIELD_MAP[trimmed];
  const lower = trimmed.toLowerCase();
  if (Object.hasOwn(LOWER_DIRECT_FIELD_MAP, lower)) return LOWER_DIRECT_FIELD_MAP[lower];
  if (EDITABLE_ASSET_FIELDS.has(trimmed)) return trimmed;
  return null;
}
