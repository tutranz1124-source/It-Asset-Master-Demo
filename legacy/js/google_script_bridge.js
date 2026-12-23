/**
 * ==============================================================================
 * GOOGLE APPS SCRIPT UNIVERSAL CLIENT RPC BRIDGE (Localhost Compatibility Proxy)
 * ==============================================================================
 * Intercepts all google.script.run.<methodName>(...args) calls and dispatches them
 * seamlessly to the localhost HTTP backend at /api/rpc/:methodName
 * ==============================================================================
 */

(function () {
  console.log('⚡ Initializing Google Apps Script Localhost RPC Bridge...');


  // Beta support: bounded, metadata-only diagnostics. Never store messages,
  // request/response bodies, URL queries, credentials or business identifiers.
  const betaDiagnostic = (() => {
    const events = [];
    const methods = new Set('saveAssetDirect getDirectAssetEditContext fetchAssetMasterFullData getAssetMasterInitialData getAssetMasterDetails getAssetDetails fetchAssetDetails fetchStaffDirectory getStaffDirectoryData fetchStaffDirectoryFullData getStaffDetails registerAsset createAsset deleteAsset restoreAsset updateStaff createStaff saveStaffMember offboardStaff assignAsset unassignAsset hardwareRead hardwareWrite getNotificationCenter checkSystemSyncState getWebSettings cloudGetHardwareEvidence cloudGetHardwareRoles'.split(' '));
    const codes = new Set('ERR_INTERNAL REVISION_CONFLICT VAULT_LOCKED VAULT_NOT_INITIALIZED EXTERNAL_IMPORT_RETIRED CLOUD_READ_ONLY CLOUD_INVALID_REQUEST CLOUD_ROUTE_NOT_APPROVED CLOUD_INVALID_RESPONSE CLOUD_CONFLICT CLOUD_PENDING_RECOVERY_REQUIRED SYNC_CONFLICT SYNC_HEAD_CONFLICT SYNC_PENDING_REQUIRED SYNC_RECEIPT_MISMATCH DUPLICATE_SERIAL DUPLICATE_ASSET_TAG VALIDATION_ERROR UNAUTHORIZED FORBIDDEN PUBLIC_FILE_NOT_FOUND'.split(' '));
    const kinds = new Set(['rpc-error','rpc-rejected','rpc-success-callback-error','rpc-failure-callback-error','cloud-refresh-error','js-error','unhandled-rejection']);
    function record(kind, method, status, code, line, column) {
      try {
        if (!kinds.has(kind)) return;
        const event = { at: new Date().toISOString(), kind };
        if (typeof method === 'string') event.method = methods.has(method) ? method : 'other';
        if (Number.isInteger(status) && status >= 100 && status <= 599) event.status = status;
        if (typeof code === 'string') event.code = codes.has(code) ? code : 'other';
        if (Number.isSafeInteger(line) && line > 0) event.line = line;
        if (Number.isSafeInteger(column) && column > 0) event.column = column;
        if (events.length >= 200) events.shift();
        events.push(event);
      } catch (_) { /* Diagnostics must never alter an RPC outcome. */ }
    }
    function report() { return { schema: 1, edition: 'Beta', events: events.map(event => ({ ...event })) }; }
    function exportJson() {
      const blob = new Blob([JSON.stringify(report(), null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'itam-beta-diagnostics.json';
      document.body.appendChild(a);
      try { a.click(); } finally { a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
    }
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('error', event => record('js-error', null, null, null, event.lineno, event.colno));
      window.addEventListener('unhandledrejection', () => record('unhandled-rejection'));
    }
    return Object.freeze({ record, report, exportJson });
  })();

  const ARRAY_KEYS = new Set([
    'logs', 'notes', 'assets', 'staff', 'rawRows', 'sites', 'locations',
    'categories', 'statuses', 'lifecycleStatuses', 'users', 'history',
    'thread', 'versions', 'activities', 'findings', 'assignments',
    'rawChanges', 'subLogs', 'logTags', 'rows', 'rowNumbers', 'titles', 'departments',
    'names', 'emails', 'aliases', 'fields', 'fieldsList', 'assetTigerFields',
    'assetTigerUpdates', 'deletedIds', 'devices', 'customFields',
    'assignedSites', 'headers', 'duplicateSerialGroups', 'duplicateTagGroups',
    'alerts', 'items', 'results', 'collisionGroups', 'batches', 'changes',
    'diffs', 'sessions', 'unlinkedStaff', 'unlinkedAssets'
  ]);

  function normalizeArianePreview(result) {
    for (const [field, discriminator, buckets] of [
      ['identityResults','category',['confident_unique','potential_review','conflicting','unmatched','invalid_missing']],
      ['assignmentResults','classification',['new_proposed','confirmed_unchanged','proposed_reassignment','proposed_unassignment','ambiguous_identity','conflicting_asset','unmatched_record']]
    ]) {
      const group = result[field];
      if (!group || typeof group !== 'object' || Array.isArray(group)) throw new Error('Invalid Ariane preview results.');
      for (const bucket of buckets) {
        const value = group[bucket];
        const valid = row => row && Number.isSafeInteger(row.rowNum) && row.rowNum > 0 && row[discriminator] === bucket;
        const count = result.summary?.[field === 'identityResults' ? 'identitySummary' : 'assignmentSummary']?.[bucket];
        const rows = Array.isArray(value) ? value : valid(value) ? [value] : value == null && count === 0 ? [] : null;
        if (!rows || rows.length !== count || !rows.every(valid)) throw new Error('Invalid Ariane preview bucket.');
        group[bucket] = rows;
      }
    }
    return result;
  }

  function normalizeArraysRecursively(obj, depth = 0) {
    if (!obj || typeof obj !== 'object' || depth > 6) return obj;

    if (Array.isArray(obj)) {
      for (let i = 0; i < obj.length; i++) {
        obj[i] = normalizeArraysRecursively(obj[i], depth + 1);
      }
      return obj;
    }

    for (const key of Object.keys(obj)) {
      // Tiger preview policy is a typed dictionary, not a legacy collection.
      if (depth === 0 && obj.tigerPreview === true && key === 'importPolicy') continue;
      // Device/log/workload notes are text, while response.notes can be a record list.
      // Never wrap scalar notes text in an array or turn nested empty notes into [].
      if (key === 'notes' && (typeof obj[key] === 'string' || (depth > 0 && obj[key] == null))) continue;
      if (ARRAY_KEYS.has(key)) {
        if (obj[key] === null || obj[key] === undefined) {
          obj[key] = [];
        } else if (Array.isArray(obj[key])) {
          obj[key] = normalizeArraysRecursively(obj[key], depth + 1);
        } else if (typeof obj[key] === 'object') {
          const dictKeys = Object.keys(obj[key]);
          const isNumericIndexed = dictKeys.length === 0 || dictKeys.every(k => /^\d+$/.test(k));
          if (isNumericIndexed) {
            obj[key] = Object.values(obj[key]);
            obj[key] = normalizeArraysRecursively(obj[key], depth + 1);
          } else {
            obj[key] = normalizeArraysRecursively(obj[key], depth + 1);
          }
        } else {
          obj[key] = [obj[key]];
        }
      } else if (obj[key] && typeof obj[key] === 'object') {
        obj[key] = normalizeArraysRecursively(obj[key], depth + 1);
      }
    }
    return obj;
  }

  // ITAM_COOKIE_AUTH_V1: browser authentication uses the HttpOnly ITAM_Session cookie.
  // This non-secret sentinel keeps legacy UI call signatures/gates stable; it is never sent.
  const COOKIE_SESSION_SENTINEL = '__ITAM_COOKIE_SESSION__';
  window.ITAM_COOKIE_SESSION_SENTINEL = COOKIE_SESSION_SENTINEL;

  function sanitizeAuthValue(value, depth = 0) {
    if (value === COOKIE_SESSION_SENTINEL) return null;
    if (typeof value === 'string' && /^tkn_[A-Za-z0-9_-]{20,}$/.test(value)) return null;
    if (!value || typeof value !== 'object' || depth >= 10) return value;
    if (Array.isArray(value)) return value.map(item => sanitizeAuthValue(item, depth + 1));

    // Remove credential-shaped values but preserve unrelated business fields named "token".
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return value;
    const safe = {};
    for (const [key, item] of Object.entries(value)) {
      const isCredentialField = /^(token|sessionToken|authToken)$/i.test(key);
      const isSessionSecret = item === COOKIE_SESSION_SENTINEL ||
        (typeof item === 'string' && /^tkn_[A-Za-z0-9_-]{20,}$/.test(item));
      if (isCredentialField && isSessionSecret) continue;
      safe[key] = sanitizeAuthValue(item, depth + 1);
    }
    return safe;
  }

  function sanitizeRpcArgs(args) {
    if (!Array.isArray(args)) return [];
    // Keep argument positions intact: credential slots become null instead of shifting args.
    return args.map(value => sanitizeAuthValue(value));
  }

  const UUID_GLOBAL_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
  const UUID_EXACT_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  const recycleTypeMap = new Map();
  const staffUuidToDisplayCode = new Map();
  const auditKnownSites = new Set();
  const selectedAuditLogIds = new Set();
  let auditSiteFilterValue = '';
  let syncAuditSiteDropdownFn = null;
  let formatAllStaffIdsFn = null;
  let recycleBinItemsCache = [];
  let recycleBinFilter = 'all';
  let recycleBinSearch = '';
  let recycleBinSort = 'newest';
  let recycleBinSectionActive = false;
  const recycleBinSelectedRows = new Set();
  const recycleBinExpandedRows = new Set();
  let recycleBinBulkBusy = false;
  const RECYCLE_BIN_CAPACITY = 200;
  let refreshRecycleBinSectionFn = null;
  let vaultLocked = false;
  function handleVaultLocked() {
    // Demo mode: auth/unlock gates are bypassed; never hide or redirect.
    return;
  }

  function registerStaffDisplayCodes(list) {
    if (!Array.isArray(list)) return;
    for (const s of list) {
      if (!s || typeof s !== 'object') continue;
      const uid = String(s.id || s.staffId || '').trim().toLowerCase();
      if (!UUID_EXACT_RE.test(uid)) continue;
      const code = String(s.staffCode || s.employeeIdCode || '').trim();
      const display = code && !UUID_EXACT_RE.test(code) ? code : `STF-${uid.slice(0, 8).toUpperCase()}`;
      staffUuidToDisplayCode.set(uid, display);
    }
  }

  function collectAuditSites(sites) {
    if (!Array.isArray(sites)) return;
    let added = false;
    for (const raw of sites) {
      const clean = String(raw || '').trim();
      if (clean && !auditKnownSites.has(clean)) {
        auditKnownSites.add(clean);
        added = true;
      }
    }
    if (added && typeof syncAuditSiteDropdownFn === 'function') {
      syncAuditSiteDropdownFn();
    }
  }

  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const escHtml = (v) => String(v ?? '').replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]));

    // Non-blocking toast notification helper
    const showToast = (message, type = 'info') => {
      if (!document.body) return;
      let container = document.getElementById('itam-toast-container');
      if (!container) {
        container = document.createElement('div');
        container.id = 'itam-toast-container';
        container.setAttribute('aria-live', 'polite');
        document.body.appendChild(container);
      }
      const toast = document.createElement('div');
      const cls = type === 'success' ? 'itam-toast-success' : type === 'error' ? 'itam-toast-error' : 'itam-toast-info';
      toast.className = `itam-toast ${cls}`;
      toast.innerHTML = `<span>${escHtml(message)}</span><span style="opacity:.6;font-size:14px;line-height:1;">&times;</span>`;
      const dismiss = () => {
        if (!toast.parentElement) return;
        toast.style.opacity = '0';
        toast.style.transition = 'opacity 140ms ease';
        setTimeout(() => toast.remove(), 150);
      };
      toast.addEventListener('click', dismiss);
      container.appendChild(toast);
      setTimeout(dismiss, type === 'error' ? 5000 : 3400);
    };
    window.itamToast = showToast;
    window.showItamToast = showToast;

    const mountUniformNavStyles = () => {
      if (!document.head || document.getElementById('itam-nav-uniform-style')) return;
      const style = document.createElement('style');
      style.id = 'itam-nav-uniform-style';
      style.textContent = `
        #unifiedTopNavigation .unified-nav-track {
          display: flex !important;
          flex-wrap: wrap !important;
          align-items: center !important;
          gap: 4px !important;
          padding: 5px !important;
        }
        #unifiedTopNavigation .unified-nav-track > button {
          font-family: var(--font-sans, 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif) !important;
          font-size: 13px !important;
          line-height: 18px !important;
          font-weight: 600 !important;
          letter-spacing: -0.01em !important;
          height: 34px !important;
          min-height: 34px !important;
          padding: 6px 11px !important;
          gap: 6px !important;
          border-radius: 8px !important;
          align-items: center !important;
          white-space: nowrap !important;
          box-sizing: border-box !important;
        }
        #unifiedTopNavigation .unified-nav-track > button[aria-selected="true"],
        #unifiedTopNavigation .unified-nav-track > button[aria-current="page"] {
          font-weight: 700 !important;
          box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08) !important;
        }
        #unifiedTopNavigation .unified-nav-track > button svg,
        #unifiedTopNavigation .unified-nav-track > button i {
          width: 15px !important;
          height: 15px !important;
          flex-shrink: 0 !important;
        }
        #unifiedTopNavigation .unified-nav-track > button span[id^="badge"] {
          font-size: 11px !important;
          line-height: 1 !important;
          font-weight: 700 !important;
          padding: 2px 6px !important;
          min-height: 18px !important;
        }
        #unifiedTopNavigation #assetWorkspaceActions > button {
          font-family: var(--font-sans, 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif) !important;
          font-size: 13px !important;
          line-height: 18px !important;
          height: 34px !important;
          min-height: 34px !important;
          padding: 6px 12px !important;
          border-radius: 8px !important;
        }
        .itam-audit-select-wrap {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          margin-right: 4px;
          cursor: pointer;
          flex-shrink: 0;
          padding: 2px;
          border-radius: 6px;
        }
        .itam-audit-select-wrap:hover {
          background: rgba(79, 70, 229, 0.08);
        }
        .itam-audit-checkbox {
          width: 16px;
          height: 16px;
          accent-color: #4f46e5;
          cursor: pointer;
          margin: 0;
        }
        .itam-audit-card-selected {
          border-color: #818cf8 !important;
          box-shadow: 0 0 0 2px rgba(79, 70, 229, 0.22) !important;
          background-color: #f5f3ff !important;
        }
        #itamAuditHistoryActionsBar {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          margin-bottom: 10px;
          padding: 8px 12px;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
        }
        #itamAuditHistoryActionsBar.itam-bar-active {
          border-color: #a5b4fc;
          background: #eef2ff;
        }
        @media (max-width: 768px) {
          #unifiedTopNavigation .unified-nav-track {
            flex-wrap: wrap !important;
            overflow-x: visible !important;
            gap: 5px !important;
          }
          #unifiedTopNavigation .unified-nav-track > button {
            font-size: 12px !important;
            padding: 6px 9px !important;
          }
          #unifiedTopNavigation #assetWorkspaceActions {
            flex: 1 0 100% !important;
            margin-left: 0 !important;
            padding-top: 6px !important;
            margin-top: 2px !important;
            border-top: 1px solid #e2e8f0 !important;
          }
          #unifiedTopNavigation #assetWorkspaceActions > button {
            flex: 1 1 auto !important;
            justify-content: center !important;
            min-height: 38px !important;
            height: 38px !important;
          }
        }
      `;
      document.head.appendChild(style);
    };

    const extractAuditLogIdFromCard = (card) => {
      const clickable = card.querySelectorAll('[onclick]');
      for (const el of clickable) {
        const oc = el.getAttribute('onclick') || '';
        const m = oc.match(/(?:openThreadModal|openRollbackModal|openRejectModal|openConfirmModal)\s*\(\s*['"]([^'"]+)['"]\s*\)/);
        if (m && m[1]) return m[1];
      }
      const textMatch = (card.textContent || '').match(/\b(?:CL|AML)-[A-Z0-9-]+\b/);
      return textMatch ? textMatch[0] : '';
    };

    const refreshAuditHistoryUi = () => {
      if (typeof window.renderHistoryLogs === 'function') {
        try { window.renderHistoryLogs(true); } catch (_) {}
      }
    };

    // Custom confirmation modal for single, bulk, and clear-all Audit History deletions
    let auditConfirmState = { inFlight: false, onConfirm: null };
    const openAuditDeleteConfirmModal = ({ title, description, ids, confirmLabel, note, onConfirm }) => {
      let modal = document.getElementById('itam-audit-confirm-modal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'itam-audit-confirm-modal';
        modal.style.cssText = 'position:fixed;inset:0;z-index:90;background:rgba(15,23,42,0.52);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);display:none;align-items:center;justify-content:center;padding:16px;font-family:var(--font-sans, sans-serif);';
        modal.innerHTML = `
          <div style="width:min(460px,100%);background:#fff;border-radius:14px;border:1px solid #fecdd3;box-shadow:0 20px 50px rgba(15,23,42,0.28);padding:20px;color:#0f172a;">
            <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:10px;">
              <div style="display:flex;align-items:center;gap:10px;">
                <div style="width:36px;height:36px;border-radius:10px;background:#fff1f2;border:1px solid #fecdd3;display:flex;align-items:center;justify-content:center;color:#e11d48;flex-shrink:0;">
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
                </div>
                <strong id="itam-ac-title" style="font-size:15px;line-height:1.3;color:#0f172a;"></strong>
              </div>
              <button type="button" id="itam-ac-close-x" aria-label="Close" style="border:0;background:transparent;font-size:20px;line-height:1;cursor:pointer;color:#64748b;padding:2px 6px;">&times;</button>
            </div>
            <p id="itam-ac-desc" style="margin:0 0 12px;font-size:12.5px;line-height:1.5;color:#475569;"></p>
            <div id="itam-ac-ids" style="display:none;flex-wrap:wrap;gap:6px;max-height:110px;overflow-y:auto;padding:8px 10px;margin-bottom:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;"></div>
            <div id="itam-ac-note" style="display:none;font-size:11.5px;color:#9a3412;background:#fff7ed;border:1px solid #fed7aa;border-radius:8px;padding:7px 10px;margin-bottom:12px;"></div>
            <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:6px;">
              <button type="button" id="itam-ac-cancel" style="padding:8px 14px;font-size:12.5px;font-weight:600;background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;border-radius:8px;cursor:pointer;">Cancel</button>
              <button type="button" id="itam-ac-confirm" style="padding:8px 15px;font-size:12.5px;font-weight:700;background:#e11d48;color:#fff;border:0;border-radius:8px;cursor:pointer;">Delete</button>
            </div>
          </div>`;
        document.body.appendChild(modal);

        const close = () => {
          if (auditConfirmState.inFlight) return;
          modal.style.display = 'none';
          auditConfirmState.onConfirm = null;
          window.ITAMOps?.syncBulkBarVisibility?.();
        };
        modal.addEventListener('click', (ev) => { if (ev.target === modal) close(); });
        window.addEventListener('keydown', (ev) => {
          if (window.__itamOpsShortcutsBound) return;
          if (ev.key === 'Escape' && modal.style.display === 'flex') close();
        });
        modal.querySelector('#itam-ac-close-x').addEventListener('click', close);
        modal.querySelector('#itam-ac-cancel').addEventListener('click', close);
        modal.querySelector('#itam-ac-confirm').addEventListener('click', () => {
          if (auditConfirmState.inFlight || typeof auditConfirmState.onConfirm !== 'function') return;
          const confirmBtn = modal.querySelector('#itam-ac-confirm');
          const cancelBtn = modal.querySelector('#itam-ac-cancel');
          const closeX = modal.querySelector('#itam-ac-close-x');
          auditConfirmState.inFlight = true;
          const prevLabel = confirmBtn.textContent;
          confirmBtn.disabled = true;
          cancelBtn.disabled = true;
          closeX.disabled = true;
          confirmBtn.textContent = 'Deleting...';
          confirmBtn.style.opacity = '0.75';

          const done = (shouldClose = true) => {
            auditConfirmState.inFlight = false;
            confirmBtn.disabled = false;
            cancelBtn.disabled = false;
            closeX.disabled = false;
            confirmBtn.textContent = prevLabel;
            confirmBtn.style.opacity = '1';
            if (shouldClose) {
              modal.style.display = 'none';
              auditConfirmState.onConfirm = null;
              window.ITAMOps?.syncBulkBarVisibility?.();
            }
          };
          auditConfirmState.onConfirm(done);
        });
      }

      modal.querySelector('#itam-ac-title').textContent = title || 'Confirm Delete';
      modal.querySelector('#itam-ac-desc').textContent = description || '';
      const idsEl = modal.querySelector('#itam-ac-ids');
      if (Array.isArray(ids) && ids.length > 0) {
        const preview = ids.slice(0, 12);
        const extra = ids.length - preview.length;
        idsEl.innerHTML =
          preview.map((id) => `<span style="font-family:var(--font-mono, monospace);font-size:11px;font-weight:600;padding:2px 7px;border-radius:6px;background:#fff;border:1px solid #cbd5e1;color:#334155;">${escHtml(id)}</span>`).join('') +
          (extra > 0 ? `<span style="font-size:11px;font-weight:600;color:#64748b;padding:2px 4px;">+${extra} more</span>` : '');
        idsEl.style.display = 'flex';
      } else {
        idsEl.style.display = 'none';
        idsEl.innerHTML = '';
      }
      const noteEl = modal.querySelector('#itam-ac-note');
      if (note) {
        noteEl.textContent = note;
        noteEl.style.display = 'block';
      } else {
        noteEl.style.display = 'none';
        noteEl.textContent = '';
      }
      modal.querySelector('#itam-ac-confirm').textContent = confirmLabel || 'Move to Recycle Bin';
      auditConfirmState.onConfirm = onConfirm;
      modal.style.display = 'flex';
      window.ITAMOps?.syncBulkBarVisibility?.();
    };

    const getVisibleSelectableAuditIds = () => {
      const list = document.getElementById('containerHistoryList');
      if (!list) return [];
      return Array.from(list.querySelectorAll('input[data-itam-audit-select]'))
        .map((chk) => chk.dataset.itamAuditSelect)
        .filter(Boolean);
    };

    const syncAuditToolbarState = () => {
      const list = document.getElementById('containerHistoryList');
      const visibleIds = getVisibleSelectableAuditIds();
      const visibleSet = new Set(visibleIds);
      const selectedVisibleCount = visibleIds.filter((id) => selectedAuditLogIds.has(id)).length;
      const totalSelected = selectedAuditLogIds.size;

      if (list) {
        list.querySelectorAll('input[data-itam-audit-select]').forEach((chk) => {
          const id = chk.dataset.itamAuditSelect;
          const isChecked = selectedAuditLogIds.has(id);
          if (chk.checked !== isChecked) chk.checked = isChecked;
          const card = chk.closest('[data-itam-audit-card]');
          if (card) card.classList.toggle('itam-audit-card-selected', isChecked);
        });
      }

      const bar = document.getElementById('itamAuditHistoryActionsBar');
      if (bar) bar.classList.toggle('itam-bar-active', totalSelected > 0);

      const selAll = document.getElementById('chkItamAuditSelectAll');
      if (selAll) {
        selAll.disabled = visibleIds.length === 0;
        if (visibleIds.length === 0 || selectedVisibleCount === 0) {
          selAll.checked = false;
          selAll.indeterminate = false;
        } else if (selectedVisibleCount === visibleIds.length) {
          selAll.checked = true;
          selAll.indeterminate = false;
        } else {
          selAll.checked = false;
          selAll.indeterminate = true;
        }
      }

      const countLbl = document.getElementById('lblItamAuditSelectedCount');
      if (countLbl) {
        if (totalSelected > 0) {
          const hiddenCount = [...selectedAuditLogIds].filter((id) => !visibleSet.has(id)).length;
          countLbl.textContent = hiddenCount > 0 ? `${totalSelected} selected (${hiddenCount} off-page)` : `${totalSelected} selected`;
          countLbl.style.display = 'inline-flex';
        } else {
          countLbl.style.display = 'none';
        }
      }

      const clearSelBtn = document.getElementById('btnItamAuditClearSel');
      if (clearSelBtn) clearSelBtn.style.display = totalSelected > 0 ? 'inline-flex' : 'none';

      const delSelBtn = document.getElementById('btnItamAuditDeleteSelected');
      if (delSelBtn) {
        delSelBtn.disabled = totalSelected === 0;
        delSelBtn.textContent = totalSelected > 0 ? `Delete Selected (${totalSelected})` : 'Delete Selected';
        delSelBtn.style.display = totalSelected > 0 ? 'inline-flex' : 'none';
      }
    };

    const wireAuditFilterSelectionReset = () => {
      ['selAuditStatusFilter', 'selAuditSiteFilter'].forEach((id) => {
        const el = document.getElementById(id);
        if (el && !el.dataset.itamAuditSelReset) {
          el.dataset.itamAuditSelReset = '1';
          el.addEventListener('change', () => {
            selectedAuditLogIds.clear();
            syncAuditToolbarState();
          });
        }
      });
      const searchEl = document.getElementById('txtSearchHistory');
      if (searchEl && !searchEl.dataset.itamAuditSelReset) {
        searchEl.dataset.itamAuditSelReset = '1';
        searchEl.addEventListener('input', () => {
          if (selectedAuditLogIds.size > 0) {
            selectedAuditLogIds.clear();
            syncAuditToolbarState();
          }
        });
      }
    };

    const syncAuditSiteDropdown = () => {
      let sel = document.getElementById('selAuditSiteFilter');
      if (!sel) {
        const selStatus = document.getElementById('selAuditStatusFilter');
        const host = selStatus?.parentElement || document.getElementById('itamAuditHistoryActionsBar');
        if (!host) return;
        sel = document.createElement('select');
        sel.id = 'selAuditSiteFilter';
        sel.setAttribute('aria-label', 'Filter Audit History by Site');
        sel.className = selStatus?.className || 'px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500';
        sel.addEventListener('change', () => {
          auditSiteFilterValue = sel.value || '';
          selectedAuditLogIds.clear();
          syncAuditToolbarState();
          refreshAuditHistoryUi();
        });
        if (selStatus && selStatus.parentElement === host) {
          host.insertBefore(sel, selStatus.nextSibling);
        } else {
          host.prepend(sel);
        }
      }

      const sorted = [...auditKnownSites].sort((a, b) => a.localeCompare(b));
      const desired = ['', ...sorted];
      const currentValues = Array.from(sel.options).map((o) => o.value);
      const changed = desired.length !== currentValues.length || desired.some((v, i) => currentValues[i] !== v);
      if (changed) {
        const frag = document.createDocumentFragment();
        const allOpt = document.createElement('option');
        allOpt.value = '';
        allOpt.textContent = 'All Sites';
        frag.appendChild(allOpt);
        for (const siteName of sorted) {
          const opt = document.createElement('option');
          opt.value = siteName;
          opt.textContent = siteName;
          frag.appendChild(opt);
        }
        sel.replaceChildren(frag);
      }
      if (sel.value !== auditSiteFilterValue) {
        sel.value = auditKnownSites.has(auditSiteFilterValue) ? auditSiteFilterValue : '';
      }
    };
    syncAuditSiteDropdownFn = syncAuditSiteDropdown;

    const decorateAuditHistoryCards = () => {
      syncAuditSiteDropdown();
      wireAuditFilterSelectionReset();
      const list = document.getElementById('containerHistoryList');
      if (!list) return;

      // Mount bulk-selection toolbar + Clear Audit History button above containerHistoryList
      if (!document.getElementById('itamAuditHistoryActionsBar') && list.parentElement) {
        const bar = document.createElement('div');
        bar.id = 'itamAuditHistoryActionsBar';
        bar.innerHTML = `
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <label style="display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:#334155;cursor:pointer;user-select:none;">
              <input type="checkbox" id="chkItamAuditSelectAll" class="itam-audit-checkbox" aria-label="Select all visible audit logs" />
              <span>Select all visible</span>
            </label>
            <span id="lblItamAuditSelectedCount" style="display:none;align-items:center;padding:2px 8px;border-radius:999px;background:#4f46e5;color:#fff;font-size:11px;font-weight:700;font-variant-numeric:tabular-nums;">0 selected</span>
            <button type="button" id="btnItamAuditClearSel" style="display:none;align-items:center;border:0;background:transparent;color:#4f46e5;font-size:11.5px;font-weight:600;cursor:pointer;text-decoration:underline;padding:2px 4px;">Clear selection</button>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-left:auto;">
            <button type="button" id="btnItamAuditDeleteSelected" style="display:none;align-items:center;gap:5px;padding:6px 12px;border-radius:8px;border:0;background:#e11d48;color:#fff;font-size:12px;font-weight:700;cursor:pointer;box-shadow:0 1px 2px rgba(225,29,72,0.28);">Delete Selected</button>
            <button type="button" id="btnItamClearAuditHistory" class="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition active:scale-95 shadow-2xs cursor-pointer" title="Move all Audit History entries to Recycle Bin (restorable)">Clear Audit History</button>
          </div>`;

        list.parentElement.insertBefore(bar, list);
        syncAuditSiteDropdown();

        bar.querySelector('#chkItamAuditSelectAll')?.addEventListener('change', (ev) => {
          const checked = Boolean(ev.target.checked);
          const visibleIds = getVisibleSelectableAuditIds();
          for (const id of visibleIds) {
            if (checked) selectedAuditLogIds.add(id);
            else selectedAuditLogIds.delete(id);
          }
          syncAuditToolbarState();
        });

        bar.querySelector('#btnItamAuditClearSel')?.addEventListener('click', () => {
          selectedAuditLogIds.clear();
          syncAuditToolbarState();
        });

        bar.querySelector('#btnItamAuditDeleteSelected')?.addEventListener('click', () => {
          const ids = [...selectedAuditLogIds];
          if (ids.length === 0) return;
          if (ids.length > 200) {
            showToast('Select 200 or fewer audit logs per batch (Recycle Bin limit).', 'error');
            return;
          }
          openAuditDeleteConfirmModal({
            title: `Move ${ids.length} selected audit log${ids.length === 1 ? '' : 's'} to Recycle Bin?`,
            description: 'These entries will be removed from Audit History in one atomic operation and placed in Recycle Bin (up to 200 items retained), where you can restore or permanently delete them.',
            ids,
            confirmLabel: `Move ${ids.length} to Recycle Bin`,
            note: '',
            onConfirm: (done) => {
              window.google.script.run
                .withSuccessHandler((res) => {
                  const deleted = Array.isArray(res?.deletedIds) ? res.deletedIds : ids;
                  for (const id of deleted) selectedAuditLogIds.delete(id);
                  done(true);
                  syncAuditToolbarState();
                  refreshAuditHistoryUi();
                  if (typeof refreshRecycleBinSectionFn === 'function') {
                    try { refreshRecycleBinSectionFn(false); } catch (_) {}
                  }
                  showToast(res?.message || `Moved ${deleted.length} audit log(s) to Recycle Bin.`, 'success');
                })
                .withFailureHandler((err) => {
                  const partialDeleted = Array.isArray(err?.data?.deletedIds) ? err.data.deletedIds : [];
                  for (const id of partialDeleted) selectedAuditLogIds.delete(id);
                  done(true);
                  syncAuditToolbarState();
                  if (partialDeleted.length > 0) refreshAuditHistoryUi();
                  showToast('Bulk delete failed: ' + (err?.message || 'Unknown error'), 'error');
                })
                .deleteAssetChangeLogsBatch(ids);
            },
          });
        });

        bar.querySelector('#btnItamClearAuditHistory')?.addEventListener('click', () => {
          openAuditDeleteConfirmModal({
            title: 'Move ALL Audit History to Recycle Bin?',
            description: 'Every non-protected Audit History record will be moved to Recycle Bin in one operation. You can restore them later from the Recycle Bin tab.',
            ids: [],
            confirmLabel: 'Clear All to Recycle Bin',
            note: 'Official import receipts (CHG-ARIANE-*) are protected and will remain untouched. Recycle Bin stores up to the 200 most recent items.',
            onConfirm: (done) => {
              window.google.script.run
                .withSuccessHandler((res) => {
                  selectedAuditLogIds.clear();
                  done(true);
                  syncAuditToolbarState();
                  refreshAuditHistoryUi();
                  showToast(res?.message || 'Audit history moved to Recycle Bin.', 'success');
                })
                .withFailureHandler((err) => {
                  done(true);
                  showToast('Failed to clear audit history: ' + (err?.message || 'Unknown error'), 'error');
                })
                .clearAssetChangeLogs();
            },
          });
        });
      }

      const cards = Array.from(list.children);
      for (const card of cards) {
        const logId = extractAuditLogIdFromCard(card);
        if (!logId || /^CHG-ARIANE-/i.test(logId)) continue;
        card.dataset.itamAuditCard = logId;

        const threadBtn = card.querySelector('button[onclick*="openThreadModal"]');
        const actionHost = threadBtn?.parentElement || card.querySelector('.flex.items-center.gap-1\\.5, .flex.items-center.gap-2');

        // Bulk selection checkbox (top-left of header row when safe, else actionHost)
        if (!card.querySelector('[data-itam-audit-select]')) {
          const chkWrap = document.createElement('label');
          chkWrap.className = 'itam-audit-select-wrap';
          chkWrap.title = `Select ${logId} for bulk delete`;
          chkWrap.addEventListener('click', (ev) => ev.stopPropagation());
          const chk = document.createElement('input');
          chk.type = 'checkbox';
          chk.className = 'itam-audit-checkbox';
          chk.dataset.itamAuditSelect = logId;
          chk.setAttribute('aria-label', `Select audit log ${logId}`);
          chk.checked = selectedAuditLogIds.has(logId);
          chk.addEventListener('click', (ev) => ev.stopPropagation());
          chk.addEventListener('change', (ev) => {
            if (ev.target.checked) selectedAuditLogIds.add(logId);
            else selectedAuditLogIds.delete(logId);
            syncAuditToolbarState();
          });
          chkWrap.appendChild(chk);

          const firstChild = card.firstElementChild;
          if (firstChild && firstChild.classList.contains('flex') && firstChild.classList.contains('justify-between') && firstChild.firstElementChild?.classList?.contains('flex')) {
            firstChild.firstElementChild.prepend(chkWrap);
          } else if (actionHost) {
            actionHost.prepend(chkWrap);
          } else {
            card.prepend(chkWrap);
          }
        }

        // Single-item Delete button with custom confirmation modal
        if (!card.querySelector('[data-itam-audit-del]') && actionHost) {
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.dataset.itamAuditDel = logId;
          delBtn.className = 'px-2.5 py-1 text-rose-700 hover:bg-rose-50 border border-rose-200 hover:border-rose-300 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition active:scale-95 shadow-2xs cursor-pointer';
          delBtn.textContent = 'Delete';
          delBtn.title = 'Move this audit log to Recycle Bin';
          delBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            openAuditDeleteConfirmModal({
              title: 'Move audit log to Recycle Bin?',
              description: 'This record will be removed from Audit History and moved to Recycle Bin where you can restore or permanently delete it.',
              ids: [logId],
              confirmLabel: 'Move to Recycle Bin',
              onConfirm: (done) => {
                window.google.script.run
                  .withSuccessHandler(() => {
                    selectedAuditLogIds.delete(logId);
                    done(true);
                    syncAuditToolbarState();
                    refreshAuditHistoryUi();
                    showToast(`Moved ${logId} to Recycle Bin.`, 'success');
                  })
                  .withFailureHandler((err) => {
                    done(true);
                    showToast('Failed to delete audit log: ' + (err?.message || 'Unknown error'), 'error');
                  })
                  .deleteAssetChangeLog(logId);
              },
            });
          });
          actionHost.appendChild(delBtn);
        }
      }
      syncAuditToolbarState();
    };

    const mountAuditObserver = () => {
      decorateAuditHistoryCards();
      const list = document.getElementById('containerHistoryList');
      if (list && !list.dataset.itamAuditObserved) {
        list.dataset.itamAuditObserved = '1';
        const obs = new MutationObserver(() => decorateAuditHistoryCards());
        obs.observe(list, { childList: true });
      }
    };

    // Format raw Staff UUIDs in Staff Directory & Staff Change Log DOM to human-readable staffCode / STF-XXXXXXXX
    let isFormattingStaffDom = false;
    const formatStaffUuidsInElement = (root) => {
      if (!root || isFormattingStaffDom) return;
      isFormattingStaffDom = true;
      try {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const nodes = [];
        let node = walker.nextNode();
        while (node) {
          const parentTag = node.parentElement?.tagName;
          if (
            parentTag &&
            !['SCRIPT', 'STYLE', 'INPUT', 'TEXTAREA', 'SELECT', 'OPTION'].includes(parentTag) &&
            node.nodeValue &&
            UUID_GLOBAL_RE.test(node.nodeValue)
          ) {
            nodes.push(node);
          }
          UUID_GLOBAL_RE.lastIndex = 0;
          node = walker.nextNode();
        }
        for (const textNode of nodes) {
          const original = textNode.nodeValue || '';
          const matchedUuids = [];
          const replaced = original.replace(UUID_GLOBAL_RE, (u) => {
            matchedUuids.push(u);
            return staffUuidToDisplayCode.get(u.toLowerCase()) || `STF-${u.slice(0, 8).toUpperCase()}`;
          });
          if (replaced !== original) {
            textNode.nodeValue = replaced;
            const parent = textNode.parentElement;
            if (parent && !parent.title && matchedUuids.length) {
              parent.title = `Internal ID: ${matchedUuids[0]}`;
            }
          }
        }
      } finally {
        isFormattingStaffDom = false;
      }
    };

    const formatAllStaffIds = () => {
      ['viewStaffDirectory', 'modalStaffChangeLog', 'modalStaffAssignedAssets'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) formatStaffUuidsInElement(el);
      });
    };
    formatAllStaffIdsFn = formatAllStaffIds;

    const mountStaffIdObserver = () => {
      ['viewStaffDirectory', 'modalStaffChangeLog', 'modalStaffAssignedAssets'].forEach((id) => {
        const el = document.getElementById(id);
        if (!el || el.dataset.itamStaffIdObserved) return;
        el.dataset.itamStaffIdObserved = '1';
        formatStaffUuidsInElement(el);
        const obs = new MutationObserver(() => formatStaffUuidsInElement(el));
        obs.observe(el, { childList: true, subtree: true });
      });
    };

    const RECYCLE_TYPE_LABELS = {
      asset_record: 'Asset',
      change_log: 'Audit History',
      activity_log: 'Action Log',
      special_log: 'Special Log',
    };

    const RECYCLE_TYPE_STYLES = {
      asset_record: 'background:#eef2ff;color:#4338ca;border:1px solid #c7d2fe;',
      change_log: 'background:#fffbeb;color:#b45309;border:1px solid #fde68a;',
      activity_log: 'background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe;',
      special_log: 'background:#faf5ff;color:#7e22ce;border:1px solid #e9d5ff;',
    };

    const ensureRecycleBinStyles = () => {
      if (document.getElementById('itam-rb-style')) return;
      const style = document.createElement('style');
      style.id = 'itam-rb-style';
      style.textContent = `
        #viewRecycleBin .itam-rb-wrap { max-width: 1720px; margin: 0 auto; padding: 16px 24px; width: 100%; display: flex; flex-direction: column; gap: 12px; }
        #viewRecycleBin .itam-rb-header { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 16px 18px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; box-shadow: 0 1px 2px rgba(15,23,42,0.03); }
        #viewRecycleBin .itam-rb-cap { font-size: 11px; font-weight: 700; color: #be123c; background: #fff1f2; border: 1px solid #fecdd3; padding: 2px 9px; border-radius: 999px; font-variant-numeric: tabular-nums; white-space: nowrap; }
        #viewRecycleBin .itam-rb-cap.is-warn { color: #92400e; background: #fffbeb; border-color: #fcd34d; }
        #viewRecycleBin .itam-rb-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
        #viewRecycleBin .itam-rb-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
        #viewRecycleBin .itam-rb-input, #viewRecycleBin .itam-rb-select { padding: 6px 11px; border-radius: 9px; border: 1px solid #cbd5e1; background: #fff; font-size: 12px; color: #0f172a; outline: none; }
        #viewRecycleBin .itam-rb-input { width: min(260px, 100%); }
        #viewRecycleBin .itam-rb-input:focus, #viewRecycleBin .itam-rb-select:focus { border-color: #6366f1; box-shadow: 0 0 0 2px rgba(99,102,241,0.14); }
        #viewRecycleBin .itam-rb-selbar { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 8px 12px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; color: #334155; }
        #viewRecycleBin .itam-rb-card { background: #fff; border: 1px solid #e2e8f0; border-left: 4px solid #cbd5e1; border-radius: 12px; padding: 13px 15px; display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; box-shadow: 0 1px 2px rgba(15,23,42,0.03); transition: box-shadow 0.15s ease, border-color 0.15s ease, background-color 0.15s ease; }
        #viewRecycleBin .itam-rb-card:hover { box-shadow: 0 4px 12px rgba(15,23,42,0.06); border-color: #cbd5e1; }
        #viewRecycleBin .itam-rb-card.is-selected { background: #f8fafc; border-color: #a5b4fc; }
        #viewRecycleBin .itam-rb-card[data-rb-type="asset_record"] { border-left-color: #6366f1; }
        #viewRecycleBin .itam-rb-card[data-rb-type="change_log"] { border-left-color: #f59e0b; }
        #viewRecycleBin .itam-rb-card[data-rb-type="activity_log"] { border-left-color: #3b82f6; }
        #viewRecycleBin .itam-rb-card[data-rb-type="special_log"] { border-left-color: #a855f7; }
        #viewRecycleBin .itam-rb-main { display: flex; align-items: flex-start; gap: 10px; min-width: 0; flex: 1; }
        #viewRecycleBin .itam-rb-chk { width: 15px; height: 15px; margin-top: 3px; accent-color: #4f46e5; cursor: pointer; flex-shrink: 0; }
        #viewRecycleBin .itam-rb-info { min-width: 0; flex: 1; }
        #viewRecycleBin .itam-rb-detail { margin-top: 6px; padding: 7px 10px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 11.5px; line-height: 1.45; color: #475569; word-break: break-word; white-space: pre-wrap; }
        #viewRecycleBin .itam-rb-detail.is-clamped { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
        #viewRecycleBin .itam-rb-expand { margin-top: 3px; border: 0; background: transparent; padding: 0; font-size: 11px; font-weight: 700; color: #4f46e5; cursor: pointer; }
        #viewRecycleBin .itam-rb-expand:hover { text-decoration: underline; }
        #viewRecycleBin .itam-rb-meta { font-size: 11px; color: #94a3b8; margin-top: 6px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
        #viewRecycleBin .itam-rb-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
        #viewRecycleBin .itam-rb-btn { padding: 7px 12px; border-radius: 8px; font-size: 12px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; transition: opacity 0.15s ease, filter 0.15s ease; }
        #viewRecycleBin .itam-rb-btn:disabled { opacity: 0.45; cursor: not-allowed; }
        #viewRecycleBin .itam-rb-btn-neutral { border: 1px solid #cbd5e1; background: #fff; color: #334155; }
        #viewRecycleBin .itam-rb-btn-restore { border: 0; background: #059669; color: #fff; }
        #viewRecycleBin .itam-rb-btn-danger-soft { border: 1px solid #fecdd3; background: #fff1f2; color: #be123c; }
        #viewRecycleBin .itam-rb-btn-danger { border: 1px solid #e11d48; background: #e11d48; color: #fff; }
        #viewRecycleBin .itam-rb-pill { padding: 5px 11px; border-radius: 999px; font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap; background: #fff; color: #475569; border: 1px solid #cbd5e1; }
        #viewRecycleBin .itam-rb-pill.is-active { background: #0f172a; color: #fff; border-color: #0f172a; }
        @media (max-width: 640px) {
          #viewRecycleBin .itam-rb-wrap { padding: 12px; }
          #viewRecycleBin .itam-rb-card { flex-direction: column; align-items: stretch; gap: 10px; }
          #viewRecycleBin .itam-rb-actions { width: 100%; justify-content: flex-end; }
          #viewRecycleBin .itam-rb-actions .itam-rb-btn { flex: 1; }
          #viewRecycleBin .itam-rb-controls { width: 100%; }
          #viewRecycleBin .itam-rb-input { width: 100%; flex: 1; }
        }
      `;
      document.head.appendChild(style);
    };

    const getRecycleItemTitle = (item) =>
      String(item?.title || item?.tag || item?.assetTag || item?.logId || item?.id || `#${item?.recycleRow ?? ''}`);

    const getRecycleItemDetail = (item) => {
      const lt = item?.logType || 'asset_record';
      return String(
        item?.description ||
          item?.snapshot?.diffSummary ||
          (lt === 'asset_record'
            ? [item?.category, item?.brand, item?.serial ? `S/N: ${item.serial}` : '', item?.site].filter(Boolean).join(' · ')
            : [item?.site, item?.status].filter(Boolean).join(' · ')) ||
          ''
      );
    };

    const runRecycleSequential = (rows, action, statusEl, onDone) => {
      if (!rows.length || recycleBinBulkBusy) return;
      recycleBinBulkBusy = true;
      const isRestore = action === 'restore';
      let ok = 0;
      let fail = 0;
      const step = (idx) => {
        if (idx >= rows.length) {
          recycleBinBulkBusy = false;
          if (statusEl) statusEl.textContent = '';
          recycleBinSelectedRows.clear();
          if (isRestore && ok > 0) syncAfterRecycleMutation();
          if (refreshRecycleBinSectionFn) refreshRecycleBinSectionFn(true);
          if (fail === 0) {
            showToast(`${isRestore ? 'Restored' : 'Permanently deleted'} ${ok} item${ok === 1 ? '' : 's'}.`, isRestore ? 'success' : 'info');
          } else {
            showToast(`${isRestore ? 'Restored' : 'Deleted'} ${ok} item${ok === 1 ? '' : 's'}, ${fail} failed.`, 'error');
          }
          if (typeof onDone === 'function') onDone(true);
          return;
        }
        if (statusEl) statusEl.textContent = `${isRestore ? 'Restoring' : 'Deleting'} ${idx + 1}/${rows.length}...`;
        const rowNum = Number(rows[idx]);
        const runner = window.google.script.run
          .withSuccessHandler(() => {
            ok += 1;
            recycleBinSelectedRows.delete(String(rows[idx]));
            step(idx + 1);
          })
          .withFailureHandler(() => {
            fail += 1;
            step(idx + 1);
          });
        if (isRestore) runner.restoreRecycleBinLog(rowNum);
        else runner.permanentDeleteRecycleBinLog(rowNum);
      };
      step(0);
    };

    const updateRecycleBinBadge = (count) => {
      const badge = document.getElementById('badgeRecycleBinCount');
      if (!badge) return;
      const n = Number(count) || 0;
      badge.textContent = String(n);
      if (n > 0) {
        badge.className = 'px-1.5 py-0.2 text-[10px] font-extrabold rounded-full bg-rose-50 text-rose-700 border border-rose-200 min-w-[18px] text-center tabular-nums inline-flex items-center justify-center';
      } else {
        badge.className = 'px-1.5 py-0.2 text-[10px] font-bold rounded-full bg-slate-100 text-slate-600 border border-slate-200 min-w-[18px] text-center tabular-nums inline-flex items-center justify-center';
      }
    };

    const syncAfterRecycleMutation = () => {
      try { if (typeof window.loadAllData === 'function') window.loadAllData(true); } catch (_) {}
      try { if (typeof window.refreshAssetMaster === 'function') window.refreshAssetMaster(); } catch (_) {}
      try { if (typeof window.renderHistoryLogs === 'function') window.renderHistoryLogs(true); } catch (_) {}
      try { if (typeof window.fetchAndRenderAssetHistory === 'function') window.fetchAndRenderAssetHistory(); } catch (_) {}
    };

    const renderRecycleBinSectionList = () => {
      ensureRecycleBinStyles();
      const listEl = document.getElementById('itamRecycleSectionList');
      const filtersEl = document.getElementById('itamRecycleSectionFilters');
      const countEl = document.getElementById('itamRecycleSectionTotal');
      const emptyBtn = document.getElementById('btnItamRecycleEmpty');
      const resetBtn = document.getElementById('btnItamRecycleReset');
      const selBar = document.getElementById('itamRecycleSelectionBar');
      const sortSel = document.getElementById('selItamRecycleSort');
      if (!listEl) return;

      const items = Array.isArray(recycleBinItemsCache) ? recycleBinItemsCache : [];
      const validRowKeys = new Set(items.map((i) => String(i.recycleRow)));
      for (const k of Array.from(recycleBinSelectedRows)) {
        if (!validRowKeys.has(k)) recycleBinSelectedRows.delete(k);
      }

      updateRecycleBinBadge(items.length);
      if (countEl) {
        countEl.textContent = `${items.length} / ${RECYCLE_BIN_CAPACITY} item${items.length === 1 ? '' : 's'}`;
        countEl.classList.toggle('is-warn', items.length >= Math.floor(RECYCLE_BIN_CAPACITY * 0.8));
      }
      if (emptyBtn) emptyBtn.disabled = items.length === 0 || recycleBinBulkBusy;
      if (sortSel && sortSel.value !== recycleBinSort) sortSel.value = recycleBinSort;

      const hasActiveFilter = Boolean(String(recycleBinSearch || '').trim()) || recycleBinFilter !== 'all';
      if (resetBtn) resetBtn.style.display = hasActiveFilter ? 'inline-flex' : 'none';

      const counts = {
        all: items.length,
        asset_record: items.filter((i) => (i.logType || 'asset_record') === 'asset_record').length,
        change_log: items.filter((i) => i.logType === 'change_log').length,
        logs: items.filter((i) => i.logType === 'activity_log' || i.logType === 'special_log').length,
      };

      if (filtersEl) {
        const tabs = [
          ['all', `All (${counts.all})`],
          ['asset_record', `Assets (${counts.asset_record})`],
          ['change_log', `Audit History (${counts.change_log})`],
          ['logs', `Logs (${counts.logs})`],
        ];
        filtersEl.innerHTML = tabs
          .map(([key, label]) => `<button type="button" data-rb-filter="${key}" class="itam-rb-pill${recycleBinFilter === key ? ' is-active' : ''}">${escHtml(label)}</button>`)
          .join('');
        filtersEl.querySelectorAll('[data-rb-filter]').forEach((btn) => {
          btn.addEventListener('click', () => {
            recycleBinFilter = btn.dataset.rbFilter || 'all';
            renderRecycleBinSectionList();
          });
        });
      }

      const q = String(recycleBinSearch || '').trim().toLowerCase();
      const filtered = items
        .filter((item) => {
          const lt = item.logType || 'asset_record';
          if (recycleBinFilter === 'logs') {
            if (lt !== 'activity_log' && lt !== 'special_log') return false;
          } else if (recycleBinFilter !== 'all' && lt !== recycleBinFilter) {
            return false;
          }
          if (q) {
            const haystack = [
              item.title, item.tag, item.assetTag, item.serial, item.model,
              item.logId, item.id, item.site, item.description, item.snapshot?.diffSummary
            ].map((x) => String(x || '').toLowerCase()).join(' ');
            if (!haystack.includes(q)) return false;
          }
          return true;
        })
        .sort((a, b) => {
          const ta = Date.parse(a?.deletedAt || '') || 0;
          const tb = Date.parse(b?.deletedAt || '') || 0;
          return recycleBinSort === 'oldest' ? ta - tb : tb - ta;
        });

      const visibleKeys = filtered.map((i) => String(i.recycleRow));
      const selectedCount = recycleBinSelectedRows.size;
      const allVisibleSelected = visibleKeys.length > 0 && visibleKeys.every((k) => recycleBinSelectedRows.has(k));

      if (selBar) {
        if (filtered.length === 0 && selectedCount === 0) {
          selBar.style.display = 'none';
        } else {
          selBar.style.display = 'flex';
          selBar.innerHTML = `
            <label style="display:inline-flex;align-items:center;gap:8px;font-weight:600;cursor:pointer;">
              <input type="checkbox" id="chkItamRecycleSelectAll" class="itam-rb-chk" style="margin-top:0;" ${allVisibleSelected ? 'checked' : ''} ${visibleKeys.length === 0 || recycleBinBulkBusy ? 'disabled' : ''} />
              <span>Select all visible (${visibleKeys.length})</span>
            </label>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span id="itamRecycleBulkProgress" style="font-size:11.5px;color:#4f46e5;font-weight:700;"></span>
              ${selectedCount > 0 ? `
                <button type="button" id="btnItamRbRestoreSelected" class="itam-rb-btn itam-rb-btn-restore" ${recycleBinBulkBusy ? 'disabled' : ''}>Restore Selected (${selectedCount})</button>
                <button type="button" id="btnItamRbDeleteSelected" class="itam-rb-btn itam-rb-btn-danger" ${recycleBinBulkBusy ? 'disabled' : ''}>Delete Selected (${selectedCount})</button>
                <button type="button" id="btnItamRbClearSelection" class="itam-rb-btn itam-rb-btn-neutral" ${recycleBinBulkBusy ? 'disabled' : ''}>Clear selection</button>
              ` : ''}
            </div>`;
          selBar.querySelector('#chkItamRecycleSelectAll')?.addEventListener('change', (ev) => {
            if (ev.target.checked) visibleKeys.forEach((k) => recycleBinSelectedRows.add(k));
            else visibleKeys.forEach((k) => recycleBinSelectedRows.delete(k));
            renderRecycleBinSectionList();
          });
          selBar.querySelector('#btnItamRbClearSelection')?.addEventListener('click', () => {
            recycleBinSelectedRows.clear();
            renderRecycleBinSectionList();
          });
          selBar.querySelector('#btnItamRbRestoreSelected')?.addEventListener('click', () => {
            const rows = Array.from(recycleBinSelectedRows);
            const progressEl = selBar.querySelector('#itamRecycleBulkProgress');
            runRecycleSequential(rows, 'restore', progressEl);
          });
          selBar.querySelector('#btnItamRbDeleteSelected')?.addEventListener('click', () => {
            const rows = Array.from(recycleBinSelectedRows);
            const selectedItems = rows.map((rk) => items.find((i) => String(i.recycleRow) === rk)).filter(Boolean);
            const previewIds = selectedItems.slice(0, 12).map(getRecycleItemTitle);
            if (selectedItems.length > 12) previewIds.push(`+${selectedItems.length - 12} more`);
            openAuditDeleteConfirmModal({
              title: `Permanently delete ${rows.length} selected item${rows.length === 1 ? '' : 's'}?`,
              description: 'These records will be permanently removed from the Recycle Bin.',
              ids: previewIds,
              confirmLabel: `Delete ${rows.length} Permanently`,
              note: 'This action is irreversible and cannot be undone.',
              onConfirm: (done) => {
                const progressEl = document.getElementById('itamRecycleBulkProgress');
                runRecycleSequential(rows, 'delete', progressEl, done);
              },
            });
          });
        }
      }

      if (filtered.length === 0) {
        listEl.innerHTML = `
          <div style="background:#fff;border:1px dashed #cbd5e1;border-radius:12px;padding:44px 16px;text-align:center;color:#64748b;">
            <div style="font-size:14px;font-weight:700;color:#334155;">${hasActiveFilter ? 'No matching deleted records' : 'Recycle Bin is empty'}</div>
            <div style="font-size:12px;margin-top:4px;">${hasActiveFilter ? 'Try clearing the search query or switching category tabs.' : 'Deleted assets, audit history entries, and logs will appear here.'}</div>
          </div>`;
        return;
      }

      listEl.innerHTML = filtered
        .map((item) => {
          const lt = item.logType || 'asset_record';
          const label = RECYCLE_TYPE_LABELS[lt] || 'Record';
          const badgeStyle = RECYCLE_TYPE_STYLES[lt] || 'background:#f1f5f9;color:#475569;border:1px solid #cbd5e1;';
          const title = getRecycleItemTitle(item);
          const detail = getRecycleItemDetail(item);
          const isLong = detail.length > 160;
          const rowKey = String(item.recycleRow);
          const isExpanded = recycleBinExpandedRows.has(rowKey);
          const isSelected = recycleBinSelectedRows.has(rowKey);
          const deletedAt = item.deletedAt ? String(item.deletedAt).replace('T', ' ').slice(0, 19) : '—';
          const rowId = escHtml(rowKey);
          return `
            <div class="itam-rb-card${isSelected ? ' is-selected' : ''}" data-rb-type="${escHtml(lt)}">
              <div class="itam-rb-main">
                <input type="checkbox" class="itam-rb-chk" data-rb-select="${rowId}" ${isSelected ? 'checked' : ''} ${recycleBinBulkBusy ? 'disabled' : ''} aria-label="Select ${escHtml(title)}" />
                <div class="itam-rb-info">
                  <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                    <span style="${badgeStyle}padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;">${escHtml(label)}</span>
                    <strong style="font-size:13px;color:#0f172a;word-break:break-word;">${escHtml(title)}</strong>
                    ${item.site ? `<span style="font-size:11px;color:#64748b;background:#f8fafc;border:1px solid #e2e8f0;padding:1px 7px;border-radius:6px;">${escHtml(item.site)}</span>` : ''}
                  </div>
                  ${detail ? `
                    <div class="itam-rb-detail${isLong && !isExpanded ? ' is-clamped' : ''}">${escHtml(detail)}</div>
                    ${isLong ? `<button type="button" class="itam-rb-expand" data-rb-expand="${rowId}">${isExpanded ? 'Show less' : 'Show more'}</button>` : ''}
                  ` : ''}
                  <div class="itam-rb-meta">
                    <span>Deleted: <strong style="color:#64748b;font-weight:600;">${escHtml(deletedAt)}</strong></span>
                    ${item.logId ? `<span>ID: <span style="font-family:ui-monospace,monospace;">${escHtml(item.logId)}</span></span>` : ''}
                  </div>
                </div>
              </div>
              <div class="itam-rb-actions">
                <button type="button" class="itam-rb-btn itam-rb-btn-restore" data-rb-restore="${rowId}" ${recycleBinBulkBusy ? 'disabled' : ''}>Restore</button>
                <button type="button" class="itam-rb-btn itam-rb-btn-danger-soft" data-rb-purge="${rowId}" ${recycleBinBulkBusy ? 'disabled' : ''}>Delete Permanently</button>
              </div>
            </div>`;
        })
        .join('');

      listEl.querySelectorAll('[data-rb-select]').forEach((chk) => {
        chk.addEventListener('change', () => {
          const rk = String(chk.dataset.rbSelect);
          if (chk.checked) recycleBinSelectedRows.add(rk);
          else recycleBinSelectedRows.delete(rk);
          renderRecycleBinSectionList();
        });
      });

      listEl.querySelectorAll('[data-rb-expand]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const rk = String(btn.dataset.rbExpand);
          if (recycleBinExpandedRows.has(rk)) recycleBinExpandedRows.delete(rk);
          else recycleBinExpandedRows.add(rk);
          renderRecycleBinSectionList();
        });
      });

      listEl.querySelectorAll('[data-rb-restore]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const rRow = Number(btn.dataset.rbRestore);
          btn.disabled = true;
          btn.textContent = 'Restoring...';
          window.google.script.run
            .withSuccessHandler((res) => {
              recycleBinSelectedRows.delete(String(rRow));
              syncAfterRecycleMutation();
              if (refreshRecycleBinSectionFn) refreshRecycleBinSectionFn(true);
              showToast(res?.message || 'Record restored.', 'success');
            })
            .withFailureHandler((err) => {
              btn.disabled = false;
              btn.textContent = 'Restore';
              showToast('Restore failed: ' + (err?.message || 'Unknown error'), 'error');
            })
            .restoreRecycleBinLog(rRow);
        });
      });

      listEl.querySelectorAll('[data-rb-purge]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const rRow = Number(btn.dataset.rbPurge);
          const item = items.find((i) => Number(i.recycleRow) === rRow);
          openAuditDeleteConfirmModal({
            title: 'Permanently delete this record?',
            description: 'This item will be permanently removed from the Recycle Bin.',
            ids: [getRecycleItemTitle(item || { recycleRow: rRow })],
            confirmLabel: 'Delete Permanently',
            note: 'This action is irreversible and cannot be undone.',
            onConfirm: (done) => {
              btn.disabled = true;
              btn.textContent = 'Deleting...';
              window.google.script.run
                .withSuccessHandler(() => {
                  recycleBinSelectedRows.delete(String(rRow));
                  if (refreshRecycleBinSectionFn) refreshRecycleBinSectionFn(true);
                  showToast('Record permanently deleted.', 'info');
                  done(true);
                })
                .withFailureHandler((err) => {
                  btn.disabled = false;
                  btn.textContent = 'Delete Permanently';
                  showToast('Permanent delete failed: ' + (err?.message || 'Unknown error'), 'error');
                  done(false);
                })
                .permanentDeleteRecycleBinLog(rRow);
            },
          });
        });
      });
    };

    const ensureRecycleBinSection = () => {
      ensureRecycleBinStyles();
      let section = document.getElementById('viewRecycleBin');
      if (section) return section;
      section = document.createElement('div');
      section.id = 'viewRecycleBin';
      section.className = 'hidden transition-opacity duration-150 pb-6';
      section.innerHTML = `
        <div class="itam-rb-wrap">
          <div class="itam-rb-header">
            <div>
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                <h2 style="margin:0;font-size:17px;font-weight:800;color:#0f172a;">Recycle Bin</h2>
                <span id="itamRecycleSectionTotal" class="itam-rb-cap">0 / ${RECYCLE_BIN_CAPACITY} items</span>
              </div>
              <p style="margin:4px 0 0;font-size:12px;color:#64748b;">Deleted assets, audit history records, and logs. Restore items back to active workspace or purge permanently.</p>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <button type="button" id="btnItamRecycleRefresh" class="itam-rb-btn itam-rb-btn-neutral">Refresh</button>
              <button type="button" id="btnItamRecycleEmpty" class="itam-rb-btn itam-rb-btn-danger" disabled>Empty Recycle Bin</button>
            </div>
          </div>
          <div class="itam-rb-toolbar">
            <div id="itamRecycleSectionFilters" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;"></div>
            <div class="itam-rb-controls">
              <input type="search" id="inputItamRecycleSearch" class="itam-rb-input" placeholder="Search tag, serial, log ID, site..." />
              <select id="selItamRecycleSort" class="itam-rb-select" aria-label="Sort deleted items">
                <option value="newest">Newest deleted</option>
                <option value="oldest">Oldest deleted</option>
              </select>
              <button type="button" id="btnItamRecycleReset" class="itam-rb-btn itam-rb-btn-neutral" style="display:none;padding:6px 10px;">Reset</button>
            </div>
          </div>
          <div id="itamRecycleSelectionBar" class="itam-rb-selbar" style="display:none;"></div>
          <div id="itamRecycleSectionList" style="display:flex;flex-direction:column;gap:10px;"></div>
        </div>`;

      const anchor = document.getElementById('viewAssetMaster');
      if (anchor && anchor.parentElement) {
        anchor.parentElement.insertBefore(section, anchor.nextSibling);
      } else if (document.body) {
        document.body.appendChild(section);
      }

      section.querySelector('#inputItamRecycleSearch')?.addEventListener('input', (e) => {
        recycleBinSearch = e.target.value || '';
        renderRecycleBinSectionList();
      });
      section.querySelector('#selItamRecycleSort')?.addEventListener('change', (e) => {
        recycleBinSort = e.target.value === 'oldest' ? 'oldest' : 'newest';
        renderRecycleBinSectionList();
      });
      section.querySelector('#btnItamRecycleReset')?.addEventListener('click', () => {
        recycleBinSearch = '';
        recycleBinFilter = 'all';
        const inp = section.querySelector('#inputItamRecycleSearch');
        if (inp) inp.value = '';
        renderRecycleBinSectionList();
      });
      section.querySelector('#btnItamRecycleRefresh')?.addEventListener('click', () => {
        if (refreshRecycleBinSectionFn) refreshRecycleBinSectionFn(true);
      });
      section.querySelector('#btnItamRecycleEmpty')?.addEventListener('click', () => {
        const items = Array.isArray(recycleBinItemsCache) ? recycleBinItemsCache : [];
        if (items.length === 0) return;
        const previewIds = items.slice(0, 12).map(getRecycleItemTitle);
        if (items.length > 12) previewIds.push(`+${items.length - 12} more`);
        openAuditDeleteConfirmModal({
          title: `Empty Recycle Bin (${items.length} item${items.length === 1 ? '' : 's'})?`,
          description: 'ALL items currently in the Recycle Bin will be permanently purged.',
          ids: previewIds,
          confirmLabel: 'Empty Recycle Bin',
          note: 'This action is irreversible and cannot be undone.',
          onConfirm: (done) => {
            const btn = section.querySelector('#btnItamRecycleEmpty');
            if (btn) { btn.disabled = true; btn.textContent = 'Emptying...'; }
            window.google.script.run
              .withSuccessHandler((res) => {
                if (btn) { btn.textContent = 'Empty Recycle Bin'; }
                recycleBinSelectedRows.clear();
                syncAfterRecycleMutation();
                if (refreshRecycleBinSectionFn) refreshRecycleBinSectionFn(true);
                showToast(res?.message || 'Recycle Bin emptied.', 'success');
                done(true);
              })
              .withFailureHandler((err) => {
                if (btn) { btn.disabled = items.length === 0; btn.textContent = 'Empty Recycle Bin'; }
                showToast('Empty Recycle Bin failed: ' + (err?.message || 'Unknown error'), 'error');
                done(false);
              })
              .emptyRecycleBin();
          },
        });
      });

      return section;
    };

    const setRecycleNavActive = (active) => {
      const tabBtn = document.getElementById('tabBtnRecycleBin');
      if (!tabBtn) return;
      tabBtn.setAttribute('aria-selected', active ? 'true' : 'false');
      if (active) {
        tabBtn.className = 'py-1.5 px-3 text-xs font-bold rounded-lg bg-rose-50 text-rose-700 border border-rose-200/80 flex items-center gap-1.5 transition-colors duration-150 whitespace-nowrap shrink-0 shadow-2xs';
      } else {
        tabBtn.className = 'py-1.5 px-3 text-xs font-semibold rounded-lg text-slate-600 hover:text-slate-900 hover:bg-white/80 border border-transparent flex items-center gap-1.5 transition-colors duration-150 whitespace-nowrap shrink-0';
      }
    };

    const hideRecycleBinSection = (clickedBtn = null) => {
      recycleBinSectionActive = false;
      const section = document.getElementById('viewRecycleBin');
      if (section) section.classList.add('hidden');
      setRecycleNavActive(false);

      const id = clickedBtn?.id || '';
      if (id === 'btnMainTabStaffDirectory') {
        document.getElementById('viewStaffDirectory')?.classList.remove('hidden');
      } else if (id === 'btnMainTabFleetIntelligence') {
        document.getElementById('viewFleetIntelligence')?.classList.remove('hidden');
      } else if (id === 'btnMainTabLogTracker') {
        document.getElementById('viewLogTracker')?.classList.remove('hidden');
      } else {
        // Asset Master sub-tabs (Asset Inventory, Audit History, Reports, CapEx, etc.)
        document.getElementById('viewAssetMaster')?.classList.remove('hidden');
        document.getElementById('assetWorkspaceActions')?.classList.remove('hidden');
      }
      window.ITAMOps?.syncBulkBarVisibility?.();
    };

    const fetchRecycleBinData = (showLoading = false) => {
      if (vaultLocked) return;
      const listEl = document.getElementById('itamRecycleSectionList');
      if (showLoading && listEl && recycleBinSectionActive) {
        listEl.innerHTML = '<div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:32px;text-align:center;font-size:12px;color:#64748b;">Loading Recycle Bin...</div>';
      }
      window.google.script.run
        .withSuccessHandler((res) => {
          if (res?.success && Array.isArray(res.logs)) {
            recycleBinItemsCache = res.logs;
            updateRecycleBinBadge(res.logs.length);
            if (recycleBinSectionActive) renderRecycleBinSectionList();
          }
        })
        .withFailureHandler((err) => {
          if (listEl && recycleBinSectionActive) {
            listEl.innerHTML = `<div style="background:#fff1f2;border:1px solid #fecdd3;border-radius:12px;padding:20px;color:#be123c;font-size:12px;">Failed to load Recycle Bin: ${escHtml(err?.message || 'Unknown error')}</div>`;
          }
        })
        .fetchRecycleBinLogs();
    };
    refreshRecycleBinSectionFn = fetchRecycleBinData;

    const openRecycleBinSection = () => {
      const section = ensureRecycleBinSection();
      recycleBinSectionActive = true;
      ['viewAssetMaster', 'viewStaffDirectory', 'viewFleetIntelligence', 'viewLogTracker'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.classList.add('hidden');
      });
      const actions = document.getElementById('assetWorkspaceActions');
      if (actions) actions.classList.add('hidden');
      const modal = document.getElementById('modalRecycleBin');
      if (modal) modal.classList.add('hidden');

      document.querySelectorAll('#unifiedTopNavigation .unified-nav-track > button').forEach((btn) => {
        if (btn.id === 'tabBtnRecycleBin') return;
        btn.setAttribute('aria-selected', 'false');
        btn.setAttribute('aria-current', 'false');
      });
      setRecycleNavActive(true);
      section.classList.remove('hidden');
      window.ITAMOps?.syncBulkBarVisibility?.();
      fetchRecycleBinData(true);
    };

    const mountRecycleBinNavTab = () => {
      const track = document.querySelector('#unifiedTopNavigation .unified-nav-track');
      if (!track || document.getElementById('tabBtnRecycleBin')) return;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'tabBtnRecycleBin';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', 'false');
      btn.className = 'py-1.5 px-3 text-xs font-semibold rounded-lg text-slate-600 hover:text-slate-900 hover:bg-white/80 border border-transparent flex items-center gap-1.5 transition-colors duration-150 whitespace-nowrap shrink-0';
      btn.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:15px;height:15px;color:#e11d48;flex-shrink:0;" aria-hidden="true">
          <path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
        </svg>
        <span>Recycle Bin</span>
        <span id="badgeRecycleBinCount" class="px-1.5 py-0.2 text-[10px] font-bold rounded-full bg-slate-100 text-slate-600 border border-slate-200 min-w-[18px] text-center tabular-nums inline-flex items-center justify-center">0</span>`;
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        openRecycleBinSection();
      });

      const actionsDiv = document.getElementById('assetWorkspaceActions');
      if (actionsDiv && actionsDiv.parentElement === track) {
        track.insertBefore(btn, actionsDiv);
      } else {
        track.appendChild(btn);
      }

      // Clicking any other nav tab hides the Recycle Bin section
      const navRoot = document.getElementById('unifiedTopNavigation');
      if (navRoot && !navRoot.dataset.itamRecycleNavWired) {
        navRoot.dataset.itamRecycleNavWired = '1';
        navRoot.addEventListener('click', (ev) => {
          const clickedBtn = ev.target?.closest?.('.unified-nav-track > button');
          if (clickedBtn && clickedBtn.id !== 'tabBtnRecycleBin' && recycleBinSectionActive) {
            hideRecycleBinSection(clickedBtn);
          }
        }, true);
      }

      // Also wire dropdown Recycle Bin link & global openRecycleBin to the dedicated section
      window.openRecycleBin = openRecycleBinSection;
      window.addEventListener('load', () => {
        window.openRecycleBin = openRecycleBinSection;
      }, { once: true });
      setTimeout(() => fetchRecycleBinData(false), 700);
    };

    const decorateRecycleBinModal = () => {
      const modal = document.getElementById('modalRecycleBin');
      if (!modal) return;
      const nodes = modal.querySelectorAll('span, div, td, small');
      for (const el of nodes) {
        if (el.children.length > 0) continue;
        if (el.textContent?.trim() !== 'Asset record') continue;
        const row = el.closest('tr, [data-recycle-row], div.border, div.rounded-xl, li') || el.parentElement;
        const rowText = row?.textContent || '';
        const attrRow = row?.getAttribute?.('data-recycle-row');
        let logType = attrRow ? recycleTypeMap.get(String(attrRow)) : null;
        if (!logType) {
          for (const [rId, lType] of recycleTypeMap.entries()) {
            if (rowText.includes(`#${rId}`) || rowText.includes(rId)) {
              logType = lType;
              break;
            }
          }
        }
        if (!logType && rowText.includes('[Audit]')) logType = 'change_log';
        if (logType && RECYCLE_TYPE_LABELS[logType]) {
          el.textContent = RECYCLE_TYPE_LABELS[logType];
        }
      }
    };

    const mountRecycleBinObserver = () => {
      decorateRecycleBinModal();
      const modal = document.getElementById('modalRecycleBin');
      if (modal && !modal.dataset.itamRecycleObserved) {
        modal.dataset.itamRecycleObserved = '1';
        const obs = new MutationObserver(() => decorateRecycleBinModal());
        obs.observe(modal, { childList: true, subtree: true });
      }
    };

    const openDbStorageModal = () => {
      let modal = document.getElementById('itam-db-storage-modal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'itam-db-storage-modal';
        modal.style.cssText = 'position:fixed;inset:0;z-index:85;background:rgba(15,23,42,0.52);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:16px;font-family:var(--font-sans, sans-serif);';
        modal.innerHTML = `
          <div style="width:min(460px,100%);background:#fff;border-radius:14px;border:1px solid #cbd5e1;box-shadow:0 20px 50px rgba(15,23,42,0.25);padding:18px;color:#0f172a;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
              <strong style="font-size:15px;">Database Storage Health</strong>
              <button type="button" id="itam-db-close-x" style="border:0;background:transparent;font-size:20px;line-height:1;cursor:pointer;color:#64748b;padding:2px 6px;">&times;</button>
            </div>
            <div id="itam-db-storage-body" style="font-size:12px;line-height:1.5;color:#334155;">Loading storage metrics...</div>
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-top:14px;">
              <span id="itam-db-last-backup" style="font-size:11px;color:#64748b;"></span>
              <div style="display:flex;flex-wrap:wrap;gap:8px;">
                <button type="button" id="itam-db-backup-btn" style="padding:8px 12px;font-size:12px;font-weight:700;background:#0f766e;color:#fff;border:0;border-radius:8px;cursor:pointer;">Download Backup</button>
                <button type="button" id="itam-db-compact-btn" style="padding:8px 14px;font-size:12px;font-weight:700;background:#135d91;color:#fff;border:0;border-radius:8px;cursor:pointer;">Compact DB</button>
                <button type="button" id="itam-db-close-btn" style="padding:8px 14px;font-size:12px;font-weight:600;background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;border-radius:8px;cursor:pointer;">Close</button>
              </div>
            </div>
          </div>`;
        document.body.appendChild(modal);
        const close = () => {
          modal.style.display = 'none';
          window.ITAMOps?.syncBulkBarVisibility?.();
        };
        modal.addEventListener('click', (ev) => { if (ev.target === modal) close(); });
        window.addEventListener('keydown', (ev) => {
          if (window.__itamOpsShortcutsBound) return;
          if (ev.key === 'Escape' && modal.style.display === 'flex') close();
        });
        modal.querySelector('#itam-db-close-x').addEventListener('click', close);
        modal.querySelector('#itam-db-close-btn').addEventListener('click', close);
        modal.querySelector('#itam-db-backup-btn')?.addEventListener('click', () => {
          const btn = modal.querySelector('#itam-db-backup-btn');
          btn.disabled = true;
          btn.textContent = 'Exporting...';
          window.google.script.run
            .withSuccessHandler((res) => {
              btn.disabled = false;
              btn.textContent = 'Download Backup';
              if (!res?.success || !res.backup) {
                showToast('Backup export returned empty payload.', 'error');
                return;
              }
              const blob = new Blob([JSON.stringify(res.backup, null, 2)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = res.filename || 'itam-backup.json';
              document.body.appendChild(a);
              try { a.click(); } finally { a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500); }
              try {
                const stamp = new Date().toLocaleString();
                localStorage.setItem('itam_last_backup_at_v1', stamp);
                const lbl = modal.querySelector('#itam-db-last-backup');
                if (lbl) lbl.textContent = `Last backed up: ${stamp}`;
              } catch (_) {}
              showToast(`Downloaded backup (${res.filename || 'JSON'}).`, 'success');
            })
            .withFailureHandler((err) => {
              btn.disabled = false;
              btn.textContent = 'Download Backup';
              showToast('Backup failed: ' + (err?.message || 'Unknown error'), 'error');
            })
            .exportFullBackup();
        });
        modal.querySelector('#itam-db-compact-btn').addEventListener('click', () => {
          const btn = modal.querySelector('#itam-db-compact-btn');
          btn.disabled = true;
          btn.textContent = 'Compacting...';
          window.google.script.run
            .withSuccessHandler((res) => {
              btn.disabled = false;
              btn.textContent = 'Compact DB';
              renderDbHealth(res);
              showToast(`Database compacted (${res.compressedKB} KB gzipped, ${res.compressionRatioPercent}% saved).`, 'success');
            })
            .withFailureHandler((err) => {
              btn.disabled = false;
              btn.textContent = 'Compact DB';
              showToast('Compact failed: ' + (err?.message || 'Unknown error'), 'error');
            })
            .compactDatabaseStorage({ pruneExpiredSessions: true });
        });
      }
      const renderDbHealth = (res) => {
        const body = modal.querySelector('#itam-db-storage-body');
        if (!body || !res?.success) return;
        try {
          const lastBak = localStorage.getItem('itam_last_backup_at_v1');
          const lbl = modal.querySelector('#itam-db-last-backup');
          if (lbl && lastBak) lbl.textContent = `Last backed up: ${lastBak}`;
        } catch (_) {}
        const pct = Math.min(100, Number(res.budgetUsedPercent || 0));
        const barColor = pct > 80 ? '#e11d48' : pct > 50 ? '#d97706' : '#059669';
        const c = res.counts || {};
        const warnings = Array.isArray(res.nearCapWarnings) ? res.nearCapWarnings : [];
        const warnHtml = warnings.length > 0
          ? `<div class="itam-db-cap-banner"><strong>Near Collection Cap (&ge;90%):</strong> ${warnings.map((w) => `${w.label} (${w.count}/${w.cap}, ${w.percent}%)`).join(', ')}. Consider downloading a backup &amp; clearing old logs.</div>`
          : '';
        body.innerHTML = `
          ${warnHtml}
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px;">
              <div style="color:#64748b;font-size:11px;">Raw JSON Size</div>
              <div style="font-weight:700;font-size:14px;">${res.rawKB} KB</div>
            </div>
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px;">
              <div style="color:#64748b;font-size:11px;">Gzipped (${res.compressionRatioPercent}% saved)</div>
              <div style="font-weight:700;font-size:14px;color:#059669;">${res.compressedKB} KB</div>
            </div>
          </div>
          <div style="margin-bottom:10px;">
            <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:4px;">
              <span>2 MB Snapshot Budget</span><strong>${pct}%</strong>
            </div>
            <div style="height:8px;background:#e2e8f0;border-radius:99px;overflow:hidden;">
              <div style="height:100%;width:${pct}%;background:${barColor};"></div>
            </div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;font-size:11px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px;">
            <div>Assets: <strong>${c.assets ?? 0}</strong></div>
            <div>Staff: <strong>${c.staff ?? 0}</strong></div>
            <div>Audits: <strong>${c.changeProposals ?? 0}</strong></div>
            <div>Recycle: <strong>${(c.recycleAssets ?? 0) + (c.recycleBin ?? 0)}</strong></div>
            <div>Notes: <strong>${c.assetNotes ?? 0}</strong></div>
            <div>Logs: <strong>${(c.actionLogs ?? 0) + (c.specialLogs ?? 0)}</strong></div>
          </div>`;
      };
      modal.style.display = 'flex';
      window.ITAMOps?.syncBulkBarVisibility?.();
      const body = modal.querySelector('#itam-db-storage-body');
      if (body) body.textContent = 'Loading storage metrics...';
      window.google.script.run
        .withSuccessHandler(renderDbHealth)
        .withFailureHandler((err) => {
          if (body) body.textContent = 'Failed to load storage metrics: ' + (err?.message || 'Unknown error');
        })
        .getDatabaseStorageHealth();
    };

    // Single sleek floating utility dock replacing 3 separate bottom buttons
    const mountUtilityDock = () => {
      if (!document.body || document.getElementById('itam-utility-dock')) return;
      const dock = document.createElement('div');
      dock.id = 'itam-utility-dock';
      dock.setAttribute('role', 'toolbar');
      dock.setAttribute('aria-label', 'Workspace utilities');
      dock.innerHTML = `
        <button type="button" id="itam-demo-reset" title="Reset demo data back to initial fictional seed">
          <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
          <span>Reset Demo Data</span>
        </button>
        <span class="itam-dock-sep" aria-hidden="true"></span>
        <button type="button" id="itam-db-storage-btn" title="Database Storage Health & Compaction">
          <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/></svg>
          <span>DB</span>
        </button>
        <span class="itam-dock-sep" aria-hidden="true"></span>
        <button type="button" id="itam-beta-diagnostics" title="Download recent error metadata only; no asset records or credentials.">
          <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>
          <span class="itam-dock-label-sm-hide">Diagnostics</span>
        </button>`;
      document.body.appendChild(dock);

      dock.querySelector('#itam-demo-reset')?.addEventListener('click', async () => {
        if (!window.confirm('Reset all demo data back to the initial fictional seed?')) return;
        try {
          if (typeof window.__ITAM_DEMO_RESET__ === 'function') {
            await window.__ITAM_DEMO_RESET__();
          }
          try { sessionStorage.removeItem('itam_demo_state_v34'); } catch (_) {}
          try { localStorage.removeItem('itam_last_backup_at_v1'); } catch (_) {}
          showToast('Demo data reset. Reloading...', 'success');
          setTimeout(() => window.location.reload(), 250);
        } catch (err) {
          showToast('Failed to reset demo data: ' + (err?.message || 'Unknown error'), 'error');
        }
      });
      dock.querySelector('#itam-db-storage-btn')?.addEventListener('click', openDbStorageModal);
      dock.querySelector('#itam-beta-diagnostics')?.addEventListener('click', () => {
        betaDiagnostic.exportJson();
        showToast('Diagnostics JSON exported.', 'info');
      });
    };

    const mountChartsScript = () => {
      if (!document.head || document.getElementById('itam-charts-script')) return;
      const s = document.createElement('script');
      s.id = 'itam-charts-script';
      s.src = './legacy/js/itam_charts.js';
      s.async = true;
      document.head.appendChild(s);
    };

    const mountOpsScript = () => {
      if (!document.head || document.getElementById('itam-ops-script')) return;
      const s = document.createElement('script');
      s.id = 'itam-ops-script';
      s.src = './legacy/js/itam_ops.js';
      s.async = true;
      document.head.appendChild(s);
    };

    const bootUiEnhancements = () => {
      mountUtilityDock();
      mountUniformNavStyles();
      mountRecycleBinNavTab();
      mountAuditObserver();
      mountStaffIdObserver();
      mountRecycleBinObserver();
      mountChartsScript();
      mountOpsScript();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootUiEnhancements, { once: true });
    else bootUiEnhancements();
  }

  function createRpcProxy(successHandler, failureHandler, userObject) {
    const handler = {
      get(target, prop) {
        if (prop === 'withSuccessHandler') {
          return function (fn) {
            return createRpcProxy(fn, failureHandler, userObject);
          };
        }
        if (prop === 'withFailureHandler') {
          return function (fn) {
            return createRpcProxy(successHandler, fn, userObject);
          };
        }
        if (prop === 'withUserObject') {
          return function (obj) {
            return createRpcProxy(successHandler, failureHandler, obj);
          };
        }

        // Return executable async RPC function
        return async function (...args) {
          const methodName = String(prop);
          let releaseCloudRpc, cloudDispatched=false;
          try {
          let result;
          try {
            if (vaultLocked) return undefined;
            releaseCloudRpc = window.ITAMOrdinaryCloud?.beginRpc?.(methodName);
            const safeArgs = sanitizeRpcArgs(window.ITAMOrdinaryCloud ? window.ITAMOrdinaryCloud.prepare(methodName, args) : args);
            if (methodName === 'fetchAssetMasterChangeLogs' && auditSiteFilterValue) {
              const idx =
                safeArgs[0] && typeof safeArgs[0] === 'object' && !Array.isArray(safeArgs[0])
                  ? 0
                  : safeArgs[1] && typeof safeArgs[1] === 'object' && !Array.isArray(safeArgs[1])
                    ? 1
                    : 0;
              const pObj = safeArgs[idx];
              const isPendingReq = pObj && typeof pObj === 'object' && (
                pObj.pendingOnly === true ||
                pObj.scope === 'pending_summary' ||
                pObj.scope === 'active_pending' ||
                pObj.status === 'pending_queue'
              );
              if (!isPendingReq) {
                if (pObj && typeof pObj === 'object' && !Array.isArray(pObj)) {
                  safeArgs[idx] = { ...pObj, site: pObj.site || auditSiteFilterValue };
                } else if (safeArgs.length === 0 || (idx === 0 && pObj == null)) {
                  safeArgs[0] = { site: auditSiteFilterValue };
                }
              }
            }
            const expectedRev = window.__itamRevision ? Number(window.__itamRevision) : null;
            if (typeof window.__ITAM_DEMO_RPC__ !== 'function') {
              throw new Error('Demo backend (window.__ITAM_DEMO_RPC__) is not loaded.');
            }
            const demoRes = await window.__ITAM_DEMO_RPC__(methodName, safeArgs, expectedRev);
            const respStatus = Number(demoRes?.status ?? 200);
            const respRev = demoRes?.revision != null ? String(demoRes.revision) : null;

            if (respStatus >= 400) {
              const errBody = demoRes?.body && typeof demoRes.body === 'object'
                ? demoRes.body
                : { message: `Demo RPC ${methodName} returned HTTP ${respStatus}` };
              const code = errBody.code || (errBody.data && errBody.data.code);
              const detail = errBody.message || '';
              const errMsg = detail && code && !detail.includes(code)
                ? `${detail} (${code})`
                : (detail || (code ? `Demo RPC ${methodName} failed: ${code} (HTTP ${respStatus})` : `Demo RPC ${methodName} returned HTTP ${respStatus}`));
              const error = new Error(errMsg);
              error.status = respStatus;
              error.statusCode = respStatus;
              error.data = errBody;
              error.code = code;
              error.conflicts = errBody.conflicts || (errBody.data && errBody.data.conflicts);
              error.logId = errBody.logId || (errBody.data && errBody.data.logId);
              error.assetTag = errBody.assetTag || (errBody.data && errBody.data.assetTag);
              throw error;
            }

            result = demoRes?.body;
            if (result?.success !== false) {
              const okRev = respRev || result?.dbRevision || result?.revision;
              if (okRev) window.__itamRevision = String(okRev);
            } else {
              betaDiagnostic.record('rpc-rejected', methodName, respStatus, result.code);
            }
            if (vaultLocked) return undefined;
            if(releaseCloudRpc?.canDeliver && !releaseCloudRpc.canDeliver()) throw new Error('Cloud response invalidated by lock or recovery.');
            if(window.ITAMOrdinaryCloud) window.ITAMOrdinaryCloud.observe(methodName,result);
            releaseCloudRpc?.settle?.();

            // Robust recursive array normalization
            // Authoritative reports have typed maps and scalars (coverage.changes,
            // byRole[].devices) whose keys overlap legacy collection names.
            const reportViews = ['fleetOverview', 'deviceChanges', 'upgradeReporting', 'workloadReadiness', 'eolForecast'];
            if (result?.success === true) {
              if (Array.isArray(result.staff)) registerStaffDisplayCodes(result.staff);
              if (Array.isArray(result.users)) registerStaffDisplayCodes(result.users);
              if (result.staff && !Array.isArray(result.staff) && typeof result.staff === 'object') {
                registerStaffDisplayCodes([result.staff]);
              }
              if (Array.isArray(result.sites)) collectAuditSites(result.sites);
              if (Array.isArray(result.availableSites)) collectAuditSites(result.availableSites);
              if (Array.isArray(result.settings?.sites)) collectAuditSites(result.settings.sites);
              if (Array.isArray(result.assets)) collectAuditSites(result.assets.map((a) => a?.site));
              if (methodName === 'fetchAssetMasterChangeLogs' && Array.isArray(result.logs)) {
                collectAuditSites(result.logs.map((l) => l?.site));
              }
              if (typeof formatAllStaffIdsFn === 'function' && ['fetchStaffDirectory', 'getStaffDirectoryData', 'fetchStaffDirectoryFullData', 'fetchStaffChangeLogs'].includes(methodName)) {
                setTimeout(() => { try { formatAllStaffIdsFn(); } catch (_) {} }, 60);
              }
            }
            if (methodName === 'fetchRecycleBinLogs' && result?.success === true && Array.isArray(result.logs)) {
              recycleTypeMap.clear();
              for (const item of result.logs) {
                if (item && item.recycleRow != null) recycleTypeMap.set(String(item.recycleRow), item.logType || 'asset_record');
              }
            }
            if ((methodName === 'restoreRecycleBinLog' || methodName === 'emptyRecycleBin') && result?.success === true && typeof window !== 'undefined') {
              queueMicrotask(() => {
                try { if (typeof window.refreshAssetMaster === 'function') window.refreshAssetMaster(); } catch (_) {}
                try { if (typeof window.fetchAndRenderAssetHistory === 'function') window.fetchAndRenderAssetHistory(); } catch (_) {}
              });
            }
            if (
              result?.success === true &&
              ['adminDeleteAssetMasterRecord', 'deleteAssetMasterRow', 'deleteAssetChangeLog', 'deleteAuditHistoryLog', 'deleteAssetChangeLogsBatch', 'deleteAuditHistoryBatch', 'clearAssetChangeLogs', 'clearAuditHistory', 'deleteLog', 'deleteSpecialLog', 'deleteLogsBatch'].includes(methodName) &&
              typeof refreshRecycleBinSectionFn === 'function'
            ) {
              queueMicrotask(() => { try { refreshRecycleBinSectionFn(false); } catch (_) {} });
            }
            if (result?.success === true && ['fetchAssetMasterFullData', 'getAssetMasterInitialData', 'fetchAssetMasterSyncData', 'hardwareRead'].includes(methodName)) {
              if (window.ITAMCharts?.onRpcSuccess) {
                queueMicrotask(() => { try { window.ITAMCharts.onRpcSuccess(methodName, result); } catch (_) {} });
              } else {
                window.__itamChartsQueue = window.__itamChartsQueue || [];
                window.__itamChartsQueue.push([methodName, result]);
              }
            }
            if (result?.success === true && ['fetchAssetMasterFullData', 'getAssetMasterInitialData', 'fetchAssetMasterSyncData', 'fetchStaffDirectory', 'fetchStaffDirectoryData', 'fetchStaffDirectoryFullData', 'getWebSettings', 'bulkUpdateAssets', 'adminBulkUpdateAssets', 'bulkReturnStaffAssets', 'offboardReturnStaffAssets', 'swapStaffAsset', 'assetSwap', 'saveAssetDirect', 'addNewAssetRecord'].includes(methodName)) {
              if (window.ITAMOps?.onRpcSuccess) {
                queueMicrotask(() => { try { window.ITAMOps.onRpcSuccess(methodName, result); } catch (_) {} });
              } else {
                window.__itamOpsQueue = window.__itamOpsQueue || [];
                window.__itamOpsQueue.push([methodName, result]);
              }
            }
            if (methodName === 'arianeImportPreview' && result?.success === true) {
              result = normalizeArianePreview(result);
            } else if (!respRev && !(methodName === 'hardwareRead' && reportViews.includes(result?.view))) {
              result = normalizeArraysRecursively(result);
            }

          } catch (err) {
            if (vaultLocked) return undefined;
            if(window.ITAMOrdinaryCloud&&!cloudDispatched&&err&&typeof err==='object')err.cloudNotDispatched=true;
            if(cloudDispatched) window.ITAMOrdinaryCloud?.observeFailure?.(methodName,err);
            releaseCloudRpc?.settle?.();
            betaDiagnostic.record('rpc-error', methodName, err?.status, err?.code);
            console.error(`[RPC Bridge Error] ${methodName}:`, err);
            if (typeof failureHandler === 'function') {
              // A UI failure handler can itself throw; do not reinterpret it as another RPC failure.
              try {
                await failureHandler(err, userObject);
              } catch (callbackError) {
                betaDiagnostic.record('rpc-failure-callback-error', methodName);
                console.error(`[RPC Failure Callback Error] ${methodName}:`, callbackError);
              }
              return undefined;
            } else {
              console.warn(`[RPC] Unhandled error in ${methodName}:`, err);
              throw err;
            }
          }
          // The server outcome is known here. Rendering errors must never invoke the
          // transport failure handler (which may invite repeating a completed mutation).
          if (vaultLocked || (releaseCloudRpc?.canDeliver && !releaseCloudRpc.canDeliver())) return undefined;
          if (typeof successHandler === 'function') {
            try {
              await successHandler(result, userObject);
            } catch (callbackError) {
              betaDiagnostic.record('rpc-success-callback-error', methodName);
              console.error(`[RPC Success Callback Error] ${methodName}:`, callbackError);
              window.dispatchEvent(new CustomEvent('itam-rpc-callback-error', { detail: { methodName } }));
            }
          }
          if (methodName === 'restoreRecycleBinLog' && result?.success && typeof window.renderHistoryLogs === 'function') {
            try { window.renderHistoryLogs(true); } catch (_) {}
          }
          // Release before follow-up view reads. Callback exceptions cannot
          // reinterpret the already authenticated server response.
          if (releaseCloudRpc) {
            releaseCloudRpc();
            releaseCloudRpc = null;
            try { window.ITAMOrdinaryCloud?.afterSuccess?.(methodName,result); }
            catch (callbackError) { betaDiagnostic.record('cloud-refresh-error', methodName); console.warn('Cloud post-save view refresh failed.',callbackError); }
          }
          return result;
          } finally { if (releaseCloudRpc) releaseCloudRpc(); }
        };
      }
    };

    return new Proxy({}, handler);
  }

  // Setup Global google.script namespace
  window.google = window.google || {};
  window.google.script = window.google.script || {};
  window.google.script.run = createRpcProxy();
  
  window.google.script.host = {
    close() { window.close(); },
    setHeight(h) {},
    setWidth(w) {},
    editor: { focus() {} }
  };

  window.google.script.url = {
    getLocation(callback) {
      if (typeof callback === 'function') {
        const urlParams = new URLSearchParams(window.location.search);
        const paramsObj = {};
        for (const [key, value] of urlParams.entries()) {
          paramsObj[key] = value;
        }
        callback({
          hash: window.location.hash ? window.location.hash.substring(1) : '',
          parameter: paramsObj,
          parameters: {}
        });
      }
    }
  };

  // ==============================================================================
  // Notification Center Controller with Concurrency Guard, Circuit Breaker & Backoff
  // ==============================================================================
  let isNotificationFetchInFlight = false;
  let notificationRefreshPending = false;
  let notificationCircuitBroken = false;
  let notificationCircuitBrokenReason = '';
  let notificationErrorCount = 0;
  let lastNotificationFetchTime = 0;
  const MIN_NOTIFICATION_INTERVAL_MS = 10000; // 10s min interval for automatic polls

  window.toggleNotificationCenter = function () {
    const panel = document.getElementById('dropdownNotifications');
    if (panel) {
      panel.classList.toggle('hidden');
      if (!panel.classList.contains('hidden') && typeof window.renderNotificationCenter === 'function') {
        window.renderNotificationCenter(true); // force fetch when user opens panel
      }
    }
  };

  window.refreshNotificationCenter = function (force = true) {
    if (typeof window.renderNotificationCenter === 'function') {
      window.renderNotificationCenter(force);
    }
  };

  window.renderNotificationCenter = function (force = false) {
    const container = document.getElementById('containerNotificationItems');
    const badge = document.getElementById('badgeNotificationCount');
    const total = document.getElementById('badgeNotificationPanelTotal');
    const iconRefresh = document.getElementById('iconRefreshNotifications');
    if (!container) return;

    // Automatic notifications yield to editing; explicit/forced reads do not.
    if (!force && window.isDirectAssetEditorActive?.()) return;

    const now = Date.now();

    // Circuit Breaker: If broken due to permanent error (e.g. 404 or 410) and not forced, stop
    if (notificationCircuitBroken && !force) {
      return;
    }

    // Rate limiting: suppress automatic background calls if under min interval
    if (!force && (now - lastNotificationFetchTime) < MIN_NOTIFICATION_INTERVAL_MS) {
      return;
    }

    // Backoff for transient errors
    if (!force && notificationErrorCount > 0) {
      const backoffMs = Math.min(60000, 2000 * Math.pow(2, notificationErrorCount - 1));
      if (now - lastNotificationFetchTime < backoffMs) {
        return;
      }
    }

    // Concurrency guard: only 1 in-flight request
    if (isNotificationFetchInFlight) {
      if (force) notificationRefreshPending = true;
      return;
    }

    isNotificationFetchInFlight = true;
    lastNotificationFetchTime = now;

    if (force) {
      notificationCircuitBroken = false;
      notificationCircuitBrokenReason = '';
    }

    if (iconRefresh) {
      iconRefresh.classList.add('animate-spin');
    }

    const resetSpinner = () => {
      isNotificationFetchInFlight = false;
      if (iconRefresh) iconRefresh.classList.remove('animate-spin');
      if (notificationRefreshPending) {
        notificationRefreshPending = false;
        // A forced refresh requested after a mutation must not be lost behind a stale read.
        queueMicrotask(() => { if (!vaultLocked) window.renderNotificationCenter(true); });
      }
    };

    window.google.script.run
      .withSuccessHandler(res => {
        resetSpinner();
        if (res?.success !== true || !Array.isArray(res.alerts)) {
          notificationErrorCount++;
          container.textContent = 'Unable to verify notification state. Use Refresh to try again.';
          return;
        }
        notificationErrorCount = 0;
        notificationCircuitBroken = false;

        const alerts = res.alerts;
        const count = alerts.length;
        if (badge) {
          badge.textContent = String(count);
          badge.classList.toggle('hidden', count === 0);
        }
        if (total) total.textContent = String(count);

        if (count === 0) {
          container.innerHTML = '<div class="p-6 text-center text-slate-400 text-xs"><i data-lucide="check-circle-2" class="w-6 h-6 mx-auto mb-1.5 text-emerald-500 opacity-70"></i><div class="font-semibold text-slate-700">All Caught Up!</div><p class="text-[11px] text-slate-400 mt-0.5">No pending assignment alerts.</p></div>';
        } else {
          container.innerHTML = alerts.map(a => {
            const alertId = String(a.id || a.alertKey || '').replace(/[<>&"']/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
            const tag = String(a.assetTag || '[Unknown asset]').replace(/[<>&"']/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
            const desc = String(a.description || '').replace(/[<>&"']/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
            const date = String(a.createdAt || a.date || '').replace(/[<>&"']/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
            return `<div class="p-3 bg-amber-50/70 border border-amber-200 rounded-xl m-1.5 transition hover:bg-amber-50 shadow-2xs">
              <div class="flex items-start gap-2">
                <div class="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <i data-lucide="user-x" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center justify-between gap-1">
                    <div class="text-[11px] font-extrabold text-amber-900">Offboarded Staff Asset Alert</div>
                    ${alertId ? `<button type="button" data-notification-dismiss="${alertId}" title="Dismiss" class="text-slate-400 hover:text-slate-600 p-0.5"><i data-lucide="x" class="w-3 h-3"></i></button>` : ''}
                  </div>
                  <div class="text-[11px] font-bold text-slate-800 mt-0.5">Asset ${tag}</div>
                  <div class="text-[10px] text-slate-600 mt-1 leading-relaxed">${desc}</div>
                  <div class="text-[9px] text-slate-400 mt-1">${date}</div>
                </div>
              </div>
            </div>`;
          }).join('');
        }
        container.querySelectorAll('[data-notification-dismiss]').forEach(button => {
          button.addEventListener('click', () => window.dismissSingleNotification(button.dataset.notificationDismiss));
        });
        if (window.lucide && typeof lucide.createIcons === 'function') lucide.createIcons();
      })
      .withFailureHandler(err => {
        resetSpinner();
        notificationErrorCount++;
        const status = err?.status || err?.statusCode;
        console.warn('[Notification Center] request failed:', err);

        // Trip circuit breaker on permanent 404 or 410 errors
        if (status === 404 || status === 410) {
          notificationCircuitBroken = true;
          notificationCircuitBrokenReason = err?.message || 'Notification service endpoint not found (404).';
          container.innerHTML = `<div class="p-6 text-center text-slate-500 text-xs">
            <i data-lucide="alert-circle" class="w-6 h-6 mx-auto mb-1.5 text-amber-500 opacity-80"></i>
            <div class="font-bold text-slate-800">Notification Service Unavailable</div>
            <p class="text-[11px] text-slate-400 mt-0.5">The notification service could not be reached.</p>
            <button type="button" onclick="refreshNotificationCenter(true)" class="mt-3 px-3 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold transition active:scale-95">
              Retry Connection
            </button>
          </div>`;
        } else {
          // Transient failure: show friendly error with retry
          container.innerHTML = `<div class="p-6 text-center text-slate-500 text-xs">
            <i data-lucide="wifi-off" class="w-6 h-6 mx-auto mb-1.5 text-rose-400 opacity-80"></i>
            <div class="font-semibold text-slate-700">Temporary Connection Issue</div>
            <p class="text-[11px] text-slate-400 mt-0.5">${String(err?.message || 'Unable to load alerts.').replace(/[<>&"']/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]))}</p>
            <button type="button" onclick="refreshNotificationCenter(true)" class="mt-3 px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold transition active:scale-95">
              Retry
            </button>
          </div>`;
        }
        if (window.lucide && typeof lucide.createIcons === 'function') lucide.createIcons();
      })
      .getNotificationCenter();
  };

  window.dismissSingleNotification = function (alertId) {
    if (!alertId) return;
    if (window.google?.script?.run?.dismissNotification) {
      window.google.script.run
        .withSuccessHandler(() => window.refreshNotificationCenter(true))
        .withFailureHandler(() => window.refreshNotificationCenter(true))
        .dismissNotification(alertId);
    }
  };

  window.clearAcknowledgedNotifications = function () {
    if (window.google?.script?.run?.dismissNotification) {
      window.google.script.run
        .withSuccessHandler(() => window.refreshNotificationCenter(true))
        .withFailureHandler(() => window.refreshNotificationCenter(true))
        .dismissNotification('ALL');
    }
  };

  console.log('✅ Google Apps Script Localhost RPC Bridge is active (High-Speed Engine 🚀).');
})();
