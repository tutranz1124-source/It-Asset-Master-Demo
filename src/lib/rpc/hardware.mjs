import { createHash, randomUUID } from 'node:crypto';
import { computeLifecycle } from '../domain.mjs';

const INACTIVE_FLEET_STATUSES = new Set(['Retired', 'Disposed', 'Sold']);

const FOCUSED_CATEGORIES = new Set([
  'Laptop', 'Desktop', 'Workstation', 'MacBook', 'Mac Studio', 'Mac Mini', 'iMac',
  'Computer', 'Notebook', 'Monitor', 'Display', 'Server',
]);

const COMPUTING_CATEGORIES = new Set([
  'Laptop', 'Desktop', 'Workstation', 'MacBook', 'Mac Studio', 'Mac Mini', 'iMac',
  'Computer', 'Notebook', 'Server',
]);

const BUILTIN_COMPONENTS = [
  { componentId: 'battery', label: 'battery', categories: [], builtin: true },
  { componentId: 'storage', label: 'storage', categories: [], builtin: true },
  { componentId: 'memory', label: 'memory', categories: [], builtin: true },
  { componentId: 'cpu', label: 'cpu', categories: [], builtin: true },
  { componentId: 'gpu', label: 'gpu', categories: [], builtin: true },
];

const JOURNAL_CATEGORIES = [
  { categoryId: 'upgrade', label: 'Upgrade' },
  { categoryId: 'maintenance', label: 'Maintenance' },
  { categoryId: 'health', label: 'Health Check' },
  { categoryId: 'custom', label: 'Custom' },
];

const DEFAULT_ROLES = [
  { roleId: 'ad', label: 'AD (Art Director)', builtIn: true, archived: false },
  { roleId: 'designer', label: 'Designer', builtIn: true, archived: false },
  { roleId: 'retoucher', label: 'Retoucher', builtIn: true, archived: false },
  { roleId: '3d_designer', label: '3D Designer', builtIn: true, archived: false },
  { roleId: 'ugc', label: 'UGC', builtIn: true, archived: false },
  { roleId: 'qa_traffic', label: 'QA/Traffic', builtIn: true, archived: false },
  { roleId: 'admin_team', label: 'Admin team', builtIn: true, archived: false },
];

const SENIORITY_LABELS = {
  intern: 'Intern',
  junior: 'Junior',
  intermediate: 'Intermediate',
  senior: 'Senior',
};

const DEFAULT_POLICY = {
  version: 1,
  freshDays: 90,
  serviceLifeEstimatePercent: 75,
  classes: {
    laptop: { categories: ['Laptop', 'MacBook', 'Notebook'], components: ['battery', 'storage', 'memory', 'cpu'] },
    desktop: { categories: ['Desktop', 'Workstation', 'Mac Studio', 'Mac Mini', 'iMac', 'Server'], components: ['storage', 'memory', 'cpu'] },
    other: { categories: ['Monitor', 'Display'], components: ['storage', 'memory'] },
  },
};

function defaultImpactSuggestions() {
  const s = {
    enabled: true,
    cap: 20,
    secondaryPercent: 50,
    'type.memory': true,
    'type.storage': true,
    'type.battery': true,
  };
  const rows = [
    ['ram8to16', 'ram', '8 GB', '16 GB', 12],
    ['ram16to24', 'ram', '16 GB', '24 GB', 6],
    ['ram16to32', 'ram', '16 GB', '32 GB', 10],
    ['ram32to64', 'ram', '32 GB', '64 GB', 5],
    ['diskToSsd', 'medium', 'HDD', 'SSD', 15],
    ['sataToNvme', 'medium', 'SATA SSD', 'NVMe SSD', 3],
    ['expansionPressure', 'shortage', null, null, 3],
    ['expansionNoPressure', 'noShortage', null, null, 0],
    ['batteryReplacement', 'battery', null, null, 0],
  ];
  for (const [id, kind, before, after, percent] of rows) {
    s[`${id}.kind`] = kind;
    if (before) s[`${id}.before`] = before;
    if (after) s[`${id}.after`] = after;
    s[`${id}.percent`] = percent;
    s[`${id}.enabled`] = true;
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
  const clean = String(ref || '').trim();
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
  if (raw === undefined || raw === null || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) return null;
  return n;
}

function getHardwareState(state) {
  const hw = state.hardware && typeof state.hardware === 'object' ? state.hardware : {};
  return {
    roles: Array.isArray(hw.roles) ? hw.roles : [],
    policies: hw.policies && typeof hw.policies === 'object' ? hw.policies : {},
    titleMappings: hw.titleMappings && typeof hw.titleMappings === 'object' ? hw.titleMappings : {},
    titleDepartmentMappings: hw.titleDepartmentMappings && typeof hw.titleDepartmentMappings === 'object' ? hw.titleDepartmentMappings : {},
    seniorityMappings: hw.seniorityMappings && typeof hw.seniorityMappings === 'object' ? hw.seniorityMappings : {},
    staffMappings: hw.staffMappings && typeof hw.staffMappings === 'object' ? hw.staffMappings : {},
    assessments: hw.assessments && typeof hw.assessments === 'object' ? hw.assessments : {},
    physicalConditions: hw.physicalConditions && typeof hw.physicalConditions === 'object' ? hw.physicalConditions : {},
    deviceSpecifications: hw.deviceSpecifications && typeof hw.deviceSpecifications === 'object' ? hw.deviceSpecifications : {},
    workContexts: hw.workContexts && typeof hw.workContexts === 'object' ? hw.workContexts : {},
    upgrades: hw.upgrades && typeof hw.upgrades === 'object' ? hw.upgrades : {},
    journalEntries: hw.journalEntries && typeof hw.journalEntries === 'object' ? hw.journalEntries : {},
    requests: Array.isArray(hw.requests) ? hw.requests : [],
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
  const stored = hw.policies?.workload && typeof hw.policies.workload === 'object' ? hw.policies.workload : {};
  const roleMap = {};
  for (const r of roles) {
    roleMap[r.roleId] = { label: r.label, archived: Boolean(r.archived), baseline: {}, seniorities: {} };
  }
  return {
    version: Number(stored.version || 0),
    global: stored.global || {},
    roles: { ...roleMap, ...(stored.roles || {}) },
    seniorityLabels: SENIORITY_LABELS,
    comparators: stored.comparators || { cpu: {}, gpu: {} },
  };
}

function titleDeptPairKey(rawTitle, rawDepartment) {
  const t = String(rawTitle || '').trim().toLowerCase();
  const d = String(rawDepartment || '').trim().toLowerCase();
  return t && d ? JSON.stringify([t, d]) : '';
}

function impactScopeKey(scope, roleId, seniorityId) {
  if (scope === 'role') return `role:${roleId}`;
  if (scope === 'seniority') return `seniority:${roleId}:${seniorityId}`;
  return 'global';
}

function buildMappingView(staffList, storedMap, kind, sourceId = 'staff_directory') {
  const mapObj = storedMap && typeof storedMap === 'object' ? storedMap : {};
  const sourcesByKey = new Map();
  const blankStaffIds = [];

  for (const st of staffList) {
    let rawValue = '';
    let key = '';
    if (kind === 'title') {
      rawValue = String(st.title || '').trim();
      key = rawValue.toLowerCase();
    } else if (kind === 'titleDepartment') {
      const t = String(st.title || '').trim();
      const d = String(st.department || '').trim();
      if (t && d) {
        rawValue = `${t} / ${d}`;
        key = titleDeptPairKey(t, d);
      }
    } else {
      rawValue = String(st.seniority || st.level || '').trim();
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
        rawValues: new Set(),
        rawDepartments: new Set(),
        staffIds: new Set(),
        observations: [],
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
      rawDepartment: st.department || '',
    });
  }

  const allKeys = new Set([...sourcesByKey.keys(), ...Object.keys(mapObj)]);
  const mappings = [];
  const sources = [];

  for (const key of Array.from(allKeys).sort()) {
    const rec = mapObj[key] || null;
    const obs = sourcesByKey.get(key);
    const status = rec && (rec.roleId || rec.seniorityId) ? 'mapped' : 'unmapped';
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
      observations: obs ? obs.observations : [],
    });
  }

  return { sourceId, mappings, sources, blankStaffIds };
}

function resolveStaffWorkload(state, staff, hw, sourceId = 'staff_directory') {
  const staffMap = hw.staffMappings && typeof hw.staffMappings === 'object' ? hw.staffMappings : {};
  const titleMaps = hw.titleMappings && typeof hw.titleMappings === 'object' ? hw.titleMappings : {};
  const seniorMaps = hw.seniorityMappings && typeof hw.seniorityMappings === 'object' ? hw.seniorityMappings : {};
  const roles = getRoleCatalog(hw);
  const roleById = new Map(roles.map((r) => [r.roleId, r]));

  const direct = staffMap[staff.id] || null;
  const titleKey = String(staff.title || '').trim().toLowerCase();
  const titleDeptKey = titleDeptPairKey(staff.title, staff.department);
  const titleDeptMaps = hw.titleDepartmentMappings && typeof hw.titleDepartmentMappings === 'object' ? hw.titleDepartmentMappings : {};
  const seniorKey = String(staff.seniority || staff.level || '').trim().toLowerCase();

  let roleId = direct?.roleId || null;
  let roleStatus = roleId ? 'approved_staff_mapping' : 'unmapped';
  let roleProvenance = direct || null;

  if (!roleId && titleDeptKey && titleDeptMaps[titleDeptKey]?.roleId) {
    roleId = titleDeptMaps[titleDeptKey].roleId;
    roleStatus = 'approved_source_mapping';
    roleProvenance = [titleDeptMaps[titleDeptKey]];
  } else if (!roleId && titleKey && titleMaps[titleKey]?.roleId) {
    roleId = titleMaps[titleKey].roleId;
    roleStatus = 'approved_source_mapping';
    roleProvenance = [titleMaps[titleKey]];
  }
  if (roleId && (!roleById.has(roleId) || roleById.get(roleId).archived)) {
    roleId = null;
    roleStatus = 'role_unavailable';
  }

  let seniorityId = direct?.seniorityId || null;
  let seniorityStatus = seniorityId ? 'approved_staff_mapping' : 'unmapped';
  let seniorityProvenance = direct || null;

  if (!seniorityId && seniorKey && seniorMaps[seniorKey]?.seniorityId) {
    seniorityId = seniorMaps[seniorKey].seniorityId;
    seniorityStatus = 'approved_source_mapping';
    seniorityProvenance = [seniorMaps[seniorKey]];
  }
  if (seniorityId && !Object.hasOwn(SENIORITY_LABELS, seniorityId)) {
    seniorityId = null;
    seniorityStatus = 'mapping_conflict';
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
      title: staff.title || '',
      level: staff.level || '',
      seniority: staff.seniority || '',
      titleSources: titleKey ? [{ sourceKey: titleKey, rawValue: staff.title }] : [],
      senioritySources: seniorKey ? [{ sourceKey: seniorKey, rawValue: staff.seniority || staff.level }] : [],
      sourceHistory: [],
    },
  };
}

function evaluateAsset(state, asset, asOf, staffMap) {
  const hw = getHardwareState(state);
  const storedAssessments = Array.isArray(hw.assessments?.[asset.id])
    ? hw.assessments[asset.id]
    : hw.assessments?.[asset.id]
      ? [hw.assessments[asset.id]]
      : [];

  const storedPhysical = Array.isArray(hw.physicalConditions?.[asset.id])
    ? hw.physicalConditions[asset.id]
    : hw.physicalConditions?.[asset.id]
      ? [hw.physicalConditions[asset.id]]
      : [];
  const latestPhys = storedPhysical.length > 0 ? storedPhysical[storedPhysical.length - 1] : null;
  const physScore = latestPhys && typeof latestPhys.score === 'number' && Number.isFinite(latestPhys.score)
    ? latestPhys.score
    : null;
  const physicalCondition = latestPhys
    ? {
        state: physScore !== null ? 'assessed' : 'recorded',
        score: physScore,
        assessedOn: latestPhys.assessedOn || null,
        source: latestPhys.source || null,
      }
    : { state: 'unknown', score: null };

  const storedSpecs = Array.isArray(hw.deviceSpecifications?.[asset.id])
    ? hw.deviceSpecifications[asset.id]
    : hw.deviceSpecifications?.[asset.id]
      ? [hw.deviceSpecifications[asset.id]]
      : [];
  const latestSpec = storedSpecs.length > 0 ? storedSpecs[storedSpecs.length - 1] : null;
  const specEvidence = latestSpec ? 'recorded' : 'insufficient_data';
  const specObservedOn = latestSpec?.observedOn || null;

  const hwUpgrades = Array.isArray(hw.upgrades?.[asset.id])
    ? hw.upgrades[asset.id]
    : hw.upgrades?.[asset.id]
      ? [hw.upgrades[asset.id]]
      : [];
  const seenUpgradeIds = new Set(hwUpgrades.map((u) => u.eventId).filter(Boolean));
  const journalUpgrades = (Array.isArray(asset.journal) ? asset.journal : [])
    .filter((j) => (j.kind === 'upgrade' || j.type === 'Upgrade') && !seenUpgradeIds.has(j.id))
    .map((j) => ({
      eventId: j.id,
      assetId: asset.id,
      component: 'hardware',
      previous: j.previousSpec || '',
      next: j.newSpec || '',
      reason: j.reason || '',
      upgradedOn: (j.at || '').slice(0, 10) || null,
      source: 'journal',
      evidence: [j.text || 'Journal upgrade'],
      recordState: 'completed',
      followupStatus: 'none',
    }));
  const upgrades = [...hwUpgrades, ...journalUpgrades];

  const life = computeLifecycle(asset, asOf);
  let eolBucket = 'missing_eol';
  let approvedEol = null;
  let remainingDays = null;

  if (asset.purchaseDate) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(asset.purchaseDate);
    if (m) {
      const eolDate = new Date(Date.UTC(Number(m[1]) + life.usefulLifeYears, Number(m[2]) - 1, Number(m[3])));
      approvedEol = isoDate(eolDate);
      remainingDays = Math.round((eolDate.getTime() - asOf.getTime()) / 86400000);
      if (remainingDays < 0) eolBucket = 'past';
      else if (remainingDays <= 90) eolBucket = '3m';
      else if (remainingDays <= 180) eolBucket = '6m';
      else if (remainingDays <= 365) eolBucket = '12m';
      else eolBucket = 'later';
    }
  }

  const staff = asset.staffId ? staffMap.get(asset.staffId) : null;
  const workloadInfo = staff ? resolveStaffWorkload(state, staff, hw) : null;
  const hwWorkCtx = hw.workContexts?.[asset.id] || null;
  const effectiveRoleId = hwWorkCtx?.roleId || workloadInfo?.roleId || null;
  const effectiveSeniorityId = (hwWorkCtx?.roleId ? hwWorkCtx.seniorityId : null) || workloadInfo?.seniorityId || null;

  const hasAssessments = storedAssessments.length > 0;
  const hasPhysical = storedPhysical.length > 0;
  const conditionState = hasAssessments ? 'assessed' : hasPhysical ? 'provisional' : 'insufficient_data';
  const conditionScore = hasAssessments
    ? (storedAssessments[storedAssessments.length - 1].score ?? null)
    : physScore;
  const conditionStatus = hasAssessments
    ? (storedAssessments[storedAssessments.length - 1].status || 'healthy')
    : physScore !== null
      ? (physScore >= 75 ? 'healthy' : physScore >= 45 ? 'degraded' : 'critical')
      : 'unknown';
  const conditionSource = hasAssessments ? 'assessment' : hasPhysical ? 'physical_condition' : 'none';

  const lifecycleState = life.stage === 'Unknown'
    ? 'unknown'
    : life.stage === 'End of Life'
      ? 'threshold_reached'
      : 'within_threshold';

  const remainingYears = life.ageYears === null ? null : Number((life.usefulLifeYears - life.ageYears).toFixed(2));
  const readiness = !COMPUTING_CATEGORIES.has(asset.category) && !FOCUSED_CATEGORIES.has(asset.category)
    ? 'not_applicable'
    : effectiveRoleId
      ? 'insufficient_data'
      : 'not_configured';

  const evaluation = {
    assetId: asset.id,
    physicalCondition,
    condition: {
      state: conditionState,
      status: conditionStatus,
      score: conditionScore,
      inputs: storedAssessments,
    },
    lifecycle: {
      state: lifecycleState,
      stage: life.stage,
      usefulLifeYears: life.usefulLifeYears,
      ageYears: life.ageYears,
      remainingYears,
      bookValue: life.bookValue,
    },
    workload: {
      state: readiness,
      roleId: effectiveRoleId,
      seniorityId: effectiveSeniorityId,
      comparisons: [],
    },
    reviewSchedule: { dueCount: 0, soonCount: 0, missingCount: (hasAssessments || hasPhysical) ? 0 : 1, nextDueOn: null },
    upgradeFollowups: [],
    workloadPolicyVersion: Number(hw.policies?.workload?.version || 0),
    recommendation: {
      action: life.stage === 'End of Life' ? 'plan_replacement' : 'no_action',
      reason: life.stage === 'End of Life'
        ? 'Asset has reached configured useful life threshold.'
        : 'Insufficient or nominal hardware evidence.',
    },
    lastUpgrade: upgrades[0] || null,
    upgradeCount: upgrades.length,
    trends: [],
    trend: 'Insufficient comparable dated observations for a trend.',
  };

  return {
    assetId: asset.id,
    assetTag: asset.tag,
    tag: asset.tag,
    site: asset.site,
    category: asset.category,
    status: asset.status,
    staffId: asset.staffId || null,
    staffName: staff?.name || '',
    condition: conditionStatus,
    conditionEvidence: conditionState,
    conditionSource,
    staleComponents: [],
    conflictingComponents: [],
    invalidComponents: [],
    assignmentMissing: asset.status === 'Checked out' && !staff,
    readiness,
    roleId: effectiveRoleId,
    seniorityId: effectiveSeniorityId,
    comparisons: [],
    reviewPriority: life.stage === 'End of Life' ? 2 : 0,
    reviewReasons: life.stage === 'End of Life' ? [{ code: 'lifecycle_threshold', priority: 2 }] : [],
    scheduleReview: evaluation.reviewSchedule,
    lifecycleBaseline: { state: lifecycleState, remainingYears, purchasePrecision: asset.purchaseDate ? 'day' : 'missing', dateIssue: asset.purchaseDate ? null : 'missing' },
    approvedEol,
    eolBucket,
    remainingDays,
    serviceLifeEstimate: approvedEol,
    planIssue: approvedEol ? null : 'missing_plan',
    specEvidence,
    shortfallOrUnknownFields: [],
    specObservedOn,
    evaluation,
    upgrades,
    assessments: storedAssessments,
  };
}

function buildImpactView(hw, p, previewMode = false) {
  const scope = typeof p.scope === 'string' ? p.scope : 'global';
  if (!['global', 'role', 'seniority'].includes(scope)) {
    return { error: ['INVALID_SCHEMA', 'Scope and selectors must agree.'] };
  }
  const roleId = p.roleId ? String(p.roleId).trim() : null;
  const seniorityId = p.seniorityId ? String(p.seniorityId).trim() : null;
  if ((scope !== 'global') !== Boolean(roleId) || (scope === 'seniority') !== Boolean(seniorityId)) {
    return { error: ['INVALID_SCHEMA', 'Scope and selectors must agree.'] };
  }
  const roles = getRoleCatalog(hw);
  if (roleId && !roles.some((r) => r.roleId === roleId)) {
    return { error: ['ROLE_REFERENCE', 'Unknown canonical role.'] };
  }
  if (seniorityId && !Object.hasOwn(SENIORITY_LABELS, seniorityId)) {
    return { error: ['SENIORITY_REFERENCE', 'Unknown canonical seniority.'] };
  }
  const suggestions = defaultImpactSuggestions();
  const stored = hw.policies?.impact && typeof hw.policies.impact === 'object' ? hw.policies.impact : {};
  const scopeKey = impactScopeKey(scope, roleId, seniorityId);
  const globalVals = stored.global && typeof stored.global === 'object' ? stored.global : {};
  const roleVals = roleId && stored[`role:${roleId}`] && typeof stored[`role:${roleId}`] === 'object' ? stored[`role:${roleId}`] : {};
  const own = { ...(stored[scopeKey] || {}) };
  if (previewMode) {
    if (!p.patch || typeof p.patch !== 'object' || Array.isArray(p.patch)) {
      return { error: ['INVALID_SCHEMA', 'Submit 1-220 impact fields.'] };
    }
    const keys = Object.keys(p.patch);
    if (keys.length < 1 || keys.length > 220) {
      return { error: ['INVALID_SCHEMA', 'Submit 1-220 impact fields.'] };
    }
    for (const k of keys) {
      if (p.patch[k] === 'inherit') delete own[k];
      else own[k] = p.patch[k];
    }
  }
  const effective = {
    ...suggestions,
    ...globalVals,
    ...(scope === 'seniority' ? roleVals : {}),
    ...own,
  };
  const origin = {};
  for (const k of Object.keys(effective)) {
    if (Object.hasOwn(own, k)) origin[k] = scope;
    else if (scope === 'seniority' && Object.hasOwn(roleVals, k)) origin[k] = 'role';
    else origin[k] = 'global';
  }
  return {
    policyVersion: Number(stored.version || 0),
    scope,
    roleId,
    seniorityId,
    values: own,
    effective,
    origin,
    suggestions,
  };
}

function parseCapacityGb(val) {
  const m = typeof val === 'string' ? /^([1-9][0-9]{0,6})\s*GB$/i.exec(val.trim()) : null;
  if (!m) return null;
  const n = Number(m[1]);
  return n <= 1000000 ? n : null;
}

function matchImpactRule(policy, comp, before, after) {
  const cleanBefore = String(before || '').trim().toLowerCase();
  const cleanAfter = String(after || '').trim().toLowerCase();
  if (comp === 'memory') {
    if (policy['type.memory'] === false) return { exclusionReason: 'Memory impact estimates are disabled by policy.' };
    const b = parseCapacityGb(before);
    const a = parseCapacityGb(after);
    if (!b || !a || a <= b) {
      return { exclusionReason: 'Transition, units or required pressure evidence insufficient.' };
    }
    for (const k of Object.keys(policy)) {
      if (!k.endsWith('.kind') || policy[k] !== 'ram') continue;
      const id = k.slice(0, -5);
      const rb = String(policy[`${id}.before`] || '').trim().toLowerCase();
      const ra = String(policy[`${id}.after`] || '').trim().toLowerCase();
      if (rb === cleanBefore && ra === cleanAfter && policy[`${id}.enabled`] === true) {
        return {
          ruleId: id,
          ruleLabel: `${id} (ram)`,
          estimatePercent: Number(policy[`${id}.percent`] ?? 0),
          status: 'estimated',
        };
      }
    }
    return { exclusionReason: 'No matching rule.' };
  }
  if (comp === 'storage') {
    if (policy['type.storage'] === false) return { exclusionReason: 'Storage impact estimates are disabled by policy.' };
    for (const k of Object.keys(policy)) {
      if (!k.endsWith('.kind') || policy[k] !== 'medium') continue;
      const id = k.slice(0, -5);
      const rb = String(policy[`${id}.before`] || '').trim().toLowerCase();
      const ra = String(policy[`${id}.after`] || '').trim().toLowerCase();
      if (rb === cleanBefore && ra === cleanAfter && policy[`${id}.enabled`] === true) {
        return {
          ruleId: id,
          ruleLabel: `${id} (medium)`,
          estimatePercent: Number(policy[`${id}.percent`] ?? 0),
          status: 'estimated',
        };
      }
    }
    return { exclusionReason: 'No matching rule.' };
  }
  if (comp === 'battery') {
    if (policy['type.battery'] === false) return { exclusionReason: 'Battery impact estimates are disabled by policy.' };
    for (const k of Object.keys(policy)) {
      if (!k.endsWith('.kind') || policy[k] !== 'battery') continue;
      const id = k.slice(0, -5);
      if (policy[`${id}.enabled`] === true) {
        return {
          ruleId: id,
          ruleLabel: `${id} (battery)`,
          estimatePercent: Number(policy[`${id}.percent`] ?? 0),
          status: 'estimated',
        };
      }
    }
    return { exclusionReason: 'No matching rule.' };
  }
  return { exclusionReason: 'No matching rule.' };
}

function inferUpgradeComponent(rawComp, text) {
  const direct = resolveComponentId(rawComp, null);
  if (direct) return direct;
  const low = String(text || '').toLowerCase();
  if (/\b(memory|ram)\b/.test(low)) return 'memory';
  if (/\b(storage|ssd|hdd|nvme|disk)\b/.test(low)) return 'storage';
  if (/\bbattery\b/.test(low)) return 'battery';
  return 'hardware';
}

function evaluateImpactEstimate(state, hw, p, activeAssets, staffMap) {
  const assetId = typeof p.assetId === 'string' ? p.assetId.trim() : '';
  const asset = findAssetCaseInsensitive(activeAssets, assetId);
  if (!asset) return { status: 404, code: 'ASSET_NOT_FOUND', message: 'Asset not found.' };

  const scenario = p.scenario;
  if (scenario !== 'hypothetical' && scenario !== 'recorded') {
    return { status: 400, code: 'INVALID_SCHEMA', message: 'Select one scenario and its corresponding inputs.' };
  }
  const list = scenario === 'hypothetical' ? p.components : p.eventIds;
  if (!Array.isArray(list) || list.length < 1 || list.length > 16) {
    return { status: 400, code: 'INVALID_SCHEMA', message: 'Select 1-16 upgrade components or events.' };
  }

  const hwWorkCtx = hw.workContexts?.[asset.id] || null;
  const staff = asset.staffId ? staffMap.get(asset.staffId) : null;
  const staffWorkload = staff ? resolveStaffWorkload(state, staff, hw) : null;
  const reqRoleId = p.roleId ? String(p.roleId).trim() : null;
  const reqSeniorityId = p.seniorityId ? String(p.seniorityId).trim() : null;
  const resolvedRoleId = reqRoleId || hwWorkCtx?.roleId || staffWorkload?.roleId || null;
  const resolvedSeniorityId = reqSeniorityId || (hwWorkCtx?.roleId ? hwWorkCtx.seniorityId : null) || staffWorkload?.seniorityId || null;
  const scope = resolvedRoleId && resolvedSeniorityId ? 'seniority' : resolvedRoleId ? 'role' : 'global';
  let cfg = buildImpactView(hw, { scope, roleId: resolvedRoleId, seniorityId: resolvedRoleId ? resolvedSeniorityId : null }, false);
  if (cfg.error) {
    cfg = buildImpactView(hw, { scope: 'global' }, false);
  }
  const policy = cfg.effective;
  const entries = [];
  const hwUpgrades = Array.isArray(hw.upgrades?.[asset.id]) ? hw.upgrades[asset.id] : [];

  for (const item of list) {
    if (scenario === 'hypothetical') {
      const comp = String(item?.component || '');
      if (!['memory', 'storage', 'battery'].includes(comp)) {
        return { status: 400, code: 'INVALID_SCHEMA', message: 'Unsupported component.' };
      }
      const before = item?.before || null;
      const after = item?.after || null;
      const evidenceStatus = item?.source && item?.evidenceRef && before && after
        ? 'operator_attested_before_proposed_after'
        : 'insufficient';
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
        status: 'unavailable',
        evidenceStatus,
      };
      if (comp === 'memory' || (evidenceStatus !== 'insufficient' && (comp === 'storage' || comp === 'battery'))) {
        const matched = matchImpactRule(policy, comp, before, after);
        if (matched.status === 'estimated') {
          entry.ruleId = matched.ruleId;
          entry.ruleLabel = matched.ruleLabel;
          entry.estimatePercent = matched.estimatePercent;
          entry.status = 'estimated';
        } else {
          entry.exclusionReason = matched.exclusionReason;
        }
      } else {
        entry.exclusionReason = evidenceStatus === 'insufficient'
          ? 'Missing confirmed baseline or attributable upgrade evidence.'
          : 'No matching rule.';
      }
      entries.push(entry);
    } else {
      const id = String(item || '').trim();
      const hwUpg = hwUpgrades.find((u) => u.eventId === id) || null;
      const j = (asset.journal || []).find((x) => x.id === id && (x.kind === 'upgrade' || x.type === 'Upgrade')) || null;
      const found = hwUpg || j;
      if (!found) {
        entries.push({
          component: null,
          before: null,
          after: null,
          eventId: id,
          upgradedOn: null,
          source: null,
          evidenceRef: null,
          pressure: null,
          pressureEvidence: null,
          ruleId: null,
          ruleLabel: null,
          estimatePercent: null,
          exclusionReason: 'Missing confirmed baseline or attributable upgrade evidence.',
          status: 'unavailable',
          evidenceStatus: 'insufficient',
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
        eventId: id,
        upgradedOn: hwUpg?.upgradedOn || (j?.at ? String(j.at).slice(0, 10) : null),
        source: hwUpg?.source || 'journal',
        evidenceRef: Array.isArray(hwUpg?.evidence) ? hwUpg.evidence[0] : (j?.text || null),
        pressure: null,
        pressureEvidence: null,
        ruleId: matched.ruleId || null,
        ruleLabel: matched.ruleLabel || null,
        estimatePercent: matched.estimatePercent ?? null,
        exclusionReason: matched.status === 'estimated' ? null : (matched.exclusionReason || 'No matching rule.'),
        status: matched.status === 'estimated' ? 'estimated' : 'unavailable',
        evidenceStatus: 'recorded_upgrade',
      });
    }
  }

  const eligible = entries
    .filter((e) => e.status === 'estimated' && e.estimatePercent !== null)
    .sort((a, b) => b.estimatePercent - a.estimatePercent);
  const cap = Number(policy.cap ?? 20);
  const factor = Number(policy.secondaryPercent ?? 50);
  let combined = null;
  if (eligible.length > 0) {
    let raw = eligible[0].estimatePercent;
    for (let i = 1; i < eligible.length; i += 1) {
      raw += (eligible[i].estimatePercent * factor) / 100;
    }
    combined = Math.min(cap, raw);
  }
  const status = combined === null ? 'unavailable' : eligible.length < entries.length ? 'partial' : 'estimated';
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
      assessment: eligible.length
        ? `Estimated planning impact: ${status} (${eligible.length} of ${entries.length} eligible).`
        : 'No eligible components. See individual exclusions.',
    },
  };
}

function handleFleetReportView(ctx, view, p, asOf) {
  const { state, activeAssets, staffMap } = ctx;
  const hw = getHardwareState(state);
  const page = parsePage(p.page, 1, 1, 100000);
  const pageSize = parsePage(p.pageSize, 20, 1, 200);
  if (page === null || pageSize === null) {
    return err(state.revision, 400, 'INVALID_PAGE', 'Use whole page numbers and sizes.');
  }

  const siteFilter = typeof p.site === 'string' ? p.site.trim() : '';
  const catFilter = typeof p.category === 'string' ? p.category.trim() : '';
  const statusFilter = typeof p.status === 'string' ? p.status.trim() : '';
  const search = typeof p.search === 'string' ? p.search.trim().toLowerCase() : '';
  const eolHorizon = typeof p.eolHorizon === 'string' ? p.eolHorizon.trim() : 'all';
  const attentionScope = typeof p.attentionScope === 'string' ? p.attentionScope.trim() : 'all';

  const evaluated = activeAssets
    .filter((a) => {
      if (statusFilter) {
        if (a.status !== statusFilter) return false;
      } else if (INACTIVE_FLEET_STATUSES.has(a.status)) {
        return false;
      }
      if (siteFilter && a.site !== siteFilter) return false;
      if (catFilter && a.category !== catFilter) return false;
      return true;
    })
    .map((a) => evaluateAsset(state, a, asOf, staffMap))
    .filter((d) => !search || `${d.tag} ${d.site} ${d.category} ${d.staffName}`.toLowerCase().includes(search));

  const baselineCounts = { thresholdReached: 0, withinThreshold: 0, unknown: 0 };
  const eolCounts = { past: 0, '3m': 0, '6m': 0, '12m': 0, later: 0, missing_eol: 0, insufficient_plan: 0 };
  for (const d of evaluated) {
    if (d.lifecycleBaseline.state === 'threshold_reached') baselineCounts.thresholdReached += 1;
    else if (d.lifecycleBaseline.state === 'within_threshold') baselineCounts.withinThreshold += 1;
    else baselineCounts.unknown += 1;
    eolCounts[d.eolBucket] = (eolCounts[d.eolBucket] || 0) + 1;
  }

  const summary = {
    fleetCount: evaluated.length,
    eligibleBeforeHorizon: evaluated.length,
    lifecycleBaseline: baselineCounts,
    eol: {
      past: eolCounts.past,
      next3Months: eolCounts['3m'],
      next6Months: eolCounts['3m'] + eolCounts['6m'],
      next12Months: eolCounts['3m'] + eolCounts['6m'] + eolCounts['12m'],
      later: eolCounts.later,
      missingEol: eolCounts.missing_eol,
      insufficientPlan: eolCounts.insufficient_plan,
      invalidPlan: 0,
    },
  };

  const coverage = {
    population: 'complete',
    lifecycleBaseline: baselineCounts.unknown === evaluated.length && evaluated.length > 0 ? 'unavailable' : baselineCounts.unknown > 0 ? 'partial' : 'complete',
    eol: eolCounts.missing_eol === evaluated.length && evaluated.length > 0 ? 'unavailable' : eolCounts.missing_eol > 0 ? 'partial' : 'complete',
  };

  let rows = evaluated;
  if (view === 'fleetOverview') {
    const attention = evaluated.filter((d) => d.reviewPriority > 0 || d.assignmentMissing);
    const assessedCount = evaluated.filter((d) => d.conditionEvidence === 'assessed').length;
    const provisionalCount = evaluated.filter((d) => d.conditionEvidence === 'provisional').length;
    const missingEvidenceCount = evaluated.filter((d) => d.conditionEvidence === 'insufficient_data').length;
    summary.scheduledChecks = { dueDevices: 0, soonDevices: 0, missingEvidenceDevices: missingEvidenceCount };
    summary.attentionGroups = { recorded: attention.length, evidence: missingEvidenceCount };
    summary.attentionDevices = attention.length;
    summary.conditionEvidence = { assessed: assessedCount, provisional: provisionalCount, insufficient_data: missingEvidenceCount };
    coverage.attention = missingEvidenceCount === 0 && evaluated.length > 0 ? 'complete' : 'partial';
    rows = attentionScope === 'recorded' ? attention : evaluated;
  } else if (view === 'deviceChanges') {
    const changes = (state.activity || []).map((act) => ({
      eventId: act.id,
      assetId: act.entityId || null,
      kind: act.action || 'change',
      month: (act.at || '').slice(0, 7),
      previous: act.previous || '',
      next: act.next || '',
      atUtc: act.at || '',
      summary: act.label || '',
    }));
    coverage.changes = 'partial';
    summary.recordedTransitions = changes.length;
    summary.changedDevicesCount = new Set(changes.map((c) => c.assetId).filter(Boolean)).size;
    summary.byKind = {};
    summary.byMonth = {};
    summary.statusPairCount = 0;
    summary.statusTransitions = [];
    rows = changes;
  } else if (view === 'upgradeReporting') {
    const upgrades = evaluated.flatMap((d) => d.upgrades);
    const byComponent = {};
    for (const u of upgrades) {
      const c = String(u.component || 'hardware');
      byComponent[c] = (byComponent[c] || 0) + 1;
    }
    coverage.upgrades = upgrades.length > 0 ? 'complete' : 'partial';
    summary.upgradedDevicesCount = new Set(upgrades.map((u) => u.assetId)).size;
    summary.totalUpgrades = upgrades.length;
    summary.recordedEvents = upgrades.length;
    summary.unconfirmedEvents = 0;
    summary.byComponent = byComponent;
    summary.byFollowup = {};
    summary.awaitingFollowupCheck = 0;
    rows = upgrades;
  } else if (view === 'workloadReadiness') {
    const workloadDevices = evaluated.filter((d) => d.readiness !== 'not_applicable');
    summary.workloadApplicableCount = workloadDevices.length;
    summary.workloadNotApplicableCount = evaluated.length - workloadDevices.length;
    summary.readiness = {
      meets_minimum: 0,
      meets_target: 0,
      below_minimum: 0,
      insufficient_data: workloadDevices.filter((d) => d.readiness === 'insufficient_data').length,
      not_configured: workloadDevices.filter((d) => d.readiness === 'not_configured').length,
    };
    summary.byRole = [];
    summary.minimumShortfalls = [];
    coverage.readiness = 'partial';
    rows = workloadDevices;
  } else if (view === 'eolForecast') {
    summary.serviceLifeEstimatePercent = hw.policies?.base?.serviceLifeEstimatePercent ?? DEFAULT_POLICY.serviceLifeEstimatePercent;
    summary.lifecycleByCategory = [];
    summary.lifecycleYearOnly = 0;
    summary.lifecycleDateIssues = { year_only: 0, missing: baselineCounts.unknown, ambiguous: 0, invalid: 0, future: 0, incomplete: 0 };
    if (eolHorizon === 'age_reached') rows = evaluated.filter((d) => d.lifecycleBaseline.state === 'threshold_reached');
    else if (eolHorizon === 'age_within') rows = evaluated.filter((d) => d.lifecycleBaseline.state === 'within_threshold');
    else if (eolHorizon === 'age_unknown') rows = evaluated.filter((d) => d.lifecycleBaseline.state === 'unknown');
    else if (eolHorizon === 'past') rows = evaluated.filter((d) => d.eolBucket === 'past');
    else if (eolHorizon === '3m') rows = evaluated.filter((d) => d.eolBucket === '3m');
    else if (eolHorizon === '6m') rows = evaluated.filter((d) => d.eolBucket === '3m' || d.eolBucket === '6m');
    else if (eolHorizon === '12m') rows = evaluated.filter((d) => d.eolBucket === '3m' || d.eolBucket === '6m' || d.eolBucket === '12m');
    else if (eolHorizon === 'missing') rows = evaluated.filter((d) => d.eolBucket === 'missing_eol' || d.eolBucket === 'insufficient_plan');
  }

  const skip = (page - 1) * pageSize;
  const items = rows.slice(skip, skip + pageSize);
  const hasNext = skip + items.length < rows.length;

  return ok(state.revision, {
    view,
    reportContractVersion: 30,
    policyVersion: Number(hw.policies?.workload?.version || 0),
    asOf: isoDate(asOf),
    generatedAtUtc: new Date().toISOString(),
    timezone: 'Asia/Ho_Chi_Minh',
    population: 'current_active_inventory',
    filters: { site: siteFilter, category: catFilter, status: statusFilter, search, eolHorizon, attentionScope, page, pageSize },
    coverage,
    sourceLimitations: { unattributedLogs: 0, ambiguousLogs: 0, undatedLogs: 0, unattributedUpgrades: 0, ambiguousUpgrades: 0, undatedUpgrades: 0 },
    summary,
    total: rows.length,
    page,
    pageSize,
    hasNext,
    nextPage: hasNext ? page + 1 : null,
    items,
  });
}

export async function handleHardwareRpc(ctx) {
  if (ctx.method === 'hardwareWrite') return handleHardwareWrite(ctx);
  if (ctx.method !== 'hardwareRead') return null;

  const { state, activeAssets, staffMap, arg0 } = ctx;
  const p = arg0 && typeof arg0 === 'object' ? arg0 : {};
  const view = typeof p.view === 'string' ? p.view.trim() : '';
  const today = new Date();
  const todayUtc = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const asOf = parseAsOf(p.asOf, todayUtc);
  if (!asOf) return err(state.revision, 400, 'INVALID_DATE', 'Invalid asOf date.');
  if (asOf.getTime() > todayUtc.getTime()) {
    return err(state.revision, 400, 'FUTURE_EVALUATION', 'Evidence evaluations cannot be future dated.');
  }

  const hw = getHardwareState(state);
  const roles = getRoleCatalog(hw);
  const workloadPolicy = getWorkloadPolicy(hw, roles);

  switch (`hardwareRead:${view}`) {
    case 'hardwareRead:config': {
      const titleMap = buildMappingView(state.staff, hw.titleMappings, 'title', p.sourceId);
      const seniorMap = buildMappingView(state.staff, hw.seniorityMappings, 'seniority', p.sourceId);
      return ok(state.revision, {
        view: 'config',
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
          timezone: 'Asia/Ho_Chi_Minh',
          scheduling: 'explicit_refresh_and_domain_writes',
        },
      });
    }

    case 'hardwareRead:roleCatalog':
      return ok(state.revision, { view: 'roleCatalog', roles });

    case 'hardwareRead:titleMappings':
      return ok(state.revision, {
        view: 'titleMappings',
        ...buildMappingView(state.staff, hw.titleMappings, 'title', p.sourceId || 'staff_directory'),
      });

    case 'hardwareRead:titleDepartmentMappings':
      return ok(state.revision, {
        view: 'titleDepartmentMappings',
        ...buildMappingView(state.staff, hw.titleDepartmentMappings, 'titleDepartment', p.sourceId || 'staff_directory'),
      });

    case 'hardwareRead:workloadLevelPreset':
      return ok(state.revision, {
        view: 'workloadLevelPreset',
        presets: Object.entries(SENIORITY_LABELS).map(([id, label]) => ({ seniorityId: id, label })),
      });

    case 'hardwareRead:seniorityMappings':
      return ok(state.revision, {
        view: 'seniorityMappings',
        ...buildMappingView(state.staff, hw.seniorityMappings, 'seniority', p.sourceId || 'staff_directory'),
      });

    case 'hardwareRead:staffWorkloadSuggestion': {
      const sid = typeof p.staffId === 'string' ? p.staffId.trim() : '';
      const staff = staffMap.get(sid);
      if (!staff) return err(state.revision, 404, 'STAFF_NOT_FOUND', 'Staff member not found.');
      return ok(state.revision, {
        view: 'staffWorkloadSuggestion',
        ...resolveStaffWorkload(state, staff, hw, p.sourceId || 'staff_directory'),
      });
    }

    case 'hardwareRead:staffEffectiveWorkload': {
      const sid = typeof p.staffId === 'string' ? p.staffId.trim() : '';
      const staff = staffMap.get(sid);
      if (!staff) return err(state.revision, 404, 'STAFF_NOT_FOUND', 'Staff member not found.');
      return ok(state.revision, {
        view: 'staffEffectiveWorkload',
        ...resolveStaffWorkload(state, staff, hw, p.sourceId || 'staff_directory'),
      });
    }

    case 'hardwareRead:workloadPreview': {
      const roleId = p.roleId ? String(p.roleId).trim() : '';
      const seniorityId = p.seniorityId ? String(p.seniorityId).trim() : '';
      const componentId = p.componentId ? String(p.componentId).trim() : 'device';
      if (roleId && !roles.some((r) => r.roleId === roleId)) {
        return err(state.revision, 400, 'ROLE_REFERENCE', 'Unknown local role.');
      }
      if (seniorityId && (!roleId || !Object.hasOwn(SENIORITY_LABELS, seniorityId))) {
        return err(state.revision, 400, 'SENIORITY_REFERENCE', 'Unknown local seniority.');
      }
      if (componentId !== 'device' && !BUILTIN_COMPONENTS.some((c) => c.componentId === componentId)) {
        return err(state.revision, 400, 'COMPONENT_REFERENCE', 'Unknown component.');
      }
      return ok(state.revision, {
        view: 'workloadPreview',
        effectivePolicy: workloadPolicy.roles[roleId] || workloadPolicy.global || {},
        routineConfig: { intervalDays: 180, componentId },
        followupConfig: componentId !== 'device' ? { intervalDays: 30, componentId } : null,
      });
    }

    case 'hardwareRead:asset': {
      const aid = typeof p.assetId === 'string' ? p.assetId.trim() : '';
      const asset = findAssetCaseInsensitive(activeAssets, aid);
      if (!asset) return err(state.revision, 404, 'ASSET_NOT_FOUND', 'Asset not found.');
      const ev = evaluateAsset(state, asset, asOf, staffMap);
      const staff = asset.staffId ? staffMap.get(asset.staffId) : null;
      const hwPhysical = Array.isArray(hw.physicalConditions?.[asset.id]) ? hw.physicalConditions[asset.id] : [];
      const hwSpecs = Array.isArray(hw.deviceSpecifications?.[asset.id]) ? hw.deviceSpecifications[asset.id] : [];
      const hwWorkCtx = hw.workContexts?.[asset.id] || null;
      const hwJournal = Array.isArray(hw.journalEntries?.[asset.id]) ? hw.journalEntries[asset.id] : [];
      return ok(state.revision, {
        view: 'asset',
        assetId: asset.id,
        assignmentStaffId: asset.staffId || '',
        evaluation: ev.evaluation,
        policy: hw.policies?.base || DEFAULT_POLICY,
        components: BUILTIN_COMPONENTS,
        journalCategories: JOURNAL_CATEGORIES,
        journalEntries: [...hwJournal, ...(Array.isArray(asset.journal) ? asset.journal : [])],
        physicalConditions: hwPhysical,
        workContext: hwWorkCtx || { roleId: ev.roleId, seniorityId: ev.seniorityId, notes: '' },
        effectiveWorkContext: {
          roleId: ev.roleId,
          seniorityId: ev.seniorityId,
          roleStatus: ev.roleId ? 'resolved' : null,
        },
        staffRole: staff ? { title: staff.title || '', seniority: staff.seniority || '', level: staff.level || '' } : null,
        assessments: ev.assessments,
        plans: [],
        upgrades: ev.upgrades,
        deviceSpecifications: hwSpecs,
        alerts: [],
      });
    }

    case 'hardwareRead:fleet': {
      const page = parsePage(p.page, 1, 1, 100000);
      const pageSize = parsePage(p.pageSize, 20, 1, 200);
      if (page === null || pageSize === null) {
        return err(state.revision, 400, 'INVALID_PAGE', 'Use whole page numbers and sizes.');
      }
      const query = typeof p.search === 'string' ? p.search.trim().toLowerCase() : '';
      const operationalAssets = activeAssets.filter((a) => !INACTIVE_FLEET_STATUSES.has(a.status));
      const all = operationalAssets.map((a) => evaluateAsset(state, a, asOf, staffMap));
      const filtered = query
        ? all.filter((d) => `${d.tag} ${d.site} ${d.category}`.toLowerCase().includes(query))
        : all;

      const condCounts = new Map();
      for (const d of all) {
        const st = d.condition || 'unknown';
        condCounts.set(st, (condCounts.get(st) || 0) + 1);
      }
      if (!condCounts.has('unknown')) condCounts.set('unknown', 0);

      const summary = {
        fleetCount: all.length,
        assessed: all.filter((d) => d.evaluation.condition.state === 'assessed').length,
        provisional: all.filter((d) => d.evaluation.condition.state === 'provisional').length,
        insufficientData: all.filter((d) => d.evaluation.condition.state === 'insufficient_data').length,
        condition: [...condCounts.entries()].map(([status, count]) => ({ status, count })),
        lifecycle: [],
        workload: [],
        componentsNeedingAttention: 0,
        staleComponents: 0,
        inactiveCount: activeAssets.filter((a) => INACTIVE_FLEET_STATUSES.has(a.status)).length,
      };
      const skip = (page - 1) * pageSize;
      return ok(state.revision, {
        view: 'fleet',
        total: filtered.length,
        page,
        pageSize,
        summary,
        items: filtered.slice(skip, skip + pageSize),
      });
    }

    case 'hardwareRead:fleetOverview':
      return handleFleetReportView(ctx, 'fleetOverview', p, asOf);

    case 'hardwareRead:deviceChanges':
      return handleFleetReportView(ctx, 'deviceChanges', p, asOf);

    case 'hardwareRead:upgradeReporting':
      return handleFleetReportView(ctx, 'upgradeReporting', p, asOf);

    case 'hardwareRead:workloadReadiness':
      return handleFleetReportView(ctx, 'workloadReadiness', p, asOf);

    case 'hardwareRead:eolForecast':
      return handleFleetReportView(ctx, 'eolForecast', p, asOf);

    case 'hardwareRead:impactConfig': {
      const res = buildImpactView(hw, p, false);
      if (res.error) return err(state.revision, 400, res.error[0], res.error[1]);
      return ok(state.revision, { view: 'impactConfig', ...res });
    }

    case 'hardwareRead:impactPreview': {
      const res = buildImpactView(hw, p, true);
      if (res.error) return err(state.revision, 400, res.error[0], res.error[1]);
      return ok(state.revision, { view: 'impactPreview', ...res });
    }

    case 'hardwareRead:impactEstimate': {
      const res = evaluateImpactEstimate(state, hw, p, activeAssets, staffMap);
      if (res.status !== 200) return err(state.revision, res.status, res.code, res.message);
      return { status: 200, revision: state.revision, body: res.body };
    }

    case 'hardwareRead:fleetUpgradePreview': {
      const aid = typeof p.assetId === 'string' ? p.assetId.trim() : '';
      const asset = findAssetCaseInsensitive(state.assets, aid);
      if (!asset) return err(state.revision, 404, 'ASSET_NOT_FOUND', 'Asset not found.');
      if (asset.deletedAt || INACTIVE_FLEET_STATUSES.has(asset.status)) {
        return err(state.revision, 400, 'ASSET_REFERENCE', 'Inactive inventory is not eligible for prospective fleet upgrades.');
      }
      if (!FOCUSED_CATEGORIES.has(asset.category) || !COMPUTING_CATEGORIES.has(asset.category)) {
        return err(state.revision, 400, 'ASSET_REFERENCE', 'Computer specification upgrades are not applicable to this category.');
      }
      const ev = evaluateAsset(state, asset, asOf, staffMap);
      return ok(state.revision, {
        view: 'fleetUpgradePreview',
        assetId: asset.id,
        asOf: isoDate(asOf),
        roleId: ev.roleId,
        seniorityId: ev.seniorityId,
        policyVersion: Number(hw.policies?.workload?.version || 0),
        specObservedOn: ev.specObservedOn,
        state: 'unavailable',
        message: ev.roleId ? 'Workload requirements or specification evidence are incomplete; verify them before proposing upgrades.' : 'No configured workload context.',
        items: [],
      });
    }

    default:
      return err(state.revision, 400, 'UNKNOWN_VIEW', 'Unsupported hardware view.');
  }
}

const RESERVED_ROLE_IDS = new Set([
  'global', 'catalog', 'inherit', 'device', 'seniority', 'roles', 'baseline',
  'components', 'requirements', 'review', 'followup', 'comparators', 'senioritylabels',
  'constructor', 'prototype', 'keys', 'values', 'count', 'length', 'item',
]);

const BUILTIN_ROLE_IDS = new Set(['ad', 'designer', 'retoucher', '3d_designer', 'ugc', 'qa_traffic', 'admin_team']);

const INVALID_DEPT_KEYS = new Set([
  '#value!', '#n/a', '#ref!', '#div/0!', '#name?', '#num!', '#null!', 'unknown', 'n/a', '-',
]);

const COMPONENT_ALIASES = {
  ssd: 'storage',
  hdd: 'storage',
  'hard drive': 'storage',
  disk: 'storage',
  'solid state drive': 'storage',
  ram: 'memory',
  processor: 'cpu',
  'graphics card': 'gpu',
  graphics: 'gpu',
};

function normalizeKeyText(val, max = 200) {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > max) return null;
  return trimmed.replace(/\s+/g, ' ').toLowerCase();
}

function reqText(val, max = 2000) {
  if (typeof val !== 'string') return null;
  const t = val.trim();
  if (!t || t.length > max) return null;
  return t;
}

function optText(val, max = 2000) {
  if (val === undefined || val === null) return '';
  if (typeof val !== 'string') return null;
  const t = val.trim();
  if (t.length > max) return null;
  return t;
}

function resolveComponentId(rawComp, rawCompName) {
  const c = typeof rawComp === 'string' && rawComp.trim()
    ? rawComp.trim().toLowerCase()
    : typeof rawCompName === 'string' && rawCompName.trim()
      ? rawCompName.trim().toLowerCase()
      : '';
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
  if (!nextHw.policies || typeof nextHw.policies !== 'object') nextHw.policies = {};
  nextHw.policies.workload = policyObj;
}

function validateUniqueRoleLabel(roles, label, excludeRoleId = null) {
  const key = normalizeKeyText(label, 100);
  if (!key) return false;
  return !roles.some((r) => r.roleId !== excludeRoleId && normalizeKeyText(r.label, 100) === key);
}

function applyMappingEntry(mapObj, key, kind, p, roles) {
  const action = p?.action;
  if (action !== 'set' && action !== 'remove') {
    return { error: [400, 'INVALID_MAPPING', 'Use set or remove; removal is a versioned tombstone.'] };
  }
  const reason = reqText(p.reason, 2000);
  if (!reason) return { error: [400, 'REQUIRED_FIELD', 'Reason is required.'] };

  const targetField = kind === 'seniority' ? 'seniorityId' : 'roleId';
  let target = '';
  if (action === 'set') {
    if (kind === 'seniority') {
      target = reqText(p.seniorityId, 100) || '';
      if (!Object.hasOwn(SENIORITY_LABELS, target)) {
        return { error: [400, 'SENIORITY_REFERENCE', 'Choose an approved planning seniority.'] };
      }
    } else {
      target = reqText(p.roleId, 100) || '';
      const role = roles.find((r) => r.roleId === target);
      if (!role) return { error: [400, 'ROLE_REFERENCE', 'Select an existing workload role.'] };
      if (role.archived) return { error: [400, 'ROLE_ARCHIVED', 'Reactivate the role before creating a new reference.'] };
    }
  } else if (p[targetField] !== undefined && p[targetField] !== null && p[targetField] !== '') {
    return { error: [400, 'INVALID_MAPPING', 'Remove does not accept a replacement target.'] };
  }

  const prev = mapObj[key] || null;
  if ((action === 'remove' && (!prev || prev.status === 'removed')) ||
      (action === 'set' && prev?.status === 'active' && prev[targetField] === target)) {
    return { unchanged: true, record: prev };
  }

  const record = {
    eventId: `HWStaffMap-${randomUUID().slice(0, 8)}`,
    sourceId: typeof p.sourceId === 'string' && p.sourceId.trim() ? p.sourceId.trim() : 'staff_directory',
    sourceKey: key,
    version: Number(prev?.version || 0) + 1,
    status: action === 'set' ? 'active' : 'removed',
    reason,
    [targetField]: target,
    ...(kind === 'titleDepartment' ? { rawTitle: reqText(p.rawTitle, 200), rawDepartment: reqText(p.rawDepartment, 200) } : {}),
    ...(kind === 'title' ? { rawTitle: reqText(p.rawTitle, 200) } : {}),
    ...(kind === 'seniority' ? { rawSeniority: reqText(p.rawSeniority, 200) } : {}),
    recordedAtUtc: new Date().toISOString(),
  };
  mapObj[key] = record;
  return { unchanged: false, record };
}

async function handleHardwareWrite(ctx) {
  const { store, state, staffMap, activeAssets, arg0, expectedRevision } = ctx;
  const req = arg0 && typeof arg0 === 'object' && !Array.isArray(arg0) ? arg0 : null;
  if (!req) return err(state.revision, 400, 'INVALID_SCHEMA', 'Hardware write request object is required.');

  const command = reqText(req.command, 100);
  if (!command) return err(state.revision, 400, 'INVALID_SCHEMA', 'Command is required.');
  const payload = req.payload && typeof req.payload === 'object' && !Array.isArray(req.payload) ? req.payload : null;
  if (!payload) return err(state.revision, 400, 'INVALID_SCHEMA', 'Payload object is required.');

  const requestId = reqText(req.requestId, 100);
  if (!requestId) return err(state.revision, 400, 'INVALID_SCHEMA', 'requestId is required.');

  const digest = createHash('sha256')
    .update(JSON.stringify({ command, payload }))
    .digest('base64');

  const hw = getHardwareState(state);
  const prior = hw.requests.find((r) => r && r.requestId === requestId);
  if (prior) {
    if (prior.digest !== digest) {
      return err(state.revision, 409, 'REQUEST_ID_REUSE', 'Request ID was used for a different command.');
    }
    return {
      status: 200,
      revision: state.revision,
      body: { success: true, duplicate: true, result: prior.result, dbRevision: state.revision },
    };
  }

  if (req.expectedRevision !== undefined && req.expectedRevision !== null) {
    const expected = Number(req.expectedRevision);
    if (!Number.isInteger(expected) || expected < 1 || expected !== state.revision) {
      return err(state.revision, 409, 'REVISION_CONFLICT', 'Database changed. Reload before submitting again.');
    }
  }

  const today = new Date();
  const todayUtc = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const nextHw = structuredClone(hw);
  const roles = getRoleCatalog(nextHw);
  const workloadPolicy = getWorkloadPolicy(nextHw, roles);

  let result = null;
  let entityId = null;
  let assetJournalAppend = null;

  switch (`hardwareWrite:${command}`) {
    case 'hardwareWrite:createRole': {
      const roleId = reqText(payload.roleId, 64);
      const label = reqText(payload.label, 100);
      const reason = reqText(payload.reason, 2000);
      if (!roleId || !label || !reason) return err(state.revision, 400, 'INVALID_SCHEMA', 'roleId, label, and reason are required.');
      if (!/^[a-z0-9][a-z0-9_]{0,63}$/.test(roleId) || RESERVED_ROLE_IDS.has(roleId)) {
        return err(state.revision, 400, 'ROLE_ID_RESERVED', 'Use a nonreserved lowercase role ID with letters, digits and underscores.');
      }
      if (roles.some((r) => r.roleId === roleId)) {
        return err(state.revision, 409, 'ROLE_ID_CONFLICT', 'The role ID already exists; archived IDs cannot be reused.');
      }
      if (roles.length >= 107) return err(state.revision, 400, 'ROLE_LIMIT', 'At most 100 custom roles are supported.');
      if (!validateUniqueRoleLabel(roles, label)) {
        return err(state.revision, 409, 'ROLE_LABEL_CONFLICT', 'Role display labels must be distinct, including archived roles.');
      }
      const newRole = { roleId, label, builtIn: false, archived: false };
      roles.push(newRole);
      workloadPolicy.version = Number(workloadPolicy.version || 0) + 1;
      workloadPolicy.roles[roleId] = { label, archived: false, baseline: {}, seniorities: {} };
      upsertRoleCatalogAndPolicy(nextHw, roles, workloadPolicy);
      result = { policy: workloadPolicy, role: newRole, unchanged: false };
      break;
    }

    case 'hardwareWrite:updateRoleLabel': {
      const roleId = reqText(payload.roleId, 64);
      const label = reqText(payload.label, 100);
      const reason = reqText(payload.reason, 2000);
      if (!roleId || !label || !reason) return err(state.revision, 400, 'INVALID_SCHEMA', 'roleId, label, and reason are required.');
      const role = roles.find((r) => r.roleId === roleId);
      if (!role) return err(state.revision, 400, 'ROLE_REFERENCE', 'Unknown workload role.');
      if (!validateUniqueRoleLabel(roles, label, roleId)) {
        return err(state.revision, 409, 'ROLE_LABEL_CONFLICT', 'Role display labels must be distinct, including archived roles.');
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

    case 'hardwareWrite:archiveRole': {
      const roleId = reqText(payload.roleId, 64);
      const reason = reqText(payload.reason, 2000);
      if (!roleId || !reason) return err(state.revision, 400, 'INVALID_SCHEMA', 'roleId and reason are required.');
      if (BUILTIN_ROLE_IDS.has(roleId)) return err(state.revision, 400, 'BUILTIN_ROLE_IMMUTABLE', 'Built-in roles cannot be archived.');
      const role = roles.find((r) => r.roleId === roleId);
      if (!role) return err(state.revision, 400, 'ROLE_REFERENCE', 'Unknown workload role.');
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

    case 'hardwareWrite:reactivateRole': {
      const roleId = reqText(payload.roleId, 64);
      const reason = reqText(payload.reason, 2000);
      if (!roleId || !reason) return err(state.revision, 400, 'INVALID_SCHEMA', 'roleId and reason are required.');
      const role = roles.find((r) => r.roleId === roleId);
      if (!role) return err(state.revision, 400, 'ROLE_REFERENCE', 'Unknown workload role.');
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

    case 'hardwareWrite:initializeWorkloadLevels': {
      const reason = reqText(payload.reason, 2000);
      if (!reason) return err(state.revision, 400, 'INVALID_SCHEMA', 'reason is required.');
      const presets = [
        { roleId: 'level_1', label: 'Level 1' },
        { roleId: 'level_2', label: 'Level 2' },
        { roleId: 'level_3', label: 'Level 3' },
        { roleId: '3d_designer', label: '3D' },
      ];
      let added = 0;
      for (const def of presets) {
        if (roles.some((r) => r.roleId === def.roleId)) continue;
        if (roles.length >= 107) return err(state.revision, 400, 'ROLE_LIMIT', 'Workload role catalog is full.');
        roles.push({ roleId: def.roleId, label: def.label, builtIn: false, archived: false });
        workloadPolicy.roles[def.roleId] = { label: def.label, archived: false, baseline: {}, seniorities: {} };
        added += 1;
      }
      if (added > 0) workloadPolicy.version = Number(workloadPolicy.version || 0) + 1;
      upsertRoleCatalogAndPolicy(nextHw, roles, workloadPolicy);
      result = { policy: workloadPolicy, unchanged: added === 0, addedCount: added };
      break;
    }

    case 'hardwareWrite:workloadPolicy': {
      const scope = reqText(payload.scope, 32);
      const reason = reqText(payload.reason, 2000);
      const patch = payload.patch && typeof payload.patch === 'object' && !Array.isArray(payload.patch) ? payload.patch : null;
      if (!scope || !reason || !patch) return err(state.revision, 400, 'INVALID_WORKLOAD_POLICY', 'scope, patch, and reason are required.');
      if (!['global', 'role', 'seniority', 'catalog'].includes(scope)) {
        return err(state.revision, 400, 'INVALID_WORKLOAD_POLICY', 'Unknown policy scope.');
      }
      const roleId = optText(payload.roleId, 100);
      const seniorityId = optText(payload.seniorityId, 100);
      if (scope === 'role' || scope === 'seniority') {
        const role = roles.find((r) => r.roleId === roleId);
        if (!role) return err(state.revision, 400, 'ROLE_REFERENCE', 'Select a canonical role ID.');
        if (role.archived) return err(state.revision, 400, 'ROLE_ARCHIVED', 'Reactivate the role before changing its policies.');
        if (scope === 'role' && seniorityId) return err(state.revision, 400, 'INVALID_WORKLOAD_POLICY', 'Use seniority scope for a seniority selector.');
        if (scope === 'seniority' && !Object.hasOwn(SENIORITY_LABELS, seniorityId)) {
          return err(state.revision, 400, 'SENIORITY_REFERENCE', 'Select a canonical seniority ID.');
        }
      } else if (roleId || seniorityId) {
        return err(state.revision, 400, 'INVALID_WORKLOAD_POLICY', 'Role selectors do not belong to this scope.');
      }

      if (scope === 'global') {
        workloadPolicy.global = { ...(workloadPolicy.global || {}), ...patch };
      } else if (scope === 'role') {
        workloadPolicy.roles[roleId].baseline = { ...(workloadPolicy.roles[roleId].baseline || {}), ...patch };
      } else if (scope === 'seniority') {
        if (!workloadPolicy.roles[roleId].seniorities) workloadPolicy.roles[roleId].seniorities = {};
        workloadPolicy.roles[roleId].seniorities[seniorityId] = {
          ...(workloadPolicy.roles[roleId].seniorities[seniorityId] || {}),
          ...patch,
        };
      } else if (scope === 'catalog') {
        if (patch.roleLabels && typeof patch.roleLabels === 'object') {
          for (const [id, lbl] of Object.entries(patch.roleLabels)) {
            const role = roles.find((r) => r.roleId === id);
            if (!role) return err(state.revision, 400, 'ROLE_REFERENCE', 'Unknown role ID.');
            const cleanLbl = reqText(lbl, 100);
            if (!cleanLbl) return err(state.revision, 400, 'INVALID_SCHEMA', 'Invalid role label.');
            role.label = cleanLbl;
            if (workloadPolicy.roles[id]) workloadPolicy.roles[id].label = cleanLbl;
          }
        }
      }
      workloadPolicy.version = Number(workloadPolicy.version || 0) + 1;
      upsertRoleCatalogAndPolicy(nextHw, roles, workloadPolicy);
      result = { policy: workloadPolicy, unchanged: false };
      break;
    }

    case 'hardwareWrite:policy': {
      const prevBase = nextHw.policies?.base || DEFAULT_POLICY;
      const freshDays = payload.freshDays !== undefined ? Number(payload.freshDays) : prevBase.freshDays;
      if (!Number.isFinite(freshDays) || freshDays < 1 || freshDays > 3650) {
        return err(state.revision, 400, 'INVALID_POLICY', 'freshDays must be between 1 and 3650.');
      }
      const serviceLifeEstimatePercent = payload.serviceLifeEstimatePercent !== undefined
        ? Number(payload.serviceLifeEstimatePercent)
        : prevBase.serviceLifeEstimatePercent;
      if (serviceLifeEstimatePercent !== undefined && (!Number.isFinite(serviceLifeEstimatePercent) || serviceLifeEstimatePercent < 0 || serviceLifeEstimatePercent > 100)) {
        return err(state.revision, 400, 'INVALID_POLICY', 'serviceLifeEstimatePercent must be 0-100.');
      }
      const nextBase = {
        ...structuredClone(prevBase),
        ...structuredClone(payload),
        freshDays,
        serviceLifeEstimatePercent,
        version: Number(prevBase.version || 1) + 1,
      };
      nextHw.policies.base = nextBase;
      result = { eventId: `HWP-${randomUUID().slice(0, 8)}`, version: nextBase.version, policy: nextBase };
      break;
    }

    case 'hardwareWrite:impactPolicy': {
      const scope = reqText(payload.scope, 32);
      const reason = reqText(payload.reason, 500);
      const patch = payload.patch && typeof payload.patch === 'object' && !Array.isArray(payload.patch) ? payload.patch : null;
      if (!scope || !reason || !patch) return err(state.revision, 400, 'INVALID_SCHEMA', 'scope, patch, and reason are required.');
      const keys = Object.keys(patch);
      if (keys.length < 1 || keys.length > 220) return err(state.revision, 400, 'INVALID_SCHEMA', 'Submit 1-220 impact fields.');
      if (!['global', 'role', 'seniority'].includes(scope)) {
        return err(state.revision, 400, 'INVALID_SCHEMA', 'Scope and selectors must agree.');
      }
      const roleId = payload.roleId ? reqText(payload.roleId, 100) : null;
      const seniorityId = payload.seniorityId ? reqText(payload.seniorityId, 100) : null;
      if ((scope !== 'global') !== Boolean(roleId) || (scope === 'seniority') !== Boolean(seniorityId)) {
        return err(state.revision, 400, 'INVALID_SCHEMA', 'Scope and selectors must agree.');
      }
      if (roleId) {
        const role = roles.find((r) => r.roleId === roleId);
        if (!role) return err(state.revision, 400, 'ROLE_REFERENCE', 'Unknown canonical role.');
        if (role.archived) return err(state.revision, 400, 'ROLE_ARCHIVED', 'Archived scopes are read-only.');
      }
      if (seniorityId && !Object.hasOwn(SENIORITY_LABELS, seniorityId)) {
        return err(state.revision, 400, 'SENIORITY_REFERENCE', 'Unknown canonical seniority.');
      }
      if (!nextHw.policies.impact || typeof nextHw.policies.impact !== 'object') nextHw.policies.impact = {};
      const scopeKey = impactScopeKey(scope, roleId, seniorityId);
      const own = { ...(nextHw.policies.impact[scopeKey] || {}) };
      for (const k of keys) {
        if (patch[k] === 'inherit') delete own[k];
        else own[k] = patch[k];
      }
      const nextVersion = Number(nextHw.policies.impact.version || 0) + 1;
      nextHw.policies.impact.version = nextVersion;
      nextHw.policies.impact[scopeKey] = own;
      result = { policyVersion: nextVersion, scope, roleId, seniorityId };
      break;
    }

    case 'hardwareWrite:titleMapping': {
      const key = normalizeKeyText(payload.rawTitle, 200);
      if (!key) return err(state.revision, 400, 'REQUIRED_FIELD', 'rawTitle is required.');
      const res = applyMappingEntry(nextHw.titleMappings, key, 'title', payload, roles);
      if (res.error) return err(state.revision, res.error[0], res.error[1], res.error[2]);
      result = res;
      break;
    }

    case 'hardwareWrite:seniorityMapping': {
      const key = normalizeKeyText(payload.rawSeniority, 200);
      if (!key) return err(state.revision, 400, 'REQUIRED_FIELD', 'rawSeniority is required.');
      const res = applyMappingEntry(nextHw.seniorityMappings, key, 'seniority', payload, roles);
      if (res.error) return err(state.revision, res.error[0], res.error[1], res.error[2]);
      result = res;
      break;
    }

    case 'hardwareWrite:titleDepartmentMapping': {
      const tKey = normalizeKeyText(payload.rawTitle, 200);
      const dKey = normalizeKeyText(payload.rawDepartment, 200);
      if (!tKey || !dKey) return err(state.revision, 400, 'REQUIRED_FIELD', 'rawTitle and rawDepartment are required.');
      if (INVALID_DEPT_KEYS.has(dKey)) {
        return err(state.revision, 400, 'DEPARTMENT_REFERENCE', 'Correct the source department before mapping this title.');
      }
      const pairKey = titleDeptPairKey(tKey, dKey);
      const res = applyMappingEntry(nextHw.titleDepartmentMappings, pairKey, 'titleDepartment', payload, roles);
      if (res.error) return err(state.revision, res.error[0], res.error[1], res.error[2]);
      result = res;
      break;
    }

    case 'hardwareWrite:titleDepartmentMappingBatch': {
      const reason = reqText(payload.reason, 2000);
      if (!reason || !Array.isArray(payload.mappings) || payload.mappings.length < 1 || payload.mappings.length > 250) {
        return err(state.revision, 400, 'INVALID_MAPPING', 'Provide 1-250 reviewed mapping changes.');
      }
      const seen = new Set();
      const results = [];
      let changedCount = 0;
      let unchangedCount = 0;
      for (const row of payload.mappings) {
        const tKey = normalizeKeyText(row?.rawTitle, 200);
        const dKey = normalizeKeyText(row?.rawDepartment, 200);
        if (!tKey || !dKey) return err(state.revision, 400, 'INVALID_MAPPING', 'Each row requires rawTitle and rawDepartment.');
        if (INVALID_DEPT_KEYS.has(dKey)) {
          return err(state.revision, 400, 'DEPARTMENT_REFERENCE', 'Correct the source department before mapping this title.');
        }
        const pairKey = titleDeptPairKey(tKey, dKey);
        if (seen.has(pairKey)) {
          return err(state.revision, 409, 'MAPPING_IDENTITY', 'A title and department pair occurs more than once in the batch.');
        }
        seen.add(pairKey);
        const res = applyMappingEntry(
          nextHw.titleDepartmentMappings,
          pairKey,
          'titleDepartment',
          { ...row, sourceId: payload.sourceId, reason },
          roles,
        );
        if (res.error) return err(state.revision, res.error[0], res.error[1], res.error[2]);
        results.push(res);
        if (res.unchanged) unchangedCount += 1;
        else changedCount += 1;
      }
      result = { results, changedCount, unchangedCount };
      break;
    }

    case 'hardwareWrite:staffWorkloadMapping': {
      const staffId = reqText(payload.staffId, 100);
      const reason = reqText(payload.reason, 2000);
      if (!staffId || !reason) return err(state.revision, 400, 'INVALID_SCHEMA', 'staffId and reason are required.');
      const staff = staffMap.get(staffId);
      if (!staff) return err(state.revision, 404, 'STAFF_NOT_FOUND', 'Staff member not found.');
      const roleId = optText(payload.roleId, 100);
      const seniorityId = optText(payload.seniorityId, 100);
      if (roleId) {
        const role = roles.find((r) => r.roleId === roleId);
        if (!role) return err(state.revision, 400, 'ROLE_REFERENCE', 'Select an existing workload role.');
        if (role.archived) return err(state.revision, 400, 'ROLE_ARCHIVED', 'Reactivate the role before creating a new reference.');
      }
      if (seniorityId && !Object.hasOwn(SENIORITY_LABELS, seniorityId)) {
        return err(state.revision, 400, 'SENIORITY_REFERENCE', 'Unknown planning seniority.');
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
        recordedAtUtc: new Date().toISOString(),
      };
      nextHw.staffMappings[staff.id] = record;
      entityId = staff.id;
      result = { unchanged: false, record };
      break;
    }

    case 'hardwareWrite:workContext': {
      const aid = reqText(payload.assetId, 100);
      const notes = optText(payload.notes, 4000);
      if (!aid || notes === null) return err(state.revision, 400, 'INVALID_SCHEMA', 'assetId and valid notes are required.');
      const asset = findAssetCaseInsensitive(activeAssets, aid);
      if (!asset) return err(state.revision, 404, 'ASSET_NOT_FOUND', 'Asset not found.');
      if (payload.expectedStaffId !== undefined && String(payload.expectedStaffId || '') !== String(asset.staffId || '')) {
        return err(state.revision, 409, 'ASSIGNMENT_CONFLICT', 'Assignment changed; reload before saving this employee context.');
      }
      const roleId = optText(payload.roleId, 100);
      const seniorityId = optText(payload.seniorityId, 100);
      if (roleId && !roles.some((r) => r.roleId === roleId)) {
        return err(state.revision, 400, 'ROLE_REFERENCE', 'Select a canonical local role ID.');
      }
      if (seniorityId && (!roleId || !Object.hasOwn(SENIORITY_LABELS, seniorityId))) {
        return err(state.revision, 400, 'SENIORITY_REFERENCE', 'Select a canonical seniority with a local role.');
      }
      const record = {
        eventId: `HWContext-${randomUUID().slice(0, 8)}`,
        assetId: asset.id,
        staffId: asset.staffId || '',
        profileId: optText(payload.profileId, 100),
        roleId,
        seniorityId,
        notes,
        jobFunction: optText(payload.jobFunction, 100),
        seniority: optText(payload.seniority, 100),
        customTitle: optText(payload.customTitle, 200),
        recordedAtUtc: new Date().toISOString(),
      };
      nextHw.workContexts[asset.id] = record;
      entityId = asset.id;
      result = record;
      break;
    }

    case 'hardwareWrite:assessment': {
      const aid = reqText(payload.assetId, 100);
      const asset = findAssetCaseInsensitive(activeAssets, aid);
      if (!asset) return err(state.revision, 404, 'ASSET_NOT_FOUND', 'Asset not found.');
      const component = resolveComponentId(payload.component, payload.componentName);
      if (!component) return err(state.revision, 400, 'COMPONENT_REFERENCE', 'Valid component is required.');
      const method = reqText(payload.method, 100);
      const metric = reqText(payload.metric, 100);
      const units = reqText(payload.units, 100);
      const source = reqText(payload.source, 200);
      const evidence = validateEvidenceList(payload.evidence);
      const assessedDate = parseAsOf(payload.assessedOn, null);
      if (!method || !metric || !units || !source || !evidence || !assessedDate) {
        return err(state.revision, 400, 'INVALID_SCHEMA', 'assessment requires valid component, method, metric, units, assessedOn, source, and evidence.');
      }
      if (assessedDate.getTime() > todayUtc.getTime()) {
        return err(state.revision, 400, 'FUTURE_EVIDENCE', 'Assessment date cannot be in the future.');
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
        status: score === null ? 'unknown' : score >= 75 ? 'healthy' : score >= 45 ? 'degraded' : 'critical',
        assessedOn: isoDate(assessedDate),
        source,
        evidence,
        notes: optText(payload.notes, 2000),
        recordedAtUtc: new Date().toISOString(),
      };
      if (!Array.isArray(nextHw.assessments[asset.id])) nextHw.assessments[asset.id] = [];
      nextHw.assessments[asset.id].push(record);
      entityId = asset.id;
      result = record;
      break;
    }

    case 'hardwareWrite:physicalCondition': {
      const aid = reqText(payload.assetId, 100);
      const asset = findAssetCaseInsensitive(activeAssets, aid);
      if (!asset) return err(state.revision, 404, 'ASSET_NOT_FOUND', 'Asset not found.');
      const assessedDate = parseAsOf(payload.assessedOn, null);
      const source = reqText(payload.source, 200);
      const evidence = validateEvidenceList(payload.evidence);
      if (!assessedDate || !source || !evidence) {
        return err(state.revision, 400, 'EVIDENCE_REQUIRED', 'Provide valid assessedOn, source, and 1-20 inspection references.');
      }
      if (assessedDate.getTime() > todayUtc.getTime()) {
        return err(state.revision, 400, 'FUTURE_EVIDENCE', 'Assessment date cannot be in the future.');
      }
      const score = payload.score === null || payload.score === undefined ? null : Number(payload.score);
      if (score !== null && (!Number.isFinite(score) || score < 0 || score > 100)) {
        return err(state.revision, 400, 'INVALID_SCORE', 'Physical condition score must be 0-100 or null.');
      }
      const record = {
        eventId: `HWPhysical-${randomUUID().slice(0, 8)}`,
        assetId: asset.id,
        score,
        method: 'manual',
        assessedOn: isoDate(assessedDate),
        source,
        evidence,
        notes: optText(payload.notes, 2000),
        recordedAtUtc: new Date().toISOString(),
      };
      if (!Array.isArray(nextHw.physicalConditions[asset.id])) nextHw.physicalConditions[asset.id] = [];
      nextHw.physicalConditions[asset.id].push(record);
      entityId = asset.id;
      result = record;
      break;
    }

    case 'hardwareWrite:deviceSpecifications': {
      const aid = reqText(payload.assetId, 100);
      const asset = findAssetCaseInsensitive(activeAssets, aid);
      if (!asset) return err(state.revision, 404, 'ASSET_NOT_FOUND', 'Asset not found.');
      const obsDate = parseAsOf(payload.observedOn, null);
      const source = reqText(payload.source, 200);
      const evidence = validateEvidenceList(payload.evidence);
      const specs = payload.specifications && typeof payload.specifications === 'object' && !Array.isArray(payload.specifications)
        ? payload.specifications
        : null;
      if (!obsDate || !source || !evidence || !specs) {
        return err(state.revision, 400, 'INVALID_SCHEMA', 'specifications, observedOn, source, and evidence are required.');
      }
      if (obsDate.getTime() > todayUtc.getTime()) {
        return err(state.revision, 400, 'FUTURE_EVIDENCE', 'Specification observation cannot be future dated.');
      }
      const record = {
        eventId: `HWSpecs-${randomUUID().slice(0, 8)}`,
        assetId: asset.id,
        specifications: structuredClone(specs),
        observedOn: isoDate(obsDate),
        source,
        evidence,
        recordedAtUtc: new Date().toISOString(),
      };
      if (!Array.isArray(nextHw.deviceSpecifications[asset.id])) nextHw.deviceSpecifications[asset.id] = [];
      nextHw.deviceSpecifications[asset.id].push(record);
      entityId = asset.id;
      result = record;
      break;
    }

    case 'hardwareWrite:upgrade': {
      const aid = reqText(payload.assetId, 100);
      const asset = findAssetCaseInsensitive(activeAssets, aid);
      if (!asset) return err(state.revision, 404, 'ASSET_NOT_FOUND', 'Asset not found.');
      const component = resolveComponentId(payload.component, payload.componentName);
      if (!component) return err(state.revision, 400, 'NOT_UPGRADABLE', 'A valid applicable component is required for historical upgrades.');
      const upgDate = parseAsOf(payload.upgradedOn, null);
      const previous = reqText(payload.previous, 1000);
      const nextVal = reqText(payload.next, 1000);
      const reason = reqText(payload.reason, 2000);
      const source = reqText(payload.source, 200);
      const evidence = validateEvidenceList(payload.evidence);
      if (!upgDate || !previous || !nextVal || !reason || !source || !evidence) {
        return err(state.revision, 400, 'INVALID_SCHEMA', 'upgrade requires component, upgradedOn, previous, next, reason, source, and evidence.');
      }
      if (upgDate.getTime() > todayUtc.getTime()) {
        return err(state.revision, 400, 'FUTURE_UPGRADE', 'Upgrade history cannot be future dated.');
      }
      const upgDateStr = isoDate(upgDate);
      const existingUpgrades = Array.isArray(nextHw.upgrades[asset.id]) ? nextHw.upgrades[asset.id] : [];
      if (existingUpgrades.some((u) => u.component === component && u.upgradedOn === upgDateStr && u.source === source && u.next === nextVal)) {
        return err(state.revision, 409, 'DUPLICATE_UPGRADE', 'Equivalent upgrade event already exists.');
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
        notes: optText(payload.notes, 2000),
        source,
        operatorLabel: optText(payload.operatorLabel, 100),
        evidence,
        recordState: 'completed',
        followupStatus: 'none',
        recordedAtUtc: new Date().toISOString(),
      };
      nextHw.upgrades[asset.id] = [record, ...existingUpgrades];
      entityId = asset.id;
      assetJournalAppend = {
        assetId: asset.id,
        entry: {
          id: eventId,
          at: new Date().toISOString(),
          kind: 'upgrade',
          type: 'Upgrade',
          text: `${component} upgrade (${previous} -> ${nextVal})`,
          previousSpec: previous,
          newSpec: nextVal,
          reason,
        },
      };
      result = record;
      break;
    }

    case 'hardwareWrite:journalEntry': {
      const aid = reqText(payload.assetId, 100);
      const asset = findAssetCaseInsensitive(activeAssets, aid);
      if (!asset) return err(state.revision, 404, 'ASSET_NOT_FOUND', 'Asset not found.');
      const occDate = parseAsOf(payload.occurredOn, null);
      const text = reqText(payload.text, 4000);
      const source = reqText(payload.source, 200);
      const categoryId = reqText(payload.categoryId || 'custom', 100);
      if (!occDate || !text || !source || !categoryId) {
        return err(state.revision, 400, 'INVALID_SCHEMA', 'journalEntry requires assetId, categoryId, occurredOn, text, and source.');
      }
      if (occDate.getTime() > todayUtc.getTime()) {
        return err(state.revision, 400, 'FUTURE_EVIDENCE', 'Journal date cannot be in the future.');
      }
      const record = {
        eventId: `HWJournal-${randomUUID().slice(0, 8)}`,
        assetId: asset.id,
        categoryId,
        categoryLabel: categoryId,
        occurredOn: isoDate(occDate),
        text,
        source,
        recordedAtUtc: new Date().toISOString(),
      };
      if (!Array.isArray(nextHw.journalEntries[asset.id])) nextHw.journalEntries[asset.id] = [];
      nextHw.journalEntries[asset.id].push(record);
      entityId = asset.id;
      result = record;
      break;
    }

    default:
      return err(state.revision, 400, 'UNKNOWN_COMMAND', 'Unsupported hardware command.');
  }

  nextHw.requests.unshift({ requestId, digest, result, atUtc: new Date().toISOString() });
  nextHw.requests = nextHw.requests.slice(0, 128);

  const expectedRev =
    req.expectedRevision !== undefined && req.expectedRevision !== null
      ? Number(req.expectedRevision)
      : expectedRevision;

  const out = await store.mutate({
    requestId: randomUUID(),
    expectedRevision: expectedRev,
    command: {
      type: 'hardware.apply',
      data: {
        hardware: nextHw,
        label: `hardwareWrite:${command}`,
        entityId,
        assetJournalAppend,
      },
    },
  });

  return {
    status: 200,
    revision: out.state.revision,
    body: {
      success: true,
      duplicate: false,
      result,
      dbRevision: out.state.revision,
    },
  };
}
