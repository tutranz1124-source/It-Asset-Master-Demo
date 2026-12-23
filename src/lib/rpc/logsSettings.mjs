import { randomUUID } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { computeLifecycle } from '../domain.mjs';
import { mapActivityToLegacy, mapAssetToLegacy, mapSettingsToLegacy } from './mapper.mjs';
import { findAsset } from './helpers.mjs';

const SOFT_CAP_BYTES = 2 * 1024 * 1024;
const COLLECTION_CAPS = {
  changeProposals: { label: 'Audit History', cap: 500 },
  staffChangeLogs: { label: 'Staff Audit Logs', cap: 500 },
  actionLogs: { label: 'Action Logs', cap: 500 },
  specialLogs: { label: 'Special Logs', cap: 500 },
  assetNotes: { label: 'Asset Notes', cap: 500 },
  recycleBin: { label: 'Recycle Bin', cap: 200 },
};

function computeStorageHealth(state) {
  const rawBuf = new TextEncoder().encode(JSON.stringify(state));
  const gzBuf = gzipSync(rawBuf);
  const rawBytes = rawBuf.length;
  const compressedBytes = gzBuf.length;
  const compressionRatioPercent = rawBytes > 0
    ? Number((((rawBytes - compressedBytes) / rawBytes) * 100).toFixed(1))
    : 0;
  const budgetUsedPercent = Number(((compressedBytes / SOFT_CAP_BYTES) * 100).toFixed(2));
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
    staffImportSessions: (state.staffImportSessions || []).length,
  };
  const caps = {};
  const nearCapWarnings = [];
  for (const [key, meta] of Object.entries(COLLECTION_CAPS)) {
    const count = Number(counts[key] || 0);
    const pct = Math.round((count / meta.cap) * 100);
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
    nearCapWarnings,
  };
}

function isAppliedChangeLogStatus(rawStatus) {
  const st = String(rawStatus || '').trim().toLowerCase();
  if (!st) return false;
  if (
    st.includes('pending') ||
    st.includes('reject') ||
    st.includes('rolled back') ||
    st.includes('supersed') ||
    st.includes('conflict') ||
    st === 'deleted' ||
    st === 'purged'
  ) {
    return false;
  }
  return st.includes('applied') || st === 'approved' || st === 'confirmed';
}

function buildMonthlyCloseReport(state, rawMonth) {
  const month = String(rawMonth || new Date().toISOString().slice(0, 7)).trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return null;
  }
  const asOf = new Date();
  const siteMap = new Map();
  const ensureSite = (name) => {
    const key = String(name || 'Unspecified').trim() || 'Unspecified';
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
          edits: 0,
        },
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
    totalBookValue: 0,
  };

  const assetSiteById = new Map();
  const assetSiteByTag = new Map();
  const retiredSet = new Set(['Sold', 'Disposed', 'Retired']);

  for (const a of state.assets || []) {
    if (!a || a.deletedAt) continue;
    if (a.id && a.site) assetSiteById.set(String(a.id), a.site);
    if (a.tag && a.site) assetSiteByTag.set(String(a.tag).trim().toUpperCase(), a.site);

    const row = ensureSite(a.site);
    const st = String(a.status || '').trim();
    if (retiredSet.has(st)) {
      row.retiredDisposedSold += 1;
      totals.retiredDisposedSold += 1;
      continue;
    }

    row.totalActive += 1;
    totals.totalActive += 1;
    if (st === 'Checked out') { row.checkedOut += 1; totals.checkedOut += 1; }
    else if (st === 'Available') { row.available += 1; totals.available += 1; }
    else if (st === 'In repair') { row.inRepair += 1; totals.inRepair += 1; }
    else if (st === 'Broken') { row.broken += 1; totals.broken += 1; }
    else if (st === 'Lost') { row.lost += 1; totals.lost += 1; }

    const cost = typeof a.cost === 'number' && Number.isFinite(a.cost) ? a.cost : 0;
    const life = computeLifecycle(a, asOf);
    const nbv = typeof life.bookValue === 'number' && Number.isFinite(life.bookValue) ? life.bookValue : cost;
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
    edits: 0,
  };
  const recentMovements = [];

  for (const l of state.changeProposals || []) {
    if (!l || !isAppliedChangeLogStatus(l.status)) continue;
    const stamp = String(l.confirmedAt || l.timestamp || '');
    if (!stamp.startsWith(month)) continue;

    const siteName =
      String(l.site || '').trim() ||
      (l.assetId && assetSiteById.get(String(l.assetId))) ||
      (l.assetTag && assetSiteByTag.get(String(l.assetTag).trim().toUpperCase())) ||
      'Unspecified';
    const row = ensureSite(siteName);
    const reasonLow = String(l.reason || '').toLowerCase();
    const rawChanges = Array.isArray(l.rawChanges) ? l.rawChanges : [];
    const statusToRepairOrBroken = rawChanges.some(
      (c) => String(c?.field || '').toLowerCase() === 'status' && ['in repair', 'broken'].includes(String(c?.newValue || '').trim().toLowerCase())
    );

    movements.total += 1;
    if (reasonLow.includes('swap')) {
      movements.swaps += 1;
      row.movements.swaps += 1;
    } else if (reasonLow.includes('registration') || reasonLow.includes('new asset')) {
      movements.registrations += 1;
      row.movements.registrations += 1;
    } else if (reasonLow.includes('unassign') || reasonLow.includes('return')) {
      movements.returns += 1;
      row.movements.returns += 1;
    } else if (reasonLow.includes('assign')) {
      movements.assignments += 1;
      row.movements.assignments += 1;
    } else if (reasonLow.includes('soft-delete') || reasonLow.includes('delete')) {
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
      logId: l.logId || '',
      assetTag: l.assetTag || '',
      site: siteName,
      reason: l.reason || 'Update',
      status: l.status || '',
      diffSummary: l.diffSummary || '',
    });
  }

  recentMovements.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));

  const staffMovements = { created: 0, offboarded: 0, updated: 0, deleted: 0 };
  for (const sl of state.staffChangeLogs || []) {
    if (!sl || !String(sl.timestamp || '').startsWith(month)) continue;
    const act = String(sl.action || '').toUpperCase();
    if (act === 'CREATE') staffMovements.created += 1;
    else if (act === 'OFFBOARD') staffMovements.offboarded += 1;
    else if (act === 'DELETE') staffMovements.deleted += 1;
    else staffMovements.updated += 1;
  }

  const bySite = [...siteMap.values()]
    .map((r) => ({
      ...r,
      totalCost: Number(r.totalCost.toFixed(2)),
      totalBookValue: Number(r.totalBookValue.toFixed(2)),
    }))
    .sort((a, b) => b.totalActive - a.totalActive || a.site.localeCompare(b.site));

  totals.totalCost = Number(totals.totalCost.toFixed(2));
  totals.totalBookValue = Number(totals.totalBookValue.toFixed(2));

  return {
    month,
    generatedAt: asOf.toISOString(),
    totals,
    bySite,
    movements,
    staffMovements,
    recentMovements: recentMovements.slice(0, 100),
  };
}

function fnvHash(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function assetRecycleRow(id) {
  return 1000000 + (fnvHash(id) % 498000000);
}

export async function handleLogsSettingsRpc({ store, state, staffMap, recycleAssets, method, arg0, args, expectedRevision }) {
  switch (method) {
    case 'getNotificationCenter': {
      const dismissed = new Set(state.dismissedNotifications || []);
      const alerts = (state.actionLogs || []).filter(
        (a) => a.alertType === 'OFFBOARD_ASSIGNED_ASSET' && a.status === 'Needs Attention' && !a.acknowledged && !dismissed.has(String(a.id))
      );
      return {
        status: 200,
        revision: state.revision,
        body: { success: true, count: alerts.length, alerts, dbRevision: state.revision },
      };
    }

    case 'acknowledgeNotification':
    case 'dismissNotification': {
      const rawId = arg0 && typeof arg0 === 'object' ? (arg0.id ?? arg0.alertId) : arg0;
      const alertId = String(rawId ?? '').trim();
      if (!alertId) {
        return { status: 400, revision: state.revision, body: { success: false, code: 'INVALID_NOTIFICATION_ID', message: 'Specify a notification ID or explicit ALL.' } };
      }
      const dismissed = new Set(state.dismissedNotifications || []);
      let ackCount = 0;
      if (alertId === 'ALL') {
        ackCount = (state.actionLogs || []).filter(
          (a) => a.alertType === 'OFFBOARD_ASSIGNED_ASSET' && a.status === 'Needs Attention' && !a.acknowledged && !dismissed.has(String(a.id))
        ).length;
      } else {
        const matches = (state.actionLogs || []).filter(
          (item) => String(item.id) === alertId || String(item.alertKey) === alertId
        );
        if (matches.length === 0) {
          return { status: 404, revision: state.revision, body: { success: false, code: 'NOTIFICATION_NOT_FOUND', message: `Notification '${alertId}' not found.` } };
        }
        ackCount = matches.filter((m) => !m.acknowledged && !dismissed.has(String(m.id))).length;
      }
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'notification.ack', data: { alertId } },
      });
      return { status: 200, revision: out.state.revision, body: { success: true, count: ackCount, message: 'Acknowledged notification.', dbRevision: out.state.revision } };
    }

    case 'getWebSettings':
      return {
        status: 200,
        revision: state.revision,
        body: { success: true, settings: mapSettingsToLegacy(state.settings), dbRevision: state.revision },
      };

    case 'saveWebSettings': {
      const raw = arg0 || {};
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: {
          type: 'settings.update',
          data: {
            sites: Array.isArray(raw.sites) ? raw.sites : state.settings.sites,
            categories: Array.isArray(raw.categories) ? raw.categories : state.settings.categories,
            departments: Array.isArray(raw.departments) ? raw.departments : state.settings.departments,
            locations: Array.isArray(raw.locations) ? raw.locations : state.settings.locations,
          },
        },
      });
      return {
        status: 200,
        revision: out.state.revision,
        body: { success: true, settings: mapSettingsToLegacy(out.state.settings), message: 'Settings saved.', dbRevision: out.state.revision },
      };
    }

    case 'adminCascadeRenamePreset': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : {};
      if (!p.domain || !p.oldValue || !p.newValue) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'Missing cascade rename parameters.' } };
      }
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: {
          type: 'settings.cascadeRename',
          data: { domain: String(p.domain), oldValue: String(p.oldValue), newValue: String(p.newValue), cascade: p.cascade !== false },
        },
      });
      return {
        status: 200,
        revision: out.state.revision,
        body: { success: true, settings: mapSettingsToLegacy(out.state.settings), message: `Renamed '${p.oldValue}' to '${p.newValue}'.`, dbRevision: out.state.revision },
      };
    }

    case 'fetchDashboardLogs': {
      const filter = arg0 || {};
      const q = String(filter.search || filter.query || filter.q || '').trim().toLowerCase();
      let logs = [...(state.actionLogs || []), ...state.activity.map(mapActivityToLegacy)];
      if (filter.status && filter.status !== 'All') {
        logs = logs.filter((l) => String(l.status || '').toLowerCase() === String(filter.status).toLowerCase());
      }
      if (q) {
        logs = logs.filter((l) => [l.title, l.action, l.assetTag, l.description, l.site].some((x) => String(x || '').toLowerCase().includes(q)));
      }
      return {
        status: 200,
        revision: state.revision,
        body: { success: true, logs, totalCount: logs.length, dbRevision: state.revision },
      };
    }

    case 'fetchSpecialLogs':
      return {
        status: 200,
        revision: state.revision,
        body: {
          success: true,
          unchanged: false,
          revisionHash: String(state.revision),
          lastActivity: new Date().toISOString(),
          logs: state.specialLogs || [],
          dbRevision: state.revision,
        },
      };

    case 'createNewLog':
    case 'createLog':
    case 'adminCreateLog':
    case 'saveNewLog': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : null;
      if (!p) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'No log data provided.' } };
      }
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'actionLog.create', data: { logType: 'activity_log', data: p } },
      });
      const full = await store.read();
      const created = full.actionLogs.find((x) => x.id === out.receipt.entityId) || { id: out.receipt.entityId, ...p };
      return { status: 200, revision: out.state.revision, body: { success: true, id: created.id, log: created, message: `Action Log #${created.id} created.`, dbRevision: out.state.revision } };
    }

    case 'updateLog': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : {};
      const targetId = String(p.id ?? p.logId ?? '').trim();
      if (!targetId) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'Log ID is required.' } };
      }
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'actionLog.update', data: { logType: 'activity_log', id: targetId, data: p } },
      });
      const full = await store.read();
      const updated = full.actionLogs.find((x) => x.id === targetId);
      return { status: 200, revision: out.state.revision, body: { success: true, log: updated, message: 'Log updated.', dbRevision: out.state.revision } };
    }

    case 'createSpecialLog': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : null;
      if (!p) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'No special log data provided.' } };
      }
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'actionLog.create', data: { logType: 'special_log', data: p } },
      });
      const full = await store.read();
      const created = full.specialLogs.find((x) => x.id === out.receipt.entityId) || { id: out.receipt.entityId, ...p };
      return { status: 200, revision: out.state.revision, body: { success: true, id: created.id, log: created, message: 'Special log created.', dbRevision: out.state.revision } };
    }

    case 'updateSpecialLog': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : {};
      const targetId = String(p.id ?? p.logId ?? '').trim();
      if (!targetId) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'Special log ID is required.' } };
      }
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'actionLog.update', data: { logType: 'special_log', id: targetId, data: p } },
      });
      const full = await store.read();
      const updated = full.specialLogs.find((x) => x.id === targetId);
      return { status: 200, revision: out.state.revision, body: { success: true, log: updated, message: 'Special log updated.', dbRevision: out.state.revision } };
    }

    case 'deleteLog':
    case 'deleteSpecialLog':
    case 'deleteLogsBatch': {
      const requestedType = arg0 && typeof arg0 === 'object' && !Array.isArray(arg0) ? arg0.logType : args[1];
      const logType =
        method === 'deleteSpecialLog' || String(requestedType || '').trim() === 'special_log'
          ? 'special_log'
          : 'activity_log';
      const ids = Array.isArray(arg0) ? arg0 : arg0 && typeof arg0 === 'object' ? (arg0.ids || [arg0.id || arg0.logId]) : [arg0];
      const cleanIds = ids.map((x) => String(x || '').trim()).filter(Boolean);
      if (!cleanIds.length) {
        return { status: 400, revision: state.revision, body: { success: false, code: 'INVALID_INPUT', message: 'Log ID(s) required.' } };
      }
      const beforeLen = ((logType === 'special_log' ? state.specialLogs : state.actionLogs) || []).length;
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'actionLog.delete', data: { logType, ids: cleanIds } },
      });
      const fullAfter = await store.read();
      const afterLen = ((logType === 'special_log' ? fullAfter.specialLogs : fullAfter.actionLogs) || []).length;
      const deletedCount = Math.max(0, beforeLen - afterLen);
      return { status: 200, revision: out.state.revision, body: { success: true, count: deletedCount, message: 'Deleted log(s).', dbRevision: out.state.revision } };
    }

    case 'fetchLogVersions': {
      const targetId = String(arg0 || '').trim();
      const logType = String(args[1] || '').trim() || 'activity_log';
      const versions = (state.logVersions || []).filter((v) => v.logId === targetId && (!logType || v.logType === logType));
      return {
        status: 200,
        revision: state.revision,
        body: { success: true, versions, rollbackAllowed: true, dbRevision: state.revision },
      };
    }

    case 'rollbackLogVersion': {
      const isObj = arg0 && typeof arg0 === 'object';
      const logId = isObj ? String(arg0.logId || arg0.id || '') : String(arg0 || '');
      let logType = isObj ? String(arg0.logType || 'activity_log') : 'activity_log';
      let historyRowIndex = isObj ? Number(arg0.historyRowIndex ?? -1) : -1;
      if (!isObj) {
        if (args.length >= 3) {
          logType = String(args[1] || 'activity_log');
          historyRowIndex = Number(args[2]);
        } else if (args.length === 2) {
          if (/^\d+$/.test(String(args[1]))) historyRowIndex = Number(args[1]);
          else logType = String(args[1] || 'activity_log');
        }
      }
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'actionLog.rollback', data: { logType, logId, historyRowIndex } },
      });
      const full = await store.read();
      const list = logType === 'special_log' ? full.specialLogs : full.actionLogs;
      const log = list.find((x) => x.id === logId);
      return { status: 200, revision: out.state.revision, body: { success: true, log, message: 'Log version restored.', dbRevision: out.state.revision } };
    }

    case 'fetchRecycleBinLogs': {
      const assetLogs = recycleAssets.map((a, idx) => {
        const legacy = mapAssetToLegacy(a, staffMap);
        const rRow = assetRecycleRow(a.id);
        return {
          ...legacy,
          recycleRow: rRow,
          originalRow: idx + 1,
          logType: 'asset_record',
          recordType: 'asset',
          title: `${a.tag}${a.model ? ` — ${a.model}` : ''}`,
          deletedAt: a.deletedAt,
          snapshot: legacy,
        };
      });
      const rbLogs = (state.recycleBin || []).map((r) => {
        const snap = r.snapshot || {};
        const isChangeLog = r.logType === 'change_log';
        return {
          id: snap.logId ?? snap.id ?? String(r.recycleRow),
          ...(isChangeLog ? { logId: snap.logId } : {}),
          recycleRow: r.recycleRow,
          originalRow: r.recycleRow,
          recordType: isChangeLog ? 'audit' : 'log',
          logType: r.logType || 'activity_log',
          status: snap.status || 'Deleted',
          site: snap.site || '',
          ...(snap.assetTag ? { assetTag: snap.assetTag } : {}),
          deletedAt: r.deletedAt,
          title: isChangeLog
            ? `[Audit] ${snap.assetTag || snap.logId}${snap.reason ? ` — ${snap.reason}` : ''}`
            : (snap.title || snap.action || `Deleted ${r.logType}`),
          ...(isChangeLog ? { description: snap.diffSummary || '' } : {}),
          snapshot: snap,
        };
      });
      const logs = [...assetLogs, ...rbLogs];
      return { status: 200, revision: state.revision, body: { success: true, logs, count: logs.length, dbRevision: state.revision } };
    }

    case 'restoreRecycleBinLog': {
      const ref = typeof arg0 === 'object' && arg0 !== null ? (arg0.recycleRow ?? arg0.id ?? arg0.assetId ?? arg0.tag ?? arg0.logId) : arg0;
      const refStr = String(ref ?? '').trim();
      const refNum = Number(ref);
      const asset =
        findAsset(state.assets, ref, true) ||
        (Number.isSafeInteger(refNum) ? recycleAssets.find((a) => assetRecycleRow(a.id) === refNum) : null);
      if (asset && asset.deletedAt) {
        const out = await store.mutate({
          requestId: randomUUID(),
          expectedRevision,
          command: { type: 'asset.restore', data: { id: asset.id } },
        });
        const restored = out.state.assets.find((a) => a.id === asset.id);
        const nextMap = new Map(out.state.staff.map((s) => [s.id, s]));
        return {
          status: 200,
          revision: out.state.revision,
          body: { success: true, restoredItem: mapAssetToLegacy(restored, nextMap), message: 'Asset restored.', dbRevision: out.state.revision },
        };
      }
      const rbEntry = refStr
        ? (state.recycleBin || []).find(
            (r) => String(r.recycleRow) === refStr || String(r.snapshot?.id || r.snapshot?.logId || '') === refStr
          )
        : null;
      if (!rbEntry) {
        return { status: 404, revision: state.revision, body: { success: false, code: 'ASSET_NOT_FOUND', message: 'Recycle bin record not found.' } };
      }
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'recycleBin.restore', data: { ref: String(rbEntry.recycleRow) } },
      });
      return {
        status: 200,
        revision: out.state.revision,
        body: {
          success: true,
          restoredItem: rbEntry.snapshot,
          message: rbEntry.logType === 'change_log' ? 'Audit history record restored.' : 'Recycle bin log restored.',
          dbRevision: out.state.revision,
        },
      };
    }

    case 'permanentDeleteRecycleBinLog': {
      const rawRef = typeof arg0 === 'object' && arg0 ? (arg0.recycleRow ?? arg0.id ?? arg0.assetId ?? arg0.tag ?? arg0.logId) : arg0;
      const ref = String(rawRef ?? '').trim();
      if (!ref) {
        return { status: 400, revision: state.revision, body: { success: false, code: 'INVALID_INPUT', message: 'Recycle bin identifier is required.' } };
      }
      const refNum = Number(ref);
      const asset =
        findAsset(state.assets, ref, true) ||
        (Number.isSafeInteger(refNum) ? recycleAssets.find((a) => assetRecycleRow(a.id) === refNum) : null);
      const rbEntry = !asset
        ? (state.recycleBin || []).find(
            (r) => String(r.recycleRow) === ref || String(r.snapshot?.id || r.snapshot?.logId || '') === ref
          )
        : null;
      const purgeId = asset && asset.deletedAt ? asset.id : rbEntry ? String(rbEntry.recycleRow) : ref;
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'asset.purge', data: { id: purgeId } },
      });
      return { status: 200, revision: out.state.revision, body: { success: true, message: 'Record permanently purged.', dbRevision: out.state.revision } };
    }

    case 'emptyRecycleBin': {
      const removedCount = recycleAssets.length + (state.recycleBin || []).length;
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'recycleBin.empty', data: {} },
      });
      return {
        status: 200,
        revision: out.state.revision,
        body: { success: true, removedCount, retainedCount: 0, message: `Removed ${removedCount} recycle entries.`, dbRevision: out.state.revision },
      };
    }

    case 'getDatabaseStorageHealth':
      return {
        status: 200,
        revision: state.revision,
        body: { success: true, ...computeStorageHealth(state) },
      };

    case 'compactDatabaseStorage': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : {};
      const pruneExpired = p.pruneExpiredSessions !== false;
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: {
          type: 'system.compact',
          data: {
            pruneExpiredSessions: pruneExpired,
            pruneOldReconciliations: p.pruneOldReconciliations === true,
          },
        },
      });
      let prunedExpiredDbSessions = 0;
      if (pruneExpired && typeof store.pruneExpiredSessions === 'function') {
        prunedExpiredDbSessions = await store.pruneExpiredSessions();
      }
      const fullAfter = await store.read();
      return {
        status: 200,
        revision: out.state.revision,
        body: { success: true, compacted: true, prunedExpiredDbSessions, ...computeStorageHealth(fullAfter) },
      };
    }

    case 'exportFullBackup': {
      const fullState = await store.read();
      const nowIso = new Date().toISOString();
      const health = computeStorageHealth(fullState);
      return {
        status: 200,
        revision: fullState.revision,
        body: {
          success: true,
          filename: `itam-backup-${nowIso.slice(0, 10)}-rev${fullState.revision}.json`,
          backup: {
            format: 'ITAssetMasterWebBackup',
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
              importProfiles: fullState.importProfiles || [],
            },
          },
          dbRevision: fullState.revision,
        },
      };
    }

    case 'generateMonthlyCloseReport':
    case 'getMonthlyCloseReport': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : { month: arg0 };
      const report = buildMonthlyCloseReport(state, p?.month);
      if (!report) {
        return { status: 400, revision: state.revision, body: { success: false, code: 'INVALID_INPUT', message: 'Month must be in YYYY-MM format.' } };
      }
      return {
        status: 200,
        revision: state.revision,
        body: { success: true, ...report, dbRevision: state.revision },
      };
    }

    default:
      return null;
  }
}
