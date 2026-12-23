import { DomainError } from './lib/domain.mjs';
import { Store } from './lib/store.mjs';
import { dispatchRpc } from './lib/rpc/dispatcher.mjs';

const DOMAIN_ERROR_MESSAGES = {
  REVISION_CONFLICT: 'Data changed in another tab or session. Reload or retry with the latest revision.',
  ASSIGNMENT_STATUS_CONFLICT: 'Asset status Checked out requires an active staff assignee.',
  DUPLICATE_TAG: 'An active asset with this Asset Tag already exists.',
  DUPLICATE_SERIAL: 'An active asset with this Serial No already exists.',
  INVALID_TAG: 'Asset Tag must contain alphanumeric characters.',
  INVALID_DATE: 'Use a valid calendar date in YYYY-MM-DD format.',
  INVALID_NUMBER: 'Enter a valid numeric value within the allowed range.',
  INVALID_EMAIL: 'Enter a valid email address.',
  INVALID_STATUS: 'The selected status value is not valid.',
  INVALID_ID: 'The target record identifier is not valid.',
  INVALID_INPUT: 'Invalid input. Check the submitted fields and try again.',
  REQUIRED_FIELD: 'A required field is missing or empty.',
  STAFF_INACTIVE: 'Cannot assign an asset to an offboarded or inactive staff member.',
  STAFF_OFFBOARDED: 'Cannot assign or swap an asset for an offboarded staff member.',
  STAFF_HAS_ASSETS: 'Unassign all active assets from this staff member before offboarding or deleting.',
  ASSET_NOT_ASSIGNABLE: 'Replacement asset must be unassigned and have Available status.',
  UNASSIGN_FIRST: 'Unassign the asset before deleting or retiring it.',
  NOT_ASSIGNED: 'Asset is not currently assigned to the specified staff member.',
  NO_CHANGE: 'No changes were needed for this record.',
  ASSET_NOT_FOUND: 'Target asset was not found.',
  STAFF_NOT_FOUND: 'Target staff member was not found.',
  PROPOSAL_NOT_FOUND: 'Target audit history record was not found.',
  NOTE_NOT_FOUND: 'Target asset note was not found.',
  LOG_NOT_FOUND: 'Target log entry was not found.',
  LOG_VERSION_NOT_FOUND: 'Target log version was not found.',
  SESSION_NOT_FOUND: 'Session was not found or has expired.',
  STALE_SESSION: 'Session is outdated because the database changed. Re-run preview and try again.',
  OFFICIAL_IMPORT_RECEIPT_IMMUTABLE: 'Official import receipts (CHG-ARIANE-*) are read-only and cannot be deleted.',
  BATCH_TOO_LARGE: 'Selection exceeds the maximum allowed batch size.',
  JOURNAL_LIMIT_REACHED: 'This asset has reached the maximum device journal entry limit.',
  DUPLICATE_EMAIL: 'A staff member with this email already exists.',
  DUPLICATE_STAFF_CODE: 'A staff member with this staff code already exists.',
};

const store = new Store();

window.__ITAM_DEMO_RPC__ = async function demoRpc(method, args = [], expectedRevision = null) {
  const cleanMethod = String(method || '').trim();
  const cleanArgs = Array.isArray(args) ? args : [];
  try {
    const rev = Number.isSafeInteger(expectedRevision) && expectedRevision > 0 ? expectedRevision : null;
    return await dispatchRpc(store, cleanMethod, cleanArgs, rev);
  } catch (error) {
    let currentRevision = null;
    try {
      currentRevision = (await store.read()).revision;
    } catch (_) {
      currentRevision = null;
    }
    if (error instanceof DomainError) {
      const message = DOMAIN_ERROR_MESSAGES[error.code] || `Request failed: ${error.code}`;
      return {
        status: error.status || 400,
        revision: currentRevision ?? 1,
        body: {
          success: false,
          code: error.code,
          message,
          ...(currentRevision !== null ? { currentRevision, dbRevision: currentRevision } : {}),
        },
      };
    }
    console.error(`[Demo RPC Error] ${cleanMethod}:`, error);
    return {
      status: 500,
      revision: currentRevision ?? 1,
      body: {
        success: false,
        code: 'ERR_INTERNAL',
        message: error?.message || 'Internal demo RPC error',
      },
    };
  }
};

window.__ITAM_DEMO_RESET__ = async function demoReset() {
  const state = await store.reset();
  return { success: true, revision: state.revision };
};
