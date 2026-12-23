import { randomUUID } from 'node:crypto';
import { computeLifecycle, normalizeTag, SERIAL_EXEMPT_STATUSES } from '../domain.mjs';
import { mapAssetToLegacy } from './mapper.mjs';
import { findAsset, resolveDirectFieldKey, toAssetFields } from './helpers.mjs';

function estimatedCategoryCost(category) {
  const cat = String(category || '').toLowerCase();
  if (cat.includes('mac') || cat.includes('apple')) return 2500;
  if (cat.includes('laptop') || cat.includes('notebook')) return 1800;
  if (cat.includes('pc') || cat.includes('computer')) return 1500;
  if (cat.includes('monitor')) return 400;
  return 800;
}

function buildAuditSummary(activeAssets) {
  const missingSerial = activeAssets.filter((a) => !String(a.serial || '').trim()).length;
  const missingUser = activeAssets.filter((a) => a.status === 'Checked out' && !a.staffId).length;
  const missingSite = activeAssets.filter((a) => !String(a.site || '').trim()).length;
  const brokenCount = activeAssets.filter((a) => a.status === 'Broken').length;
  const disposedCount = activeAssets.filter((a) => a.status === 'Disposed').length;
  const availableCount = activeAssets.filter((a) => a.status === 'Available').length;
  const checkedOutCount = activeAssets.filter((a) => a.status === 'Checked out').length;
  const missingTotal = missingSerial + missingUser + missingSite;
  const denom = Math.max(activeAssets.length, 1);
  const auditHealthScore = Math.round(Math.max(0, ((activeAssets.length - missingTotal) / denom) * 100) * 10) / 10;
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
    missingTotal,
  };
}

export async function handleAuditCapexRpc({ store, state, staffMap, activeAssets, method, arg0, expectedRevision }) {
  switch (method) {
    case 'executeAuditorQuickFix': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : null;
      if (!p) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'Missing quick fix payload.' } };
      }
      const fieldRaw = String(p.field || '').trim();
      const lower = fieldRaw.toLowerCase();
      const asset = findAsset(state.assets, p.tag || p.assetTag || p.id);
      if (!asset) {
        return { status: 404, revision: state.revision, body: { success: false, code: 'ASSET_NOT_FOUND', message: 'Target asset not found.' } };
      }

      const isAssignField = ['user email', 'email', 'assigned to', 'assigned user'].includes(lower);
      if (isAssignField) {
        const val = String(p.newValue ?? '').trim();
        let out;
        if (!val || val.toLowerCase() === 'unassigned') {
          if (!asset.staffId) {
            return { status: 200, revision: state.revision, body: { success: true, asset: mapAssetToLegacy(asset, staffMap), message: 'Already unassigned.', dbRevision: state.revision } };
          }
          out = await store.mutate({ requestId: randomUUID(), expectedRevision, command: { type: 'asset.unassign', data: { id: asset.id } } });
        } else {
          const staff = state.staff.find(
            (s) => s.status === 'Active' && (s.email.toLowerCase() === val.toLowerCase() || s.name.trim().toLowerCase() === val.toLowerCase())
          );
          if (!staff) {
            return { status: 404, revision: state.revision, body: { success: false, code: 'STAFF_NOT_FOUND', message: `Active staff '${val}' not found.` } };
          }
          out = await store.mutate({ requestId: randomUUID(), expectedRevision, command: { type: 'asset.assign', data: { id: asset.id, staffId: staff.id } } });
        }
        const updated = out.state.assets.find((a) => a.id === asset.id);
        const nextMap = new Map(out.state.staff.map((s) => [s.id, s]));
        return { status: 200, revision: out.state.revision, body: { success: true, asset: mapAssetToLegacy(updated, nextMap), message: 'Quick fix applied.', dbRevision: out.state.revision } };
      }

      const key = resolveDirectFieldKey(fieldRaw, asset);
      if (!key) {
        return { status: 400, revision: state.revision, body: { success: false, message: `Field '${fieldRaw}' is not supported for quick fix modification.` } };
      }
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'asset.edit', data: { id: asset.id, fields: toAssetFields({ [key]: p.newValue }, asset) } },
      });
      const updated = out.state.assets.find((a) => a.id === asset.id);
      const nextMap = new Map(out.state.staff.map((s) => [s.id, s]));
      return { status: 200, revision: out.state.revision, body: { success: true, asset: mapAssetToLegacy(updated, nextMap), message: 'Quick fix applied.', dbRevision: out.state.revision } };
    }

    case 'generateSpreadsheetAuditSheet': {
      const s = buildAuditSummary(activeAssets);
      return {
        status: 200,
        revision: state.revision,
        body: {
          success: true,
          sheetName: '_Asset_Data_Audit',
          totalIssues: s.missingTotal,
          totalFindings: s.missingTotal,
          healthScore: s.auditHealthScore,
          message: 'Data Audit report generated.',
          dbRevision: state.revision,
        },
      };
    }

    case 'generateSpreadsheetMultiAssetUserDashboard': {
      const counts = new Map();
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
          sheetName: '_User_Asset_Grouping',
          totalUsers,
          totalAssets,
          message: 'Multi-Asset User Dashboard generated.',
          dbRevision: state.revision,
        },
      };
    }

    case 'fetchCapexReportData':
    case 'getCapexReport':
    case 'getCapexSummary': {
      const currYear = new Date().getUTCFullYear();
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
        const cat = a.category || 'Other';
        const site = a.site || 'Unknown';
        breakdownByCategory[cat] = (breakdownByCategory[cat] || 0) + 1;
        breakdownBySite[site] = (breakdownBySite[site] || 0) + 1;

        const hasCost = a.cost !== null && a.cost !== undefined && a.cost !== '';
        const cost = hasCost ? Number(a.cost) : estimatedCategoryCost(cat);
        if (hasCost) {
          explicitCostCount++;
          totalActualValueNzd += cost;
        } else {
          estimatedCostCount++;
        }

        const isRetired = ['Disposed', 'Sold', 'Retired'].includes(a.status);
        if (isRetired) {
          retiredFleetCount++;
          continue;
        }
        activeFleetCount++;
        totalEstimatedValueNzd += cost;

        const life = computeLifecycle(a);
        const m = /^(\d{4})-/.exec(a.purchaseDate || '');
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
            retiredFleetCount,
          },
          breakdownByCategory,
          breakdownBySite,
          forecast,
          dbRevision: state.revision,
        },
      };
    }

    case 'fetchInventoryAuditStatus':
    case 'getInventoryAuditStatus':
    case 'getInventoryAuditReport': {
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
            disposedCount: s.disposedCount,
          },
          lastAuditDate: new Date().toISOString(),
          dbRevision: state.revision,
        },
      };
    }

    case 'applyAssetTigerImportBatch':
    case 'importNewAssetsFromTiger':
    case 'importNewAssetFromTiger': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : null;
      const previewRev = p?.previewRevision !== undefined ? Number(p.previewRevision) : NaN;
      if (!Number.isSafeInteger(previewRev) || previewRev <= 0) {
        return {
          status: 200,
          revision: state.revision,
          body: { success: false, code: 'TIGER_PREVIEW_REQUIRED', message: 'Upload and analyze the file again before applying changes.' },
        };
      }
      if (previewRev !== state.revision) {
        return {
          status: 200,
          revision: state.revision,
          body: { success: false, code: 'TIGER_PREVIEW_STALE', message: 'The database changed after analysis. No changes applied.' },
        };
      }

      const modifications = Array.isArray(p.modifications) ? p.modifications : [];
      const additions = Array.isArray(p.additions) ? p.additions : [];
      const seenBatchTags = new Set();
      const seenBatchSerials = new Set();

      for (const row of modifications) {
        if (!row) continue;
        const tag = String(row.assetTag || row.tag || row.assetId || row.id || '').trim();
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
        const tag = String(row.assetTag || row.tag || '').trim();
        const normKey = normalizeTag(tag);
        if (!normKey) {
          return { status: 400, revision: state.revision, body: { success: false, message: 'An addition row has no usable asset tag.' } };
        }
        if (seenBatchTags.has(normKey) || activeAssets.some((a) => normalizeTag(a.tag) === normKey)) {
          return { status: 409, revision: state.revision, body: { success: false, code: 'TAG_CONFLICT', message: `Duplicate or existing asset tag '${tag}'.` } };
        }
        seenBatchTags.add(normKey);
        const rowStatus = String(row.status ?? 'Available').trim() || 'Available';
        const serialVal = String(row.serial ?? row.serialNo ?? row.serialNumber ?? '').trim().toLowerCase();
        if (serialVal && !SERIAL_EXEMPT_STATUSES.has(rowStatus)) {
          const collidesActive = activeAssets.some(
            (a) => !SERIAL_EXEMPT_STATUSES.has(a.status) && String(a.serial || '').trim().toLowerCase() === serialVal
          );
          if (seenBatchSerials.has(serialVal) || collidesActive) {
            return { status: 409, revision: state.revision, body: { success: false, code: 'SERIAL_CONFLICT', message: `Duplicate or existing serial '${row.serial ?? row.serialNo ?? row.serialNumber}'.` } };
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
        const tag = String(row.assetTag || row.tag || row.assetId || row.id || '').trim();
        const asset = findAsset(latestAssets, tag);
        const patch = {};
        for (const ch of row.changes) {
          const key = resolveDirectFieldKey(ch.field, asset);
          if (key) patch[key] = ch.newValue;
        }
        if (Object.keys(patch).length > 0) {
          const out = await store.mutate({
            requestId: randomUUID(),
            expectedRevision: currentRev,
            command: { type: 'asset.edit', data: { id: asset.id, fields: toAssetFields(patch, asset) } },
          });
          currentRev = out.state.revision;
          latestAssets = out.state.assets;
          modifiedCount++;
        }
      }

      for (const row of additions) {
        if (!row) continue;
        const out = await store.mutate({
          requestId: randomUUID(),
          expectedRevision: currentRev,
          command: { type: 'asset.create', data: toAssetFields(row) },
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
          dbRevision: currentRev,
        },
      };
    }

    default:
      return null;
  }
}
