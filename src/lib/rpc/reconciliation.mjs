import { randomUUID } from 'node:crypto';
import { normalizeTag } from '../domain.mjs';

function extractTigerRow(row = {}) {
  const tag = String(row.assetTag ?? row['Asset Tag ID'] ?? row.tag ?? '').trim();
  const serial = String(row.serial ?? row.serialNo ?? row.serialNumber ?? row['Serial No'] ?? '').trim();
  const model = String(row.model ?? row.deviceName ?? row.description ?? row['Description / Model'] ?? '').trim();
  const category = String(row.category ?? row.Category ?? '').trim();
  const site = String(row.site ?? row.Site ?? '').trim();
  const location = String(row.location ?? row.Location ?? '').trim();
  const status = String(row.status ?? row.Status ?? '').trim();
  const assignedUser = String(row.assignedUser ?? row['Assigned to'] ?? row.assignedTo ?? '').trim();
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
    const cSer = String(cand.serial || '').trim().toLowerCase();
    if (tSer && cSer && cSer === tSer) score += 10;
    const cModel = String(cand.model || '').trim().toLowerCase();
    if (tModel && cModel && cModel === tModel) score += 4;
    const cSite = String(cand.site || '').trim().toLowerCase();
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
        itemId: `ITEM-${index + 1}-${normTag || 'ROW'}`,
        assetTag: tiger.tag,
        serial: tiger.serial,
        site: tiger.site,
        status: tiger.status,
        classification: 'missing_in_reality',
        diffs: [{ field: 'Presence', reality: '(Missing)', tiger: tiger.tag || tiger.serial }],
        reality: null,
        tiger,
      },
    };
  }

  const owner = asset.staffId ? staffMap.get(asset.staffId) : null;
  const reality = {
    tag: asset.tag,
    serial: asset.serial || '',
    model: asset.model || '',
    category: asset.category || '',
    site: asset.site || '',
    location: asset.location || '',
    status: asset.status || '',
    assignedUser: owner ? owner.name : 'Unassigned',
  };

  const diffs = [];
  for (const [label, key] of [
    ['Serial No', 'serial'],
    ['Model', 'model'],
    ['Category', 'category'],
    ['Site', 'site'],
    ['Location', 'location'],
    ['Status', 'status'],
    ['Assigned to', 'assignedUser'],
  ]) {
    const tVal = String(tiger[key] || '').trim();
    const rVal = String(reality[key] || '').trim();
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
      classification: diffs.length > 0 ? 'diff' : 'match',
      diffs,
      reality,
      tiger,
    },
  };
}

function appendMissingInTiger(items, matchedIds, activeAssets, staffMap) {
  const matched = new Set(matchedIds);
  const tagCounts = new Map();
  for (const a of activeAssets) {
    const nt = normalizeTag(a.tag);
    if (nt) tagCounts.set(nt, (tagCounts.get(nt) || 0) + 1);
  }
  const out = [...items];
  for (const a of activeAssets) {
    if (matched.has(a.id)) continue;
    const owner = a.staffId ? staffMap.get(a.staffId) : null;
    const nt = normalizeTag(a.tag);
    const suffix = (tagCounts.get(nt) || 0) > 1 ? `-${String(a.id).slice(0, 8)}` : '';
    out.push({
      itemId: `ITEM-REAL-${nt || 'ASSET'}${suffix}`,
      assetId: a.id,
      assetTag: a.tag,
      serial: a.serial || '',
      site: a.site || '',
      status: a.status,
      classification: 'missing_in_tiger',
      diffs: [{ field: 'Presence', reality: a.tag, tiger: '(Missing)' }],
      reality: {
        tag: a.tag,
        serial: a.serial || '',
        model: a.model || '',
        category: a.category || '',
        site: a.site || '',
        location: a.location || '',
        status: a.status || '',
        assignedUser: owner ? owner.name : 'Unassigned',
      },
      tiger: null,
    });
  }
  return out;
}

function recomputeSummary(items) {
  const matchedCount = items.filter((i) => i.classification === 'match').length;
  const diffCount = items.filter((i) => i.classification === 'diff').length;
  const missingInRealityCount = items.filter((i) => i.classification === 'missing_in_reality').length;
  const missingInTigerCount = items.filter((i) => i.classification === 'missing_in_tiger').length;
  return {
    totalItems: items.length,
    matchedCount,
    diffCount,
    missingInRealityCount,
    missingInTigerCount,
    actionableCount: diffCount + missingInRealityCount + missingInTigerCount,
  };
}

function snapshotFreshness(state, session) {
  return {
    isStale: session.assetRevision !== state.revision,
    sessionRevision: session.assetRevision,
    currentRevision: state.revision,
  };
}

export async function handleReconciliationRpc({ store, state, staffMap, activeAssets, method, arg0, args, expectedRevision }) {
  switch (method) {
    case 'createReconciliationSession': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : null;
      const rows = Array.isArray(p?.rows) ? p.rows : [];
      if (!p || rows.length === 0) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'No valid data rows provided for reconciliation comparison.' } };
      }
      const fileName = String(p.fileName || 'AssetTiger_Snapshot.csv');
      const nowIso = new Date().toISOString();
      const sessionId = 'REC-' + nowIso.slice(0, 10).replace(/-/g, '') + '-' + randomUUID().slice(0, 6).toUpperCase();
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
        createdBy: 'IT Admin',
        sourceFileName: fileName,
        fileRowCount: rows.length,
        status: 'COMPLETED',
        phase: 'COMPLETED',
        totalSourceRows: rows.length,
        processedSourceRows: rows.length,
        nextExpectedOffset: rows.length,
        assetRevision: expectedRevision + 1,
        summary,
        matchedRealityTags: matchedIds,
        items,
      };
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'reconciliation.save', data: { session } },
      });
      return {
        status: 200,
        revision: out.state.revision,
        body: { success: true, sessionId, session, summary, dbRevision: out.state.revision },
      };
    }

    case 'listReconciliationSessions': {
      const list = (state.reconciliationSessions || []).map((s) => ({
        sessionId: s.sessionId,
        createdAt: s.createdAt,
        createdBy: s.createdBy,
        sourceFileName: s.sourceFileName,
        fileRowCount: s.fileRowCount,
        status: s.status,
        snapshotFreshness: snapshotFreshness(state, s),
        summary: s.summary,
        itemCount: Array.isArray(s.items) ? s.items.length : 0,
      }));
      return { status: 200, revision: state.revision, body: { success: true, sessions: list, dbRevision: state.revision } };
    }

    case 'getReconciliationSession': {
      const isObj = arg0 && typeof arg0 === 'object';
      const targetId = String(isObj ? (arg0.sessionId || arg0.id || '') : arg0 || '').trim();
      const includeItems = isObj ? Boolean(arg0.includeItems) : Boolean(args[1]);
      if (!targetId) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'Missing sessionId argument.' } };
      }
      const found = (state.reconciliationSessions || []).find((s) => s.sessionId === targetId);
      if (!found) {
        return { status: 404, revision: state.revision, body: { success: false, code: 'SESSION_NOT_FOUND', message: `Reconciliation session '${targetId}' not found.` } };
      }
      const sessionView = includeItems ? found : { ...found, items: undefined, itemCount: (found.items || []).length };
      return {
        status: 200,
        revision: state.revision,
        body: { success: true, session: sessionView, snapshotFreshness: snapshotFreshness(state, found), dbRevision: state.revision },
      };
    }

    case 'deleteReconciliationSession': {
      const targetId = String(arg0 && typeof arg0 === 'object' ? (arg0.sessionId || arg0.id || '') : arg0 || '').trim();
      if (!targetId) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'Missing sessionId argument.' } };
      }
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'reconciliation.delete', data: { sessionId: targetId } },
      });
      return {
        status: 200,
        revision: out.state.revision,
        body: { success: true, message: `Reconciliation session '${targetId}' removed successfully.`, dbRevision: out.state.revision },
      };
    }

    case 'startReconciliationJob': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : null;
      const totalRows = p ? Number(p.fileRowCount ?? (Array.isArray(p.rows) ? p.rows.length : 0)) : 0;
      if (!p || !Number.isFinite(totalRows) || totalRows <= 0) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'No valid data rows provided for reconciliation job.' } };
      }
      const fileName = String(p.fileName || 'AssetTiger_Snapshot.csv');
      const nowIso = new Date().toISOString();
      const sessionId = 'REC-' + nowIso.slice(0, 10).replace(/-/g, '') + '-' + randomUUID().slice(0, 6).toUpperCase();
      const jobRecord = {
        sessionId,
        createdAt: nowIso,
        createdBy: 'IT Admin',
        sourceFileName: fileName,
        sourceHeaders: Array.isArray(p.headers) ? p.headers : [],
        fileRowCount: totalRows,
        status: 'PROCESSING',
        phase: 'COMPARING',
        totalSourceRows: totalRows,
        processedSourceRows: 0,
        nextExpectedOffset: 0,
        assetRevision: expectedRevision + 1,
        summary: recomputeSummary([]),
        matchedRealityTags: [],
        items: [],
      };
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'reconciliation.save', data: { session: jobRecord } },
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
          phase: 'COMPARING',
          status: 'PROCESSING',
          dbRevision: out.state.revision,
        },
      };
    }

    case 'processReconciliationBatch': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : null;
      const sessionId = String(p?.sessionId || p?.id || '').trim();
      if (!sessionId) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'Missing sessionId.' } };
      }
      const found = (state.reconciliationSessions || []).find((s) => s.sessionId === sessionId);
      if (!found) {
        return { status: 404, revision: state.revision, body: { success: false, code: 'SESSION_NOT_FOUND', message: `Reconciliation session '${sessionId}' not found.` } };
      }
      if (found.status === 'COMPLETED') {
        return { status: 409, revision: state.revision, body: { success: false, code: 'SESSION_ALREADY_COMPLETED', message: 'Reconciliation session is already completed.' } };
      }
      if (p.expectedOffset !== undefined && p.expectedOffset !== null && Number(p.expectedOffset) !== Number(found.nextExpectedOffset || 0)) {
        return { status: 409, revision: state.revision, body: { success: false, code: 'OFFSET_MISMATCH', message: `Expected offset ${found.nextExpectedOffset || 0}, got ${p.expectedOffset}.` } };
      }
      const batchRows = Array.isArray(p.batchRows) ? p.batchRows : p.batchRows ? [p.batchRows] : [];
      const baseOffset = Number(found.processedSourceRows || 0);
      const matchedIds = [...(found.matchedRealityTags || [])];
      let nextItems = [...(found.items || [])];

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
        status: isComplete ? 'COMPLETED' : 'PROCESSING',
        phase: isComplete ? 'COMPLETED' : 'COMPARING',
        processedSourceRows,
        nextExpectedOffset: processedSourceRows,
        matchedRealityTags: matchedIds,
        items: nextItems,
        summary,
      };
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'reconciliation.save', data: { session: nextSession } },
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
          dbRevision: out.state.revision,
        },
      };
    }

    case 'getReconciliationJobProgress': {
      const targetId = String(arg0 && typeof arg0 === 'object' ? (arg0.sessionId || arg0.id || '') : arg0 || '').trim();
      if (!targetId) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'Missing sessionId.' } };
      }
      const found = (state.reconciliationSessions || []).find((s) => s.sessionId === targetId);
      if (!found) {
        return { status: 404, revision: state.revision, body: { success: false, code: 'SESSION_NOT_FOUND', message: `Reconciliation session '${targetId}' not found.` } };
      }
      const total = Math.max(1, Number(found.totalSourceRows || 1));
      const percentComplete = found.status === 'COMPLETED' ? 100 : Math.min(99, Math.round((Number(found.processedSourceRows || 0) / total) * 100));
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
          dbRevision: state.revision,
        },
      };
    }

    case 'getReconciliationSessionResultsPage': {
      const isObj = arg0 && typeof arg0 === 'object';
      const targetId = String(isObj ? (arg0.sessionId || arg0.id || '') : arg0 || '').trim();
      const page = Math.max(1, Number(isObj ? (arg0.page ?? 1) : (args[1] ?? 1)));
      const pageSize = Number(isObj ? (arg0.pageSize ?? 50) : (args[2] ?? 50));
      const filter = String(isObj ? (arg0.filter ?? 'diffs') : (args[3] ?? 'diffs'));
      const search = String(isObj ? (arg0.search ?? '') : (args[4] ?? '')).trim().toLowerCase();
      const site = String(isObj ? (arg0.site ?? '') : (args[5] ?? '')).trim().toLowerCase();

      if (!targetId) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'Missing sessionId.' } };
      }
      if (![50, 100, 150, 200].includes(pageSize)) {
        return { status: 400, revision: state.revision, body: { success: false, code: 'INVALID_PAGE_SIZE', message: 'Invalid pageSize. Supported sizes: 50, 100, 150, 200.' } };
      }
      const found = (state.reconciliationSessions || []).find((s) => s.sessionId === targetId);
      if (!found) {
        return { status: 404, revision: state.revision, body: { success: false, code: 'SESSION_NOT_FOUND', message: `Reconciliation session '${targetId}' not found.` } };
      }

      const allItems = found.items || [];
      const availableSites = [...new Set(allItems.map((i) => i.site).filter(Boolean))].sort();
      const hasUnspecifiedSites = allItems.some((i) => !i.site);

      const filtered = allItems.filter((item) => {
        if (filter === 'diffs' && item.classification === 'match') return false;
        if (filter === 'matched' && item.classification !== 'match') return false;
        if (filter === 'missing_in_reality' && item.classification !== 'missing_in_reality') return false;
        if (filter === 'missing_in_tiger' && item.classification !== 'missing_in_tiger') return false;
        if (site && String(item.site || '').toLowerCase() !== site) return false;
        if (search && ![item.assetTag, item.serial, item.site, item.status].some((x) => String(x || '').toLowerCase().includes(search))) return false;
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
          dbRevision: state.revision,
        },
      };
    }

    case 'getReconciliationSessionItem': {
      const isObj = arg0 && typeof arg0 === 'object';
      const targetId = String(isObj ? (arg0.sessionId || arg0.id || '') : arg0 || '').trim();
      const itemId = String(isObj ? (arg0.itemId || '') : (args[1] || '')).trim();
      if (!targetId || !itemId) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'Missing sessionId or itemId.' } };
      }
      const found = (state.reconciliationSessions || []).find((s) => s.sessionId === targetId);
      if (!found) {
        return { status: 404, revision: state.revision, body: { success: false, code: 'SESSION_NOT_FOUND', message: `Reconciliation session '${targetId}' not found.` } };
      }
      const item = (found.items || []).find((i) => i.itemId === itemId);
      if (!item) {
        return { status: 404, revision: state.revision, body: { success: false, message: `Item '${itemId}' not found in session '${targetId}'.` } };
      }
      return {
        status: 200,
        revision: state.revision,
        body: { success: true, sessionId: targetId, item, snapshotFreshness: snapshotFreshness(state, found), dbRevision: state.revision },
      };
    }

    default:
      return null;
  }
}
