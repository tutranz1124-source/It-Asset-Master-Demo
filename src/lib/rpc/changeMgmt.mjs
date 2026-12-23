import { randomUUID } from 'node:crypto';
import { mapActivityToLegacy, mapAssetToLegacy, mapStaffToLegacy } from './mapper.mjs';
import { findAsset, findStaff, resolveDirectFieldKey, resolveStaffExact, toAssetFields, UNASSIGNED_SENTINELS } from './helpers.mjs';

const VALID_ASSET_STATUSES = new Set([
  'Available', 'Checked out', 'In repair', 'Broken', 'Lost', 'Retired', 'Disposed', 'Sold',
]);
const RETURN_STATUSES = new Set(['Available', 'In repair', 'Broken']);
const UNASSIGNABLE_ASSET_STATUSES = new Set(['broken', 'in repair', 'lost', 'disposed', 'retired', 'sold']);
const ASSIGN_FIELD_PRIORITY = {
  staffid: 1,
  'staff id': 1,
  'user email': 2,
  email: 2,
  'assigned to': 3,
  'assigned user': 3,
};

function isValidYmd(raw) {
  if (raw === '') return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [y, m, d] = raw.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d;
}

function findProposal(state, logId) {
  const idStr = String(logId || '').trim();
  if (!idStr) return null;
  return (state.changeProposals || []).find((p) => p.logId === idStr) || null;
}

export async function handleChangeMgmtRpc({ store, state, staffMap, method, arg0, args, expectedRevision }) {
  switch (method) {
    case 'getDirectAssetEditContext': {
      const ref = typeof arg0 === 'object' && arg0 !== null ? (arg0.assetId || arg0.id || arg0.tag) : arg0;
      const asset = findAsset(state.assets, ref);
      if (!asset) {
        return { status: 404, revision: state.revision, body: { success: false, code: 'ASSET_NOT_FOUND', message: 'Asset not found.' } };
      }
      return {
        status: 200,
        revision: state.revision,
        body: {
          success: true,
          asset: mapAssetToLegacy(asset, staffMap),
          dbRevision: state.revision,
          suggestedStaffId: asset.staffId || '',
          staffProfiles: state.staff.map((s) => ({ staffId: s.id, name: s.name, email: s.email, status: s.status })),
        },
      };
    }

    case 'saveAssetDirect': {
      const payload = arg0 || {};
      const asset = findAsset(state.assets, payload.assetId || payload.id);
      if (!asset) {
        return { status: 404, revision: state.revision, body: { success: false, code: 'ASSET_NOT_FOUND', message: 'Asset not found.' } };
      }
      const targetRev = Number.isSafeInteger(payload.expectedRevision) ? payload.expectedRevision : expectedRevision;
      const patch = {};
      for (const ch of Array.isArray(payload.changes) ? payload.changes : []) {
        const key = resolveDirectFieldKey(ch.field, asset);
        if (key) patch[key] = ch.newValue;
      }

      const hasStaffChange = payload.staffId !== undefined && payload.staffId !== '__KEEP__';
      const rawTargetStaff = hasStaffChange ? String(payload.staffId || '').trim() : '';
      const isUnassign = hasStaffChange && !rawTargetStaff && Boolean(asset.staffId);
      const resolvedStaff = rawTargetStaff ? findStaff(state.staff, rawTargetStaff) : null;
      const targetStaffId = hasStaffChange ? (resolvedStaff ? resolvedStaff.id : (rawTargetStaff || null)) : null;
      const isAssign = hasStaffChange && Boolean(targetStaffId) && targetStaffId !== asset.staffId;

      if (!isUnassign && !isAssign && Object.keys(patch).length === 0) {
        return {
          status: 200,
          revision: state.revision,
          body: { success: true, asset: mapAssetToLegacy(asset, staffMap), message: 'Asset saved.', dbRevision: state.revision },
        };
      }

      if (isUnassign) {
        if (!('status' in patch) || patch.status === 'Checked out') {
          patch.status = 'Available';
        }
        if (!('department' in patch)) {
          patch.department = '';
        }
      }

      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision: targetRev,
        command: {
          type: 'asset.saveDirect',
          data: {
            id: asset.id,
            fields: toAssetFields(patch, asset),
            hasStaffChange: isUnassign || isAssign,
            targetStaffId: isAssign ? targetStaffId : null,
          },
        },
      });

      const updated = out.state.assets.find((a) => a.id === asset.id);
      const nextMap = new Map(out.state.staff.map((s) => [s.id, s]));
      return {
        status: 200,
        revision: out.state.revision,
        body: { success: true, asset: mapAssetToLegacy(updated, nextMap), message: 'Asset saved.', dbRevision: out.state.revision },
      };
    }

    case 'fetchAssetMasterChangeLogs': {
      const p =
        arg0 && typeof arg0 === 'object' && !Array.isArray(arg0)
          ? arg0
          : args[1] && typeof args[1] === 'object' && !Array.isArray(args[1])
            ? args[1]
            : {};
      const proposals = [...(state.changeProposals || [])];
      const pending = proposals.filter((l) => l.status === 'Pending Review' || l.status === 'Conflict - Needs Reconciliation');
      const assetSiteById = new Map();
      const assetSiteByTag = new Map();
      for (const a of state.assets || []) {
        if (!a || !a.site) continue;
        if (a.id) assetSiteById.set(String(a.id), a.site);
        if (a.tag) assetSiteByTag.set(String(a.tag).trim().toUpperCase(), a.site);
      }
      const resolveLogSite = (l) => {
        const direct = String(l?.site || '').trim();
        if (direct) return direct;
        if (l?.assetId && assetSiteById.has(String(l.assetId))) return assetSiteById.get(String(l.assetId));
        const tagKey = String(l?.assetTag || '').trim().toUpperCase();
        if (tagKey && assetSiteByTag.has(tagKey)) return assetSiteByTag.get(tagKey);
        return '';
      };
      const siteSet = new Set();
      for (const s of state.settings?.sites || []) {
        const clean = String(s || '').trim();
        if (clean) siteSet.add(clean);
      }
      for (const l of proposals) {
        const rs = resolveLogSite(l);
        if (rs) siteSet.add(rs);
      }
      const availableSites = [...siteSet].sort((a, b) => a.localeCompare(b));

      let logs = proposals;
      if (p.pendingOnly === true || p.scope === 'pending_summary' || p.scope === 'active_pending' || p.status === 'pending_queue') {
        logs = pending;
      } else {
        if (p.status && p.status !== 'All' && p.status !== 'All Statuses') {
          logs = logs.filter((l) => String(l.status || '').toLowerCase() === String(p.status).trim().toLowerCase());
        }
        const siteFilter = String(p.site || '').trim().toLowerCase();
        if (siteFilter && siteFilter !== 'all' && siteFilter !== 'all sites') {
          logs = logs.filter((l) => resolveLogSite(l).toLowerCase() === siteFilter);
        }
        const tag = String(p.assetTag || p.tag || '').trim().toUpperCase();
        if (tag) {
          logs = logs.filter((l) => String(l.assetTag || '').toUpperCase().includes(tag));
        }
        const q = String(p.search || p.query || p.q || '').trim().toLowerCase();
        if (q) {
          logs = logs.filter((l) =>
            [l.logId, l.assetTag, l.reason, l.requestedBy, l.diffSummary, l.deviceName, l.status, resolveLogSite(l)].some((x) =>
              String(x || '').toLowerCase().includes(q)
            )
          );
        }
      }
      const isPendingSummary = p.pendingOnly === true || p.scope === 'pending_summary' || p.scope === 'active_pending' || p.status === 'pending_queue';
      const latestConfirmedByTag = {};
      if (isPendingSummary) {
        const appliedSorted = proposals
          .filter((l) => l.assetTag && l.status && (l.status === 'Confirmed & Applied' || l.status === 'Approved & Applied' || String(l.status).includes('Applied')))
          .sort((a, b) => String(b.confirmedAt || b.timestamp || '').localeCompare(String(a.confirmedAt || a.timestamp || '')));
        for (const l of appliedSorted) {
          const tagKey = String(l.assetTag).trim().toUpperCase();
          if (!latestConfirmedByTag[tagKey]) {
            latestConfirmedByTag[tagKey] = {
              lastModified: l.confirmedAt || l.timestamp || '',
              lastModifiedBy: l.confirmedBy || l.requestedBy || '',
              logId: l.logId || '',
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
          ...(isPendingSummary ? { latestConfirmedByTag } : {}),
          dbRevision: state.revision,
        },
      };
    }

    case 'deleteAssetChangeLog':
    case 'deleteAuditHistoryLog': {
      const logId = String(typeof arg0 === 'object' && arg0 ? (arg0.logId || arg0.id) : arg0 || '').trim();
      if (!logId) {
        return { status: 400, revision: state.revision, body: { success: false, code: 'INVALID_INPUT', message: 'Log ID is required.' } };
      }
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'changeLog.delete', data: { logId } },
      });
      return {
        status: 200,
        revision: out.state.revision,
        body: { success: true, logId, message: `Audit log '${logId}' moved to Recycle Bin.`, dbRevision: out.state.revision },
      };
    }

    case 'deleteAssetChangeLogsBatch':
    case 'deleteAuditHistoryBatch': {
      const rawIds = Array.isArray(arg0)
        ? arg0
        : arg0 && typeof arg0 === 'object'
          ? (Array.isArray(arg0.logIds) ? arg0.logIds : Array.isArray(arg0.ids) ? arg0.ids : [])
          : [];
      const cleanIds = [...new Set(rawIds.map((x) => String(x ?? '').trim()).filter(Boolean))];
      if (cleanIds.length === 0) {
        return { status: 400, revision: state.revision, body: { success: false, code: 'INVALID_INPUT', message: 'Select at least one audit log ID to delete.' } };
      }
      if (cleanIds.length > 200) {
        return { status: 400, revision: state.revision, body: { success: false, code: 'BATCH_TOO_LARGE', message: 'Select up to 200 audit logs per batch (Recycle Bin limit).' } };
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
            code: skippedProtected.length > 0 ? 'OFFICIAL_IMPORT_RECEIPT_IMMUTABLE' : 'PROPOSAL_NOT_FOUND',
            message: skippedProtected.length > 0 ? 'Selected records are read-only official import receipts.' : 'None of the selected audit logs were found.',
            skippedProtected,
            notFound,
            dbRevision: state.revision,
          },
        };
      }
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'changeLog.deleteBatch', data: { logIds: toDelete } },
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
          dbRevision: out.state.revision,
        },
      };
    }

    case 'clearAssetChangeLogs':
    case 'clearAuditHistory': {
      const targets = (state.changeProposals || []).filter(
        (p) => !/^CHG-ARIANE-/i.test(String(p.logId || '')) && !p.officialImportReceipt
      );
      if (targets.length === 0) {
        return {
          status: 200,
          revision: state.revision,
          body: { success: true, count: 0, message: 'Audit history is already empty.', dbRevision: state.revision },
        };
      }
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'changeLog.clear', data: {} },
      });
      return {
        status: 200,
        revision: out.state.revision,
        body: { success: true, count: targets.length, message: `Moved ${targets.length} audit history record(s) to Recycle Bin.`, dbRevision: out.state.revision },
      };
    }

    case 'submitStagedAssetChange':
    case 'proposeAssetChange':
    case 'submitAssetMasterRowChangeProposal': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : null;
      if (!p) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'Missing staged change data.' } };
      }
      const tag = String(p.assetTag || p.tag || '').trim();
      const assetRef = p.assetId || p.id || tag;
      if (!assetRef) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'Asset tag parameter required.' } };
      }
      const asset = findAsset(state.assets, assetRef);
      if (!asset) {
        return { status: 404, revision: state.revision, body: { success: false, message: `Target asset '${tag || assetRef}' not found in Asset Master.` } };
      }
      const changes = Array.isArray(p.changes) ? p.changes : [];
      const diffSummary = changes.length
        ? changes.map((c) => `${c.field}: ${c.oldValue ?? ''} -> ${c.newValue ?? ''}`).join('; ')
        : String(p.reason || 'Modification');
      const fieldsModified = changes.length ? changes.map((c) => c.field).join(', ') : 'Multiple';
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: {
          type: 'proposal.create',
          data: {
            assetId: asset.id,
            assetTag: asset.tag,
            deviceName: asset.model || String(p.deviceName || 'Hardware Asset'),
            site: asset.site || String(p.site || 'Global'),
            reason: String(p.reason || 'Modification'),
            diffSummary,
            fieldsModified,
            proposedAsset: {},
            rawChanges: changes,
            requestedBy: String(p.requestedBy || 'Staff'),
            requestedEmail: String(p.requestedEmail || ''),
          },
        },
      });
      return {
        status: 200,
        revision: out.state.revision,
        body: { success: true, logId: out.receipt.entityId, message: `Changes staged successfully for review (Log #${out.receipt.entityId}).`, dbRevision: out.state.revision },
      };
    }

    case 'fetchAssetChangeThread':
    case 'fetchChangeThread': {
      const logId = String(typeof arg0 === 'object' && arg0 ? (arg0.logId || arg0.id) : arg0 || '').trim();
      if (!logId) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'Log ID required.' } };
      }
      const log = findProposal(state, logId);
      if (!log) {
        return { status: 404, revision: state.revision, body: { success: false, message: `Log #${logId} not found.` } };
      }
      return { status: 200, revision: state.revision, body: { success: true, log, thread: log.thread || [], dbRevision: state.revision } };
    }

    case 'addAssetChangeComment':
    case 'addLogComment':
    case 'addThreadComment': {
      const isObj = arg0 && typeof arg0 === 'object';
      const logId = isObj ? String(arg0.logId || arg0.id || '') : String(arg0 || '');
      const author = isObj ? String(arg0.author || 'Staff') : String(args[1] || 'Staff');
      const message = isObj ? String(arg0.text || arg0.message || '') : String(args[2] || '');
      const tag = isObj ? String(arg0.tag || 'general') : String(args[3] || 'general');
      const authorEmail = isObj ? String(arg0.authorEmail || '') : String(args[4] || '');
      const role = isObj ? String(arg0.role || 'Staff') : String(args[5] || 'Staff');
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'proposal.comment.add', data: { logId, author, authorEmail, role, tag, message, type: 'comment' } },
      });
      const updated = findProposal(await store.read(), logId);
      return { status: 200, revision: out.state.revision, body: { success: true, thread: updated?.thread || [], message: 'Comment posted.', dbRevision: out.state.revision } };
    }

    case 'acknowledgeAssetThreadComment': {
      const isObj = arg0 && typeof arg0 === 'object';
      const logId = isObj ? String(arg0.logId || arg0.id || '') : String(arg0 || '');
      const messageId = isObj ? String(arg0.messageId || arg0.msgId || '') : String(args[1] || '');
      const acknowledgedBy = isObj ? String(arg0.checkerName || 'IT Admin') : String(args[2] || 'IT Admin');
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'proposal.comment.ack', data: { logId, messageId, acknowledgedBy } },
      });
      const updated = findProposal(await store.read(), logId);
      return { status: 200, revision: out.state.revision, body: { success: true, thread: updated?.thread || [], message: 'Comment acknowledged.', dbRevision: out.state.revision } };
    }

    case 'confirmAndApplyAssetChange':
    case 'applyActionLogReview':
    case 'approveAssetChange': {
      const isObj = arg0 && typeof arg0 === 'object';
      const logId = isObj ? String(arg0.logId || arg0.id || '') : String(arg0 || '');
      const approver = isObj ? String(arg0.approver || 'IT Admin') : String(args[1] || 'IT Admin');
      const prop = findProposal(state, logId);
      if (!prop) {
        return { status: 404, revision: state.revision, body: { success: false, message: `Log #${logId} not found.` } };
      }
      if (!['Pending Review', 'Conflict - Needs Reconciliation'].includes(prop.status)) {
        return { status: 400, revision: state.revision, body: { success: false, message: `Change request has already been processed (Current status: '${prop.status}').` } };
      }

      let currentRev = expectedRevision;
      let beforeSnapshot = null;
      let appliedAssetId = null;

      if (prop.reason === 'New Asset Proposal') {
        const rawProposed = prop.proposedAsset || { tag: prop.assetTag, model: prop.deviceName, site: prop.site };
        const createFields = toAssetFields(rawProposed);
        const assigneeRef = String(rawProposed.staffId || rawProposed.userEmail || rawProposed.assignedUser || '').trim();
        const hasAssigneeRef = Boolean(assigneeRef) && !UNASSIGNED_SENTINELS.has(assigneeRef.toLowerCase());
        let assignee = null;
        if (hasAssigneeRef) {
          const resolved = resolveStaffExact(state.staff, assigneeRef);
          if (resolved.ambiguous) {
            return {
              status: 409,
              revision: state.revision,
              body: { success: false, code: 'AMBIGUOUS_STAFF', message: `Multiple staff profiles match '${assigneeRef}'. Use email or Staff ID.` },
            };
          }
          if (!resolved.staff) {
            return {
              status: 404,
              revision: state.revision,
              body: { success: false, code: 'STAFF_NOT_FOUND', message: `Assignee '${assigneeRef}' not found.` },
            };
          }
          if (resolved.staff.status !== 'Active') {
            return {
              status: 409,
              revision: state.revision,
              body: { success: false, code: 'STAFF_INACTIVE', message: `Cannot assign to inactive staff '${resolved.staff.name}'.` },
            };
          }
          const rawStatusLower = String(rawProposed.status ?? '').trim().toLowerCase();
          if (UNASSIGNABLE_ASSET_STATUSES.has(rawStatusLower)) {
            return {
              status: 409,
              revision: state.revision,
              body: { success: false, code: 'ASSIGNMENT_STATUS_CONFLICT', message: `Cannot assign an asset with status '${rawProposed.status}'.` },
            };
          }
          assignee = resolved.staff;
          createFields.status = 'Available';
        } else if (createFields.status === 'Checked out') {
          createFields.status = 'Available';
        }
        const out = await store.mutate({
          requestId: randomUUID(),
          expectedRevision: currentRev,
          command: { type: 'asset.create', data: createFields },
        }, { skipAuditLog: true });
        currentRev = out.state.revision;
        appliedAssetId = out.receipt.entityId;
        if (assignee) {
          const assignOut = await store.mutate({
            requestId: randomUUID(),
            expectedRevision: currentRev,
            command: { type: 'asset.assign', data: { id: appliedAssetId, staffId: assignee.id } },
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
          const rawFieldLow = String(ch?.field || '').trim().toLowerCase();
          if (Object.hasOwn(ASSIGN_FIELD_PRIORITY, rawFieldLow)) {
            assignCandidates.push({ priority: ASSIGN_FIELD_PRIORITY[rawFieldLow], value: String(ch?.newValue ?? '').trim() });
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
              if (!('status' in patch) || patch.status === 'Checked out') patch.status = 'Available';
              if (!('department' in patch)) patch.department = '';
            }
          } else {
            const resolved = resolveStaffExact(state.staff, nonEmpty.value);
            if (resolved.ambiguous) {
              return {
                status: 409,
                revision: state.revision,
                body: { success: false, code: 'AMBIGUOUS_STAFF', message: `Multiple staff profiles match '${nonEmpty.value}'. Use email or Staff ID.` },
              };
            }
            if (!resolved.staff) {
              return {
                status: 404,
                revision: state.revision,
                body: { success: false, code: 'STAFF_NOT_FOUND', message: `Assignee '${nonEmpty.value}' not found.` },
              };
            }
            if (resolved.staff.status !== 'Active') {
              return {
                status: 409,
                revision: state.revision,
                body: { success: false, code: 'STAFF_INACTIVE', message: `Cannot assign to inactive staff '${resolved.staff.name}'.` },
              };
            }
            if (resolved.staff.id !== asset.staffId) {
              hasStaffChange = true;
              targetStaffId = resolved.staff.id;
            }
          }
        } else if (patch.status && patch.status !== 'Checked out' && asset.staffId) {
          // Staged proposal explicitly transitions an assigned asset away from Checked out
          hasStaffChange = true;
          targetStaffId = null;
          if (!('department' in patch)) patch.department = '';
        }

        if (Object.keys(patch).length > 0 || hasStaffChange) {
          const out = await store.mutate({
            requestId: randomUUID(),
            expectedRevision: currentRev,
            command: {
              type: 'asset.saveDirect',
              data: {
                id: asset.id,
                fields: toAssetFields(patch, asset),
                hasStaffChange,
                targetStaffId,
              },
            },
          }, { skipAuditLog: true });
          currentRev = out.state.revision;
        }
      }

      const fin = await store.mutate({
        requestId: randomUUID(),
        expectedRevision: currentRev,
        command: {
          type: 'proposal.updateStatus',
          data: { logId: prop.logId, status: 'Confirmed & Applied', actor: approver, reason: '', supersededByLogId: '', beforeSnapshot, appliedAssetId },
        },
      });
      return { status: 200, revision: fin.state.revision, body: { success: true, logId: prop.logId, message: 'Change confirmed and applied.', dbRevision: fin.state.revision } };
    }

    case 'rejectAssetChange': {
      const isObj = arg0 && typeof arg0 === 'object';
      const logId = isObj ? String(arg0.logId || arg0.id || '') : String(arg0 || '');
      const reason = isObj ? String(arg0.reason || 'Rejected by reviewer') : String(args[1] || 'Rejected by reviewer');
      const approver = isObj ? String(arg0.approver || 'IT Admin') : String(args[2] || 'IT Admin');
      const prop = findProposal(state, logId);
      if (!prop) {
        return { status: 404, revision: state.revision, body: { success: false, message: `Log #${logId} not found.` } };
      }
      if (!['Pending Review', 'Conflict - Needs Reconciliation'].includes(prop.status)) {
        return { status: 400, revision: state.revision, body: { success: false, message: `Change request has already been processed (Current status: '${prop.status}').` } };
      }
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'proposal.updateStatus', data: { logId: prop.logId, status: 'Rejected', actor: approver, reason, supersededByLogId: '', beforeSnapshot: prop.beforeSnapshot ?? null, appliedAssetId: prop.appliedAssetId ?? null } },
      });
      return { status: 200, revision: out.state.revision, body: { success: true, message: `Log #${logId} rejected.`, dbRevision: out.state.revision } };
    }

    case 'markAssetChangeSuperseded': {
      const isObj = arg0 && typeof arg0 === 'object';
      const logId = isObj ? String(arg0.logId || arg0.id || '') : String(arg0 || '');
      const reason = isObj ? String(arg0.reason || 'Superseded by administrative review') : String(args[1] || 'Superseded by administrative review');
      const supersededByLogId = isObj ? String(arg0.supersededByLogId || '') : String(args[2] || '');
      const prop = findProposal(state, logId);
      if (!prop) {
        return { status: 404, revision: state.revision, body: { success: false, message: `Change Log #${logId} not found.` } };
      }
      if (['Confirmed & Applied', 'Rejected'].includes(prop.status)) {
        return { status: 400, revision: state.revision, body: { success: false, message: `Change request has already been finalized with status '${prop.status}'.` } };
      }
      let out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'proposal.updateStatus', data: { logId: prop.logId, status: 'Superseded', actor: 'IT Admin', reason, supersededByLogId, beforeSnapshot: prop.beforeSnapshot ?? null, appliedAssetId: prop.appliedAssetId ?? null } },
      });
      out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision: out.state.revision,
        command: {
          type: 'proposal.comment.add',
          data: { logId: prop.logId, author: 'IT Admin', authorEmail: '', role: 'Admin', tag: 'superseded', message: `Proposal marked as superseded: ${reason}${supersededByLogId ? ` (Superseding Log: ${supersededByLogId})` : ''}`, type: 'status_change' },
        },
      });
      return { status: 200, revision: out.state.revision, body: { success: true, message: `Proposal #${logId} marked as superseded.`, dbRevision: out.state.revision } };
    }

    case 'createRevisedAssetChangeProposal': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : null;
      if (!p) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'Missing revised proposal payload.' } };
      }
      const origId = String(p.originalLogId || p.logId || '').trim();
      const orig = origId ? findProposal(state, origId) : null;
      const tag = String(p.assetTag || p.tag || orig?.assetTag || '').trim();
      const assetRef = p.assetId || p.id || orig?.assetId || tag;
      const asset = findAsset(state.assets, assetRef);
      if (!asset) {
        return { status: 404, revision: state.revision, body: { success: false, message: `Target asset '${tag || assetRef}' not found.` } };
      }
      const changes = Array.isArray(p.changes) ? p.changes : [];
      const diffSummary = changes.length ? changes.map((c) => `${c.field}: ${c.oldValue ?? ''} -> ${c.newValue ?? ''}`).join('; ') : String(p.reason || 'Revised Proposal');
      let out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: {
          type: 'proposal.create',
          data: {
            assetId: asset.id,
            assetTag: asset.tag,
            deviceName: asset.model || 'Hardware Asset',
            site: asset.site || 'Global',
            reason: String(p.reason || 'Revised Proposal'),
            diffSummary,
            fieldsModified: changes.map((c) => c.field).join(', ') || 'Multiple',
            proposedAsset: {},
            rawChanges: changes,
            requestedBy: String(p.requestedBy || 'Staff'),
            requestedEmail: String(p.requestedEmail || ''),
          },
        },
      });
      const newLogId = out.receipt.entityId;
      if (orig && !['Confirmed & Applied', 'Rejected'].includes(orig.status)) {
        out = await store.mutate({
          requestId: randomUUID(),
          expectedRevision: out.state.revision,
          command: { type: 'proposal.updateStatus', data: { logId: orig.logId, status: 'Superseded', actor: 'IT Admin', reason: 'Superseded by revised proposal', supersededByLogId: newLogId, beforeSnapshot: orig.beforeSnapshot ?? null, appliedAssetId: orig.appliedAssetId ?? null } },
        });
      }
      return { status: 200, revision: out.state.revision, body: { success: true, logId: newLogId, supersededLogId: orig?.logId || '', message: `Revised proposal #${newLogId} created.`, dbRevision: out.state.revision } };
    }

    case 'rollbackAssetChange': {
      const logId = String(typeof arg0 === 'object' && arg0 ? (arg0.logId || arg0.id) : arg0 || '').trim();
      if (!logId) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'Log ID parameter required for rollback.' } };
      }
      const prop = findProposal(state, logId);
      if (!prop) {
        return { status: 404, revision: state.revision, body: { success: false, message: 'Log not found.' } };
      }
      if (prop.status === 'Rolled Back') {
        return { status: 400, revision: state.revision, body: { success: false, message: `Change request #${logId} has already been rolled back.` } };
      }
      if (!['Confirmed & Applied', 'Approved', 'Applied'].includes(prop.status)) {
        return { status: 400, revision: state.revision, body: { success: false, message: `Only confirmed changes can be rolled back (Current status: '${prop.status}').` } };
      }
      let currentRev = expectedRevision;
      const isCreationLog = prop.reason === 'New Asset Proposal' || prop.reason === 'Direct Asset Registration';

      if (isCreationLog) {
        const createdRef = prop.appliedAssetId || prop.assetId || prop.assetTag;
        const created = createdRef ? findAsset(state.assets, createdRef) : null;
        if (!created) {
          return {
            status: 404,
            revision: state.revision,
            body: { success: false, code: 'ASSET_NOT_FOUND', message: 'Cannot roll back registration because the asset no longer exists or is already deleted.', dbRevision: state.revision },
          };
        }
        if (created.staffId) {
          const uOut = await store.mutate({ requestId: randomUUID(), expectedRevision: currentRev, command: { type: 'asset.unassign', data: { id: created.id } } }, { skipAuditLog: true });
          currentRev = uOut.state.revision;
        }
        const dOut = await store.mutate({ requestId: randomUUID(), expectedRevision: currentRev, command: { type: 'asset.delete', data: { id: created.id } } }, { skipAuditLog: true });
        currentRev = dOut.state.revision;
      } else if (prop.beforeSnapshot) {
        const snap = prop.beforeSnapshot;
        const targetRef = prop.appliedAssetId || prop.assetId || prop.assetTag;
        let asset = findAsset(state.assets, targetRef, true);
        if (!asset) {
          return {
            status: 404,
            revision: state.revision,
            body: { success: false, code: 'ASSET_NOT_FOUND', message: 'Cannot roll back because the target asset was permanently purged.', dbRevision: state.revision },
          };
        }

        const snapStaffId = snap.staffId ? String(snap.staffId).trim() : '';
        if (snapStaffId) {
          const prevStaff = findStaff(state.staff, snapStaffId);
          if (!prevStaff || prevStaff.status !== 'Active') {
            return {
              status: 409,
              revision: state.revision,
              body: {
                success: false,
                code: 'STAFF_OFFBOARDED',
                message: 'Cannot roll back assignment because the previous staff assignee is offboarded or no longer exists.',
                dbRevision: state.revision,
              },
            };
          }
        }

        if (asset.deletedAt) {
          const resOut = await store.mutate({
            requestId: randomUUID(),
            expectedRevision: currentRev,
            command: { type: 'asset.restore', data: { id: asset.id } },
          }, { skipAuditLog: true });
          currentRev = resOut.state.revision;
          asset = resOut.state.assets.find((a) => a.id === asset.id) || asset;
        }

        const rollbackFields = toAssetFields(snap, asset);
        if (!snapStaffId && rollbackFields.status === 'Checked out') {
          rollbackFields.status = 'Available';
        }
        const rOut = await store.mutate({
          requestId: randomUUID(),
          expectedRevision: currentRev,
          command: {
            type: 'asset.saveDirect',
            data: {
              id: asset.id,
              fields: rollbackFields,
              hasStaffChange: true,
              targetStaffId: snapStaffId || null,
            },
          },
        }, { skipAuditLog: true });
        currentRev = rOut.state.revision;
      } else {
        return {
          status: 400,
          revision: state.revision,
          body: {
            success: false,
            code: 'ROLLBACK_NOT_SUPPORTED',
            message: `Audit log #${logId} ('${prop.reason || 'Unknown'}') does not have a before-state snapshot and cannot be rolled back.`,
            dbRevision: state.revision,
          },
        };
      }

      const fin = await store.mutate({
        requestId: randomUUID(),
        expectedRevision: currentRev,
        command: { type: 'proposal.updateStatus', data: { logId: prop.logId, status: 'Rolled Back', actor: 'IT Admin', reason: 'Rolled back', supersededByLogId: '', beforeSnapshot: prop.beforeSnapshot ?? null, appliedAssetId: prop.appliedAssetId ?? null } },
      });
      return { status: 200, revision: fin.state.revision, body: { success: true, message: `Change #${logId} rolled back.`, dbRevision: fin.state.revision } };
    }

    case 'fetchAssetActivityHistory': {
      const ref = typeof arg0 === 'object' && arg0 !== null ? (arg0.assetTag || arg0.assetId || arg0.tag) : arg0;
      const asset = findAsset(state.assets, ref);
      const targetTag = (asset ? asset.tag : String(ref || '')).trim().toLowerCase();
      const targetId = asset ? asset.id : '';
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
          source: 'change_log',
          id: l.logId,
          title: l.reason || 'Asset Change Request',
          date: l.timestamp || '',
          rawDate: l.timestamp || '',
          status: l.status || '',
          category: 'Staged Modification',
          site: l.site || asset?.site || 'Global',
          user: l.requestedBy || '',
          email: l.requestedEmail || '',
          summary: l.diffSummary || '',
        });
      }
      for (const n of state.assetNotes || []) {
        if (!matchesTarget(n)) continue;
        activities.push({
          source: 'notes_log',
          id: n.noteId,
          title: `Asset Review Note (${asset?.tag || ref || ''})`,
          date: n.createdAt || '',
          rawDate: n.createdAt || '',
          status: n.status || '',
          category: 'Audit Note',
          site: n.site || asset?.site || 'Global',
          user: n.authorName || '',
          email: n.authorEmail || '',
          summary: n.noteText || '',
        });
      }
      for (const t of state.actionLogs || []) {
        if (!matchesTarget(t)) continue;
        activities.push({
          source: 'activity_log',
          id: t.id,
          title: t.title || t.type || 'Activity Log',
          date: t.createdAt || t.createdDate || t.date || t.timestamp || '',
          rawDate: t.createdAt || t.createdDate || t.date || t.timestamp || '',
          status: t.status || '',
          category: t.category || t.type || 'Activity',
          site: t.site || asset?.site || 'Global',
          user: t.fullName || t.user || '',
          email: t.email || '',
          summary: t.notes || t.description || '',
        });
      }
      for (const sp of state.specialLogs || []) {
        if (!matchesTarget(sp)) continue;
        activities.push({
          source: 'special_log',
          id: sp.id,
          title: sp.title || 'Special Action Log',
          date: sp.createdAt || sp.dateCreated || sp.date || sp.timestamp || '',
          rawDate: sp.createdAt || sp.dateCreated || sp.date || sp.timestamp || '',
          status: sp.status || '',
          category: sp.category || 'Special Action',
          site: sp.site || asset?.site || 'Global',
          user: sp.loggedBy || '',
          email: sp.email || '',
          summary: sp.notes || sp.details || '',
        });
      }
      activities.sort((a, b) => String(b.rawDate || '').localeCompare(String(a.rawDate || '')));
      return {
        status: 200,
        revision: state.revision,
        body: { success: true, activities, logs: activities, totalCount: activities.length, dbRevision: state.revision },
      };
    }

    case 'fetchAssetNotes':
    case 'fetchAssetDiscussions': {
      const ref = typeof arg0 === 'object' && arg0 !== null ? (arg0.assetTag || arg0.assetId || arg0.tag) : arg0;
      const asset = ref ? findAsset(state.assets, ref) : null;
      const targetTag = (asset ? asset.tag : String(ref || '')).trim().toLowerCase();
      const notes = (state.assetNotes || []).filter((n) => !ref || String(n.assetTag || '').toLowerCase() === targetTag);
      return {
        status: 200,
        revision: state.revision,
        body: { success: true, notes, assetNotes: asset ? asset.notes || '' : '', dbRevision: state.revision },
      };
    }

    case 'createAssetNote':
    case 'addAssetNote': {
      const p = arg0 || {};
      const targetTag = String(p.assetTag || p.tag || '').trim();
      if (!targetTag || !String(p.noteText || p.text || '').trim()) {
        return { status: 400, revision: state.revision, body: { success: false, code: 'REQUIRED_FIELD', message: 'Asset tag and note text are required.' } };
      }
      const matched = findAsset(state.assets, targetTag);
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: {
          type: 'assetNote.create',
          data: {
            assetTag: matched ? matched.tag : targetTag,
            noteText: String(p.noteText ?? p.text ?? ''),
            tag: String(p.tag || 'general'),
            site: String(p.site || matched?.site || 'Global'),
            deviceName: String(p.deviceName || matched?.model || ''),
            authorName: String(p.authorName || 'IT Admin'),
            authorEmail: String(p.authorEmail || ''),
            authorRole: String(p.authorRole || 'Admin'),
          },
        },
      });
      return {
        status: 200,
        revision: out.state.revision,
        body: { success: true, noteId: out.receipt.entityId, message: 'Note posted successfully.', dbRevision: out.state.revision },
      };
    }

    case 'updateAssetNoteStatus': {
      const isObj = arg0 && typeof arg0 === 'object';
      const noteId = isObj ? String(arg0.noteId || arg0.id || '') : String(arg0 || '');
      const status = isObj ? String(arg0.newStatus || arg0.status || 'Resolved') : String(args[1] || 'Resolved');
      const resolutionComment = isObj ? String(arg0.resolutionComment || '') : String(args[3] || '');
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: {
          type: 'assetNote.updateStatus',
          data: { noteId, status, reviewedBy: 'IT Admin', resolutionComment },
        },
      });
      return {
        status: 200,
        revision: out.state.revision,
        body: { success: true, message: `Note status updated to '${status}'.`, dbRevision: out.state.revision },
      };
    }

    case 'deleteAssetNote':
    case 'adminDeleteAssetNote': {
      const noteId = String(typeof arg0 === 'object' && arg0 ? (arg0.noteId || arg0.id) : arg0 || '').trim();
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'assetNote.delete', data: { noteId } },
      });
      return { status: 200, revision: out.state.revision, body: { success: true, message: 'Note deleted successfully.', dbRevision: out.state.revision } };
    }

    case 'bulkUpdateAssets':
    case 'adminBulkUpdateAssets': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : null;
      if (!p || !Array.isArray(p.ids) || p.ids.length === 0 || p.ids.length > 200) {
        return { status: 400, revision: state.revision, body: { success: false, code: 'INVALID_INPUT', message: 'Provide 1 to 200 asset IDs.' } };
      }
      const updates = p.updates && typeof p.updates === 'object' ? p.updates : null;
      if (!updates) {
        return { status: 400, revision: state.revision, body: { success: false, code: 'INVALID_INPUT', message: 'Updates object is required.' } };
      }
      const hasSite = 'site' in updates && updates.site !== undefined && String(updates.site).trim() !== '';
      const hasLoc = 'location' in updates && updates.location !== undefined;
      const hasStatus = 'status' in updates && updates.status !== undefined && String(updates.status).trim() !== '';
      const hasHealthDate = 'lastDeviceHealthCheckDate' in updates && updates.lastDeviceHealthCheckDate !== undefined;
      const hasVerify = 'verifyRequired' in updates && updates.verifyRequired !== undefined;
      if (!hasSite && !hasLoc && !hasStatus && !hasHealthDate && !hasVerify) {
        return { status: 400, revision: state.revision, body: { success: false, code: 'INVALID_INPUT', message: 'Select at least one field to update.' } };
      }
      if (hasStatus && !VALID_ASSET_STATUSES.has(String(updates.status))) {
        return { status: 400, revision: state.revision, body: { success: false, code: 'INVALID_STATUS', message: 'Invalid target asset status.' } };
      }
      if (hasHealthDate && !isValidYmd(String(updates.lastDeviceHealthCheckDate ?? '').trim())) {
        return { status: 400, revision: state.revision, body: { success: false, code: 'INVALID_DATE', message: 'Health check date must be YYYY-MM-DD.' } };
      }

      const cleanUpdates = {};
      if (hasSite) cleanUpdates.site = String(updates.site).trim();
      if (hasLoc) cleanUpdates.location = String(updates.location ?? '').trim();
      if (hasStatus) cleanUpdates.status = String(updates.status);
      if (hasHealthDate) cleanUpdates.lastDeviceHealthCheckDate = String(updates.lastDeviceHealthCheckDate ?? '').trim();
      if (hasVerify) cleanUpdates.verifyRequired = String(updates.verifyRequired ?? '').trim();

      const unassignIfNeeded = p.unassignIfNeeded === true;
      const eligibleIds = [];
      const updatedTags = [];
      const skipped = [];
      const seen = new Set();

      for (const rawId of p.ids) {
        const asset = findAsset(state.assets, rawId);
        if (!asset) {
          skipped.push({ id: String(rawId), reason: 'NOT_FOUND' });
          continue;
        }
        if (seen.has(asset.id)) continue;
        seen.add(asset.id);
        const targetStatus = hasStatus ? cleanUpdates.status : asset.status;
        if (hasStatus && targetStatus === 'Checked out' && !asset.staffId) {
          skipped.push({ id: asset.id, tag: asset.tag, reason: 'UNASSIGNED_CANNOT_CHECKOUT' });
          continue;
        }
        if (hasStatus && targetStatus !== 'Checked out' && asset.staffId && !unassignIfNeeded) {
          skipped.push({ id: asset.id, tag: asset.tag, reason: 'ASSIGNED_REQUIRES_UNASSIGN' });
          continue;
        }
        const willUnassign = hasStatus && targetStatus !== 'Checked out' && Boolean(asset.staffId) && unassignIfNeeded;
        const willChange =
          willUnassign ||
          (hasSite && String(asset.site || '') !== cleanUpdates.site) ||
          (hasLoc && String(asset.location || '') !== cleanUpdates.location) ||
          (hasStatus && String(asset.status || '') !== cleanUpdates.status) ||
          (hasHealthDate && String(asset.lastDeviceHealthCheckDate || '') !== cleanUpdates.lastDeviceHealthCheckDate) ||
          (hasVerify && String(asset.verifyRequired || '') !== cleanUpdates.verifyRequired);
        if (!willChange) {
          skipped.push({ id: asset.id, tag: asset.tag, reason: 'NO_CHANGE' });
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
            dbRevision: state.revision,
          },
        };
      }

      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: {
          type: 'asset.bulkUpdate',
          data: {
            ids: eligibleIds,
            updates: cleanUpdates,
            unassignIfNeeded,
          },
        },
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
          dbRevision: out.state.revision,
        },
      };
    }

    case 'bulkReturnStaffAssets':
    case 'offboardReturnStaffAssets': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : null;
      if (!p || !p.staffId || !Array.isArray(p.returns) || p.returns.length === 0 || p.returns.length > 100) {
        return { status: 400, revision: state.revision, body: { success: false, code: 'INVALID_INPUT', message: 'Staff ID and 1 to 100 return items are required.' } };
      }
      const staff = findStaff(state.staff, p.staffId);
      if (!staff) {
        return { status: 404, revision: state.revision, body: { success: false, code: 'STAFF_NOT_FOUND', message: 'Staff member not found.' } };
      }

      const dateStr = new Date().toISOString().slice(0, 10);
      const sharedNote = String(p.returnNote || '').trim();
      const validReturns = [];
      const returnedItems = [];
      const skipped = [];
      const seen = new Set();

      for (const item of p.returns) {
        const asset = findAsset(state.assets, item?.assetId);
        if (!asset || asset.staffId !== staff.id) {
          skipped.push({ assetId: String(item?.assetId || ''), reason: 'NOT_ASSIGNED_TO_STAFF' });
          continue;
        }
        if (seen.has(asset.id)) continue;
        seen.add(asset.id);
        const targetStatus = RETURN_STATUSES.has(String(item?.targetStatus || '')) ? String(item.targetStatus) : 'Available';
        const noteText = String(item?.note || sharedNote || '').trim();
        validReturns.push({ assetId: asset.id, targetStatus, note: noteText });
        returnedItems.push({
          assetId: asset.id,
          tag: asset.tag,
          model: asset.model || '',
          serial: asset.serial || '',
          condition: asset.condition || '',
          site: asset.site || '',
          targetStatus,
          note: noteText,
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
            offboardWarning: '',
            receiptData: { date: dateStr, staffId: staff.id, staffName: staff.name, staffEmail: staff.email, items: [] },
            dbRevision: state.revision,
          },
        };
      }

      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: {
          type: 'staff.bulkReturn',
          data: {
            staffId: staff.id,
            returns: validReturns,
            returnNote: sharedNote,
            offboardStaff: p.offboardStaff === true,
          },
        },
      });
      const updatedStaff = out.state.staff.find((st) => st.id === staff.id);
      const remaining = out.state.assets.filter((a) => !a.deletedAt && a.staffId === staff.id).length;
      const staffOffboarded = p.offboardStaff === true && staff.status !== 'Offboarded' && updatedStaff?.status === 'Offboarded';
      const offboardWarning = p.offboardStaff === true && !staffOffboarded && remaining > 0
        ? `Staff still holds ${remaining} active device(s) and remains Active.`
        : '';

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
            items: returnedItems,
          },
          dbRevision: out.state.revision,
        },
      };
    }

    case 'swapStaffAsset':
    case 'assetSwap': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : null;
      if (!p || !p.oldAssetId || !p.newAssetId) {
        return { status: 400, revision: state.revision, body: { success: false, code: 'INVALID_INPUT', message: 'Old device and replacement device are required.' } };
      }
      const oldAsset = findAsset(state.assets, p.oldAssetId);
      const newAsset = findAsset(state.assets, p.newAssetId);
      if (!oldAsset) {
        return { status: 404, revision: state.revision, body: { success: false, code: 'ASSET_NOT_FOUND', message: 'Current assigned device not found.' } };
      }
      if (!newAsset) {
        return { status: 404, revision: state.revision, body: { success: false, code: 'ASSET_NOT_FOUND', message: 'Replacement device not found.' } };
      }
      const staffRef = p.staffId || oldAsset.staffId;
      const staff = staffRef ? findStaff(state.staff, staffRef) : null;
      if (!staff) {
        return { status: 404, revision: state.revision, body: { success: false, code: 'STAFF_NOT_FOUND', message: 'Staff member not found.' } };
      }
      const oldTargetStatus = RETURN_STATUSES.has(String(p.oldTargetStatus || '')) ? String(p.oldTargetStatus) : 'In repair';
      const note = String(p.note || '').trim();

      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: {
          type: 'asset.swap',
          data: {
            staffId: staff.id,
            oldAssetId: oldAsset.id,
            newAssetId: newAsset.id,
            oldTargetStatus,
            note,
          },
        },
      });
      const nextMap = new Map(out.state.staff.map((s) => [s.id, s]));
      const updatedOld = out.state.assets.find((a) => a.id === oldAsset.id);
      const updatedNew = out.state.assets.find((a) => a.id === newAsset.id);
      const dateStr = new Date().toISOString().slice(0, 10);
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
            note,
          },
          message: `Swapped ${oldAsset.tag} (${oldTargetStatus}) → ${newAsset.tag} for ${staff.name}.`,
          dbRevision: out.state.revision,
        },
      };
    }

    default:
      return null;
  }
}
