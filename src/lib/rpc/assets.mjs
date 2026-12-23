import { randomUUID } from 'node:crypto';
import { normalizeTag, SERIAL_EXEMPT_STATUSES } from '../domain.mjs';
import { mapAssetToLegacy, mapSettingsToLegacy, mapStaffToLegacy } from './mapper.mjs';
import { findAsset, resolveStaffExact, toAssetFields, UNASSIGNED_SENTINELS } from './helpers.mjs';

const UNASSIGNABLE_ASSET_STATUSES = new Set(['broken', 'in repair', 'lost', 'disposed', 'retired', 'sold']);

function generateUniqueAssetTag(assets) {
  const existing = new Set(assets.map((a) => normalizeTag(a.tag)).filter(Boolean));
  for (let i = assets.length + 1; i <= assets.length + 10000; i += 1) {
    const candidate = `AST-${String(i).padStart(4, '0')}`;
    if (!existing.has(normalizeTag(candidate))) return candidate;
  }
  return `AST-${randomUUID().slice(0, 6).toUpperCase()}`;
}

function evaluateAssignmentConsistency(asset, staffMap) {
  const owner = asset.staffId ? staffMap.get(asset.staffId) || null : null;
  const conflictErrors = [];
  if (asset.staffId && !owner) conflictErrors.push('STAFF_MISSING: Linked staffId does not exist in directory.');
  if (owner && owner.status !== 'Active') conflictErrors.push(`STAFF_OFFBOARDED: Linked staff '${owner.name}' is ${owner.status}.`);
  if (Boolean(asset.staffId) !== (asset.status === 'Checked out')) {
    conflictErrors.push(`STATUS_MISMATCH: Asset status '${asset.status}' conflicts with assignment.`);
  }
  const hasConflict = conflictErrors.length > 0;
  const validationState = hasConflict ? 'CONFLICT' : asset.staffId ? 'LINKED' : 'UNASSIGNED';
  return {
    hasConflict,
    validationState,
    conflictErrors,
    owner,
    holdingStaff: owner ? [`${owner.name} (${owner.id}) [${owner.status}]`] : [],
  };
}

export async function handleAssetsRpc({ store, state, staffMap, activeAssets, method, arg0, expectedRevision }) {
  switch (method) {
    case 'fetchAssetMasterFullData':
    case 'getAssetMasterInitialData':
    case 'fetchAssetMasterSyncData':
      return {
        status: 200,
        revision: state.revision,
        body: {
          success: true,
          dbRevision: state.revision,
          assets: activeAssets.map((a) => mapAssetToLegacy(a, staffMap)),
          staff: state.staff.map(mapStaffToLegacy),
          ...mapSettingsToLegacy(state.settings),
          timestamp: new Date().toISOString(),
        },
      };

    case 'getAssetDetails':
    case 'fetchAssetDetails':
    case 'getAssetMasterDetails': {
      const ref = typeof arg0 === 'object' && arg0 !== null ? (arg0.assetId || arg0.id || arg0.tag) : arg0;
      const asset = findAsset(state.assets, ref);
      if (!asset) {
        return { status: 404, revision: state.revision, body: { success: false, code: 'ASSET_NOT_FOUND', message: 'Asset not found.' } };
      }
      return { status: 200, revision: state.revision, body: { success: true, asset: mapAssetToLegacy(asset, staffMap), dbRevision: state.revision } };
    }

    case 'addNewAssetRecord': {
      const raw = arg0 && typeof arg0 === 'object' ? arg0 : {};
      const fields = toAssetFields(raw);
      if (!fields.tag.trim()) {
        fields.tag = generateUniqueAssetTag(state.assets);
      }
      const assigneeRef = String(raw.staffId || raw.userEmail || raw.assignedUser || '').trim();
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
        assignee = resolved.staff;
      }
      if (assignee && assignee.status !== 'Active') {
        return {
          status: 409,
          revision: state.revision,
          body: { success: false, code: 'STAFF_INACTIVE', message: `Cannot assign to inactive staff '${assignee.name}'.` },
        };
      }
      if (assignee) {
        const rawStatusLower = String(raw.status ?? '').trim().toLowerCase();
        if (UNASSIGNABLE_ASSET_STATUSES.has(rawStatusLower)) {
          return {
            status: 409,
            revision: state.revision,
            body: { success: false, code: 'ASSIGNMENT_STATUS_CONFLICT', message: `Cannot assign an asset with status '${raw.status}'.` },
          };
        }
        fields.status = 'Available';
      } else if (fields.status === 'Checked out') {
        fields.status = 'Available';
      }
      const createOut = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'asset.create', data: fields },
      });
      let finalState = createOut.state;
      const createdId = createOut.receipt.entityId;
      if (assignee) {
        const assignOut = await store.mutate({
          requestId: randomUUID(),
          expectedRevision: finalState.revision,
          command: { type: 'asset.assign', data: { id: createdId, staffId: assignee.id } },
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
          dbRevision: finalState.revision,
        },
      };
    }

    case 'proposeNewAssetRecord': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : null;
      if (!p) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'Missing asset proposal payload.' } };
      }
      const tag = String(p.assetTag || p.tag || '').trim();
      if (!tag || !normalizeTag(tag)) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'Asset Tag is required to submit proposal.' } };
      }
      const targetNorm = normalizeTag(tag);
      if (activeAssets.some((a) => normalizeTag(a.tag) === targetNorm)) {
        return { status: 409, revision: state.revision, body: { success: false, code: 'TAG_CONFLICT', message: `Cannot propose new asset: Asset tag '${tag}' already exists in Asset Master.` } };
      }
      const serial = String(p.serial || p.serialNo || '').trim();
      const proposedStatus = String(p.status ?? 'Available').trim() || 'Available';
      if (
        serial &&
        !SERIAL_EXEMPT_STATUSES.has(proposedStatus) &&
        activeAssets.some((a) => a.serial && !SERIAL_EXEMPT_STATUSES.has(a.status) && a.serial.trim().toLowerCase() === serial.toLowerCase())
      ) {
        return { status: 409, revision: state.revision, body: { success: false, code: 'SERIAL_CONFLICT', message: `Cannot propose new asset: Serial number '${serial}' conflicts with an active asset.` } };
      }
      const devName = String(p.deviceName || p.model || (p.brand ? `${p.brand} ${p.category || ''}`.trim() : tag));
      const rawChanges = [
        { field: 'Asset Tag ID', oldValue: '(New)', newValue: tag },
        { field: 'Description / Model', oldValue: '-', newValue: devName },
        { field: 'Category', oldValue: '-', newValue: String(p.category || '') },
        { field: 'Brand', oldValue: '-', newValue: String(p.brand || '') },
        { field: 'Serial No', oldValue: '-', newValue: serial },
        { field: 'Site', oldValue: '-', newValue: String(p.site || '') },
        { field: 'Location', oldValue: '-', newValue: String(p.location || '') },
        { field: 'Status', oldValue: 'Unregistered', newValue: String(p.status || '') },
        { field: 'Assigned to', oldValue: '-', newValue: String(p.assignedUser || '') },
        { field: 'Department', oldValue: '-', newValue: String(p.userDepartment || p.department || '') },
        { field: 'Purchase Date', oldValue: '-', newValue: String(p.purchaseDate || '') },
        { field: 'Cost (NZD)', oldValue: '-', newValue: String(p.cost ?? '') },
      ];
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: {
          type: 'proposal.create',
          data: {
            assetTag: tag,
            deviceName: devName,
            site: String(p.site || 'Global'),
            reason: 'New Asset Proposal',
            diffSummary: `Proposal: Register new asset ${tag} (${devName})`,
            fieldsModified: 'All Fields',
            proposedAsset: p,
            rawChanges,
            requestedBy: 'IT Staff',
            requestedEmail: '',
          },
        },
      });
      return {
        status: 200,
        revision: out.state.revision,
        body: { success: true, logId: out.receipt.entityId, message: `Asset proposal submitted for administrator review (Log #${out.receipt.entityId}).`, dbRevision: out.state.revision },
      };
    }

    case 'adminDeleteAssetMasterRecord':
    case 'deleteAssetMasterRow': {
      const ref = typeof arg0 === 'object' && arg0 !== null ? (arg0.id || arg0.assetId || arg0.tag) : arg0;
      const asset = findAsset(state.assets, ref);
      if (!asset) {
        return { status: 404, revision: state.revision, body: { success: false, code: 'ASSET_NOT_FOUND', message: 'Asset not found.' } };
      }
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'asset.delete', data: { id: asset.id } },
      });
      return { status: 200, revision: out.state.revision, body: { success: true, message: 'Asset moved to recycle bin.', dbRevision: out.state.revision } };
    }

    case 'addCustomSite': {
      const siteVal = String(arg0 ?? '').trim();
      if (!siteVal) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'Site name cannot be empty.' } };
      }
      const nextSites = state.settings.sites.some((s) => s.toLowerCase() === siteVal.toLowerCase())
        ? state.settings.sites
        : [...state.settings.sites, siteVal];
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: {
          type: 'settings.update',
          data: { ...state.settings, sites: nextSites },
        },
      });
      return {
        status: 200,
        revision: out.state.revision,
        body: { success: true, site: siteVal, message: `Site '${siteVal}' registered successfully.`, dbRevision: out.state.revision },
      };
    }

    case 'adminPreviewAssetAssignmentRepair':
    case 'getAssetAssignmentConflictReport': {
      const tag = typeof arg0 === 'object' && arg0 !== null ? String(arg0.assetTag || arg0.tag || '').trim() : String(arg0 || '').trim();
      if (!tag) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'Asset tag is required for assignment repair preview.' } };
      }
      const asset = findAsset(state.assets, tag);
      if (!asset) {
        return { status: 404, revision: state.revision, body: { success: false, message: `Asset '${tag}' not found in Asset Master.` } };
      }
      const evalRes = evaluateAssignmentConsistency(asset, staffMap);
      const currAssigned = evalRes.owner ? evalRes.owner.name : '';
      const currEmail = evalRes.owner ? evalRes.owner.email : '';
      return {
        status: 200,
        revision: state.revision,
        body: {
          success: true,
          dbRevision: state.revision,
          preview: {
            assetTag: asset.tag,
            deviceName: asset.model || 'Hardware Asset',
            status: asset.status,
            department: asset.department || '',
            site: asset.site || '',
            hasConflict: evalRes.hasConflict,
            validationState: evalRes.validationState,
            conflictErrors: evalRes.conflictErrors,
            current: {
              assignedUser: currAssigned,
              userEmail: currEmail,
              staffId: asset.staffId || '',
              holdingStaff: evalRes.holdingStaff,
            },
            proposed: {
              assignedUser: evalRes.hasConflict ? '' : currAssigned,
              userEmail: evalRes.hasConflict ? '' : currEmail,
              staffId: evalRes.hasConflict ? '' : asset.staffId || '',
              holdingStaff: [],
            },
            explanation: evalRes.hasConflict
              ? 'Clear conflicting staff link and reset asset status to Available.'
              : 'Assignment identity is consistent.',
            isDryRun: true,
          },
        },
      };
    }

    case 'adminRepairAssetAssignment': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : {};
      const tag = String(p.assetTag || p.tag || '').trim();
      if (!tag) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'Asset tag is required.' } };
      }
      if (!p.confirm) {
        return { status: 400, revision: state.revision, body: { success: false, message: 'Explicit confirmation (confirm: true) is required to apply assignment repair.' } };
      }
      const asset = findAsset(state.assets, tag);
      if (!asset) {
        return { status: 404, revision: state.revision, body: { success: false, message: `Asset '${tag}' not found in Asset Master.` } };
      }
      const evalRes = evaluateAssignmentConsistency(asset, staffMap);
      if (!evalRes.hasConflict) {
        return { status: 409, revision: state.revision, body: { success: false, message: `No assignment consistency conflict was detected for '${tag}'; repair was not applied.`, validationState: evalRes.validationState } };
      }
      const cmd = asset.staffId
        ? { type: 'asset.unassign', data: { id: asset.id } }
        : { type: 'asset.edit', data: { id: asset.id, fields: toAssetFields({ status: 'Available' }, asset) } };
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: cmd,
      });
      const repaired = out.state.assets.find((a) => a.id === asset.id);
      const nextMap = new Map(out.state.staff.map((s) => [s.id, s]));
      return {
        status: 200,
        revision: out.state.revision,
        body: { success: true, asset: mapAssetToLegacy(repaired, nextMap), message: `Repaired assignment consistency for '${tag}'.`, dbRevision: out.state.revision },
      };
    }

    default:
      return null;
  }
}
