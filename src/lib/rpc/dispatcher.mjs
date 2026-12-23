import { handleAssetsRpc } from './assets.mjs';
import { handleStaffRpc } from './staff.mjs';
import { handleChangeMgmtRpc } from './changeMgmt.mjs';
import { handleLogsSettingsRpc } from './logsSettings.mjs';
import { handleAuditCapexRpc } from './auditCapex.mjs';
import { handleOfficialImportRpc } from './officialImport.mjs';
import { handleReconciliationRpc } from './reconciliation.mjs';
import { handleHardwareRpc } from './hardware.mjs';

export const RETIRED_TIGER_RPCS = new Set([
  'tigerListQueue',
  'tigerAddItem',
  'tigerImportPreview',
  'tigerImportCommit',
  'tigerGetImportDraft',
  'tigerSaveImportDraft',
  'tigerImportCommitDraft',
  'tigerListImportBatches',
  'tigerTickField',
  'tigerClaimItem',
  'tigerDiscardItem',
  'tigerUpdateItem',
  'tigerCompleteItem',
  'tigerCompleteSelectedFields',
  'tigerGetItemDraft',
  'tigerSaveItemDraft',
  'tigerClearQueue',
]);

const HANDLERS = [
  handleAssetsRpc,
  handleStaffRpc,
  handleChangeMgmtRpc,
  handleLogsSettingsRpc,
  handleAuditCapexRpc,
  handleOfficialImportRpc,
  handleReconciliationRpc,
  handleHardwareRpc,
];

export async function dispatchRpc(store, method, args = [], headerRevision = null) {
  const state = await store.read();
  if (RETIRED_TIGER_RPCS.has(method)) {
    return {
      status: 410,
      revision: state.revision,
      body: {
        success: false,
        code: 'TIGER_UPDATE_RETIRED',
        message: `Tiger Update RPC '${method}' is retired.`,
      },
    };
  }

  const ctx = {
    store,
    state,
    staffMap: new Map(state.staff.map((s) => [s.id, s])),
    activeAssets: state.assets.filter((a) => !a.deletedAt),
    recycleAssets: state.assets.filter((a) => a.deletedAt),
    method,
    args,
    arg0: Array.isArray(args) ? args[0] : undefined,
    expectedRevision: headerRevision ?? state.revision,
  };

  for (const handle of HANDLERS) {
    const res = await handle(ctx);
    if (res !== null) return res;
  }

  return {
    status: 501,
    revision: state.revision,
    body: {
      success: false,
      code: 'NOT_IMPLEMENTED',
      message: `Legacy RPC '${method}' is not yet enabled in Web Beta.`,
    },
  };
}
