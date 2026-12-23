import { randomUUID } from 'node:crypto';
import { mapActivityToLegacy, mapStaffToLegacy } from './mapper.mjs';
import { findAsset, findStaff, toStaffFields } from './helpers.mjs';

function resolveStaffForDelete(staffList, identifier) {
  const idStr = String(identifier || '').trim();
  if (!idStr) return { error: { status: 400, message: 'Staff identifier is required.' } };
  const direct = staffList.find(
    (s) => s.id.toLowerCase() === idStr.toLowerCase() || (s.staffCode && s.staffCode.toLowerCase() === idStr.toLowerCase())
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

export async function handleStaffRpc({ store, state, activeAssets, method, arg0, args, expectedRevision }) {
  switch (method) {
    case 'fetchStaffDirectory':
    case 'getStaffDirectoryData':
    case 'fetchStaffDirectoryFullData': {
      const staff = state.staff.map(mapStaffToLegacy);
      return { status: 200, revision: state.revision, body: { success: true, staff, rawRows: staff, dbRevision: state.revision } };
    }

    case 'getStaffDetails': {
      const targetId = String(typeof arg0 === 'object' && arg0 ? (arg0.staffId || arg0.id || arg0.email || arg0.name) : arg0 || '').trim();
      const lower = targetId.toLowerCase();
      const matched = targetId
        ? state.staff.find(
            (s) =>
              s.id.toLowerCase() === lower ||
              (s.staffCode && s.staffCode.toLowerCase() === lower) ||
              s.email.toLowerCase() === lower ||
              s.name.trim().toLowerCase() === lower
          )
        : null;
      if (!matched) {
        return { status: 404, revision: state.revision, body: { success: false, code: 'STAFF_NOT_FOUND', message: `Staff member '${targetId}' not found.` } };
      }
      return { status: 200, revision: state.revision, body: { success: true, staff: mapStaffToLegacy(matched), dbRevision: state.revision } };
    }

    case 'fetchStaffChangeLogs': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : {};
      const allLogs = Array.isArray(state.staffChangeLogs) && state.staffChangeLogs.length > 0
        ? state.staffChangeLogs
        : state.activity.filter((e) => String(e.action || '').startsWith('staff.')).map(mapActivityToLegacy);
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
          dbRevision: state.revision,
        },
      };
    }

    case 'adminCreateStaffRecord':
    case 'createStaffRecord': {
      const raw = arg0 || {};
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'staff.create', data: toStaffFields(raw) },
      });
      const saved = out.state.staff.find((s) => s.id === out.receipt.entityId);
      return {
        status: 200,
        revision: out.state.revision,
        body: { success: true, staff: mapStaffToLegacy(saved), message: 'Staff created.', dbRevision: out.state.revision },
      };
    }

    case 'adminSaveStaffMember':
    case 'saveStaffMember':
    case 'adminUpdateStaffRecord':
    case 'updateStaffRecord': {
      const raw = arg0 || {};
      const explicitRef = String(raw.staffId || raw.id || '').trim();
      const isUpdateOnly = method === 'adminUpdateStaffRecord' || method === 'updateStaffRecord';
      if (isUpdateOnly && !explicitRef) {
        return { status: 400, revision: state.revision, body: { success: false, code: 'INVALID_INPUT', message: 'Staff ID is required for update.' } };
      }
      const existing = explicitRef ? findStaff(state.staff, explicitRef) : null;
      if (explicitRef && !existing) {
        return { status: 404, revision: state.revision, body: { success: false, code: 'STAFF_NOT_FOUND', message: `Staff member '${explicitRef}' not found.` } };
      }
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: existing
          ? { type: 'staff.edit', data: { id: existing.id, fields: toStaffFields(raw, existing) } }
          : { type: 'staff.create', data: toStaffFields(raw) },
      });
      const saved = out.state.staff.find((s) => s.id === (existing?.id || out.receipt.entityId));
      return {
        status: 200,
        revision: out.state.revision,
        body: { success: true, staff: mapStaffToLegacy(saved), message: 'Staff saved.', dbRevision: out.state.revision },
      };
    }

    case 'adminDeleteStaffRow':
    case 'deleteStaffMember':
    case 'adminDeleteStaffRecord':
    case 'deleteStaffRecord': {
      const identifier = typeof arg0 === 'object' && arg0 ? (arg0.staffId || arg0.id || arg0.email || arg0.name) : arg0;
      const res = resolveStaffForDelete(state.staff, identifier);
      if (res.error) {
        return { status: res.error.status, revision: state.revision, body: { success: false, message: res.error.message } };
      }
      const assignedCount = activeAssets.filter((a) => a.staffId === res.staff.id).length;
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'staff.delete', data: { id: res.staff.id } },
      });
      return {
        status: 200,
        revision: out.state.revision,
        body: { success: true, unassignedAssetsCount: assignedCount, message: 'Staff record deleted.', dbRevision: out.state.revision },
      };
    }

    case 'adminReconcileFormerEmployee':
    case 'reconcileFormerEmployeeUser': {
      const raw = arg0 || {};
      const staff = findStaff(state.staff, raw.staffId || raw.id || raw.email);
      if (!staff) {
        return { status: 404, revision: state.revision, body: { success: false, code: 'STAFF_NOT_FOUND', message: 'Staff member not found.' } };
      }
      let currentRev = expectedRevision;
      const assigned = activeAssets.filter((a) => a.staffId === staff.id);
      for (const a of assigned) {
        const out = await store.mutate({
          requestId: randomUUID(),
          expectedRevision: currentRev,
          command: { type: 'asset.unassign', data: { id: a.id } },
        });
        currentRev = out.state.revision;
      }
      const offOut = await store.mutate({
        requestId: randomUUID(),
        expectedRevision: currentRev,
        command: { type: 'staff.edit', data: { id: staff.id, fields: toStaffFields({ status: 'Offboarded' }, staff) } },
      });
      return {
        status: 200,
        revision: offOut.state.revision,
        body: { success: true, updatedAssetsCount: assigned.length, message: 'Staff offboarded.', dbRevision: offOut.state.revision },
      };
    }

    case 'adminLinkAssetUserToStaffProfile':
    case 'reconcileUnlinkedAssetUser': {
      const staffRef = arg0;
      const tags = Array.isArray(args[1]) ? args[1] : [];
      const staff = findStaff(state.staff, staffRef);
      if (!staff) {
        return { status: 404, revision: state.revision, body: { success: false, code: 'STAFF_NOT_FOUND', message: 'Staff member not found.' } };
      }
      const uniqueAssetIds = [];
      const seenIds = new Set();
      for (const tag of tags) {
        const asset = findAsset(state.assets, tag);
        if (!asset) {
          return { status: 404, revision: state.revision, body: { success: false, code: 'ASSET_NOT_FOUND', message: `Asset '${tag}' not found.` } };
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
          const out = await store.mutate({
            requestId: randomUUID(),
            expectedRevision: currentRev,
            command: { type: 'asset.assign', data: { id: asset.id, staffId: staff.id } },
          });
          currentRev = out.state.revision;
          latestAssets = out.state.assets;
          count++;
        }
      }
      return { status: 200, revision: currentRev, body: { success: true, count, message: `Linked ${count} asset(s).`, dbRevision: currentRev } };
    }

    case 'adminResolveStaffRow': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : null;
      if (!p) {
        return { status: 400, revision: state.revision, body: { success: false, code: 'INVALID_INPUT', message: 'Missing resolution payload.' } };
      }
      const action = String(p.action || 'LINK_TO_PROFILE');
      if (action !== 'LINK_TO_PROFILE') {
        return { status: 400, revision: state.revision, body: { success: false, code: 'INVALID_ACTION', message: `Unsupported resolution action '${action}'.` } };
      }
      const target = findStaff(state.staff, p.targetStaffId);
      if (!target) {
        return { status: 404, revision: state.revision, body: { success: false, code: 'STAFF_NOT_FOUND', message: `Target staff profile '${p.targetStaffId || ''}' not found.` } };
      }
      let currentRev = expectedRevision;
      if (p.sourceStaffId) {
        const source = findStaff(state.staff, p.sourceStaffId);
        if (!source) {
          return { status: 404, revision: state.revision, body: { success: false, code: 'STAFF_NOT_FOUND', message: `Source staff profile '${p.sourceStaffId}' not found.` } };
        }
        if (source.id === target.id) {
          return { status: 400, revision: state.revision, body: { success: false, code: 'INVALID_INPUT', message: 'Cannot link or delete a staff profile against itself.' } };
        }
        for (const a of activeAssets.filter((x) => x.staffId === source.id)) {
          const out = await store.mutate({
            requestId: randomUUID(),
            expectedRevision: currentRev,
            command: { type: 'asset.assign', data: { id: a.id, staffId: target.id } },
          });
          currentRev = out.state.revision;
        }
        const delOut = await store.mutate({
          requestId: randomUUID(),
          expectedRevision: currentRev,
          command: { type: 'staff.delete', data: { id: source.id } },
        });
        currentRev = delOut.state.revision;
      }
      return {
        status: 200,
        revision: currentRev,
        body: { success: true, staff: mapStaffToLegacy(target), message: 'Staff row resolved.', dbRevision: currentRev },
      };
    }

    case 'adminPreviewStaffImport': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : null;
      const rows = Array.isArray(p?.rows) ? p.rows : null;
      if (!rows) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'Import rows array is required.' } };
      }
      const results = [];
      let newCount = 0;
      let updateCount = 0;
      let invalidCount = 0;

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i] || {};
        const name = String(r.name || r.fullName || '').trim();
        const email = String(r.email || '').trim().toLowerCase();
        const staffCode = String(r.staffCode || '').trim();
        if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          invalidCount++;
          results.push({ rowIndex: i + 1, action: 'invalid', reason: 'Missing name or valid email', data: r });
          continue;
        }
        const match = state.staff.find(
          (s) =>
            (r.staffId && s.id === r.staffId) ||
            (staffCode && s.staffCode && s.staffCode.toLowerCase() === staffCode.toLowerCase()) ||
            s.email.toLowerCase() === email
        );
        if (match) {
          updateCount++;
          results.push({ rowIndex: i + 1, action: 'update', targetId: match.id, data: r });
        } else {
          newCount++;
          results.push({ rowIndex: i + 1, action: 'new', data: r });
        }
      }

      const sessionId = randomUUID().replace(/-/g, '');
      const expiresAtUtc = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
      const summary = { total: rows.length, newCount, updateCount, invalidCount };
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: {
          type: 'staff.importSession.save',
          data: {
            sessionId,
            fileName: String(p.fileName || 'staff_list.csv'),
            rows,
            summary,
            results,
            expiresAtUtc,
          },
        },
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
          dbRevision: out.state.revision,
        },
      };
    }

    case 'adminCommitStaffImport': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : {};
      const sessionId = String(p.importSessionId || '').trim();
      const session = (state.staffImportSessions || []).find((s) => s.sessionId === sessionId);
      const exp = Date.parse(session?.expiresAtUtc);
      if (!session || !Number.isFinite(exp) || exp <= Date.now()) {
        return { status: 404, revision: state.revision, body: { success: false, code: 'SESSION_NOT_FOUND', message: 'Import session is missing or expired.' } };
      }
      let currentRev = expectedRevision;
      let latestState = state;
      let createdCount = 0;
      let updatedCount = 0;
      let skippedCount = 0;

      for (const item of session.results || []) {
        if (item.action === 'new') {
          const out = await store.mutate({
            requestId: randomUUID(),
            expectedRevision: currentRev,
            command: { type: 'staff.create', data: toStaffFields(item.data) },
          });
          currentRev = out.state.revision;
          latestState = out.state;
          createdCount++;
        } else if (item.action === 'update' && item.targetId) {
          const existing = latestState.staff.find((s) => s.id === item.targetId);
          if (existing) {
            const out = await store.mutate({
              requestId: randomUUID(),
              expectedRevision: currentRev,
              command: { type: 'staff.edit', data: { id: existing.id, fields: toStaffFields(item.data, existing) } },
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

      const consumeOut = await store.mutate({
        requestId: randomUUID(),
        expectedRevision: currentRev,
        command: { type: 'staff.importSession.consume', data: { sessionId } },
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
          dbRevision: consumeOut.state.revision,
        },
      };
    }

    default:
      return null;
  }
}
