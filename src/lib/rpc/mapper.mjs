import { STATUSES, computeLifecycle } from '../domain.mjs';

export function mapAssetToLegacy(asset, staffMap = new Map()) {
  const owner = asset.staffId ? staffMap.get(asset.staffId) : null;
  const life = computeLifecycle(asset);
  const assignedUser = owner ? owner.name : 'Unassigned';
  const userEmail = owner ? owner.email : '';
  const fieldMap = {
    'Asset Tag ID': asset.tag,
    'Serial No': asset.serial || '',
    Category: asset.category,
    Brand: asset.brand || '',
    'Description / Model': asset.model,
    Site: asset.site,
    Location: asset.location || '',
    Department: asset.department || '',
    Status: asset.status,
    'Assigned to': assignedUser,
    'User Email': userEmail,
    'Purchase Date': asset.purchaseDate || '',
    'Cost (NZD)': asset.cost !== null && asset.cost !== undefined ? String(asset.cost) : '',
    Condition: asset.condition || '',
    'Verify Required': asset.verifyRequired || '',
    'Replacement/Fixing': asset.replacementFixing || '',
    'Event Dates': asset.eventDates || '',
    'Event Due Date': asset.eventDueDate || '',
    'Last Device Health Check Date': asset.lastDeviceHealthCheckDate || '',
    'Performance Rate (%)': asset.performanceRate !== null && asset.performanceRate !== undefined ? String(asset.performanceRate) : '',
    'Device Health Check Note': asset.deviceHealthCheckNote || '',
    Notes: asset.notes || '',
  };
  return {
    id: asset.id,
    tag: asset.tag,
    serial: asset.serial || '',
    serialNo: asset.serial || '',
    serialNumber: asset.serial || '',
    category: asset.category,
    normalizedCategory: asset.category,
    brand: asset.brand || '',
    model: asset.model,
    deviceName: asset.model,
    description: asset.model,
    site: asset.site,
    location: asset.location || '',
    department: asset.department || '',
    dept: asset.department || '',
    userDepartment: asset.department || '',
    status: asset.status,
    staffId: asset.staffId || '',
    assignedUser,
    assignedTo: assignedUser,
    userEmail,
    purchaseDate: asset.purchaseDate || '',
    cost: asset.cost ?? null,
    condition: asset.condition || '',
    verifyRequired: asset.verifyRequired || '',
    replacementFixing: asset.replacementFixing || '',
    eventDates: asset.eventDates || '',
    eventDueDate: asset.eventDueDate || '',
    lastDeviceHealthCheckDate: asset.lastDeviceHealthCheckDate || '',
    performanceRate: asset.performanceRate ?? null,
    deviceHealthCheckNote: asset.deviceHealthCheckNote || '',
    notes: asset.notes || '',
    journal: Array.isArray(asset.journal) ? asset.journal : [],
    lifecycleStatus: life.stage,
    usefulLifeYears: life.usefulLifeYears,
    ageYears: life.ageYears,
    bookValueEndYear: life.bookValue,
    deletedAt: asset.deletedAt || null,
    updatedAt: asset.updatedAt || '',
    fieldMap,
  };
}

export function mapStaffToLegacy(s) {
  return {
    id: s.id,
    staffId: s.id,
    staffCode: s.staffCode || '',
    employeeIdCode: s.staffCode || '',
    name: s.name,
    fullName: s.name,
    email: s.email,
    site: s.site,
    sites: s.site ? [s.site] : [],
    department: s.department || '',
    departments: s.department ? [s.department] : [],
    title: s.title || '',
    titles: s.title ? [s.title] : [],
    employmentType: s.employmentType || '',
    level: s.level || '',
    seniority: s.seniority || '',
    reportingManager: s.reportingManager || '',
    managerEmail: s.managerEmail || '',
    region: s.region || '',
    status: s.status,
    rowCount: 1,
    isMultiRow: false,
    updatedAt: s.updatedAt || '',
  };
}

export function mapActivityToLegacy(entry) {
  const isAssetAction = String(entry.action || '').startsWith('asset.');
  return {
    id: entry.id,
    logId: entry.id,
    timestamp: entry.at,
    date: String(entry.at || '').slice(0, 10),
    action: entry.action,
    type: entry.action,
    title: entry.action || 'Activity',
    assetTag: isAssetAction ? entry.label || '' : '',
    assets: isAssetAction ? entry.label || '' : '',
    assetId: isAssetAction ? entry.entityId || null : null,
    entityId: entry.entityId || null,
    site: '',
    notes: entry.label || '',
    rawDesc: entry.label || '',
    status: 'Confirmed & Applied',
    description: `${entry.action}: ${entry.label || ''}`,
  };
}

export function mapSettingsToLegacy(settings) {
  return {
    sites: settings?.sites || [],
    categories: settings?.categories || [],
    departments: settings?.departments || [],
    locations: settings?.locations || [],
    statuses: STATUSES,
  };
}
