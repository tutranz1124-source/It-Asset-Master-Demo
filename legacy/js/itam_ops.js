/**
 * IT Asset Master — Operational Workflows
 * Bulk Edit, Offboarding Return, 1-Step Asset Swap, Allocation Audit,
 * Monthly Close Report, Click-to-Copy, Handover Receipts & Keyboard Shortcuts.
 * Loaded lazily by google_script_bridge.js without touching legacy index.html.
 */
(function () {
  if (window.ITAMOps) return;

  const VALID_STATUSES = ['Available', 'Checked out', 'In repair', 'Broken', 'Lost', 'Retired', 'Disposed', 'Sold'];
  const VALID_CONDITIONS = ['Good', 'Fair', 'Poor', 'Damaged'];
  const DEFAULT_DEPARTMENTS = ['Design', 'Engineering', 'Operations', 'IT', 'Finance', 'People', 'Marketing', 'Sales'];
  const RETURN_STATUSES = ['Available', 'In repair', 'Broken'];
  const COMPUTER_CAT_RE = /(laptop|mac|notebook|pc|desktop|workstation|computer)/i;
  const UUID_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;
  const CSV_FORMULA_PREFIX = /^[\s\u0000-\u001f]*[=+\-@\t\r]/;

  const state = {
    assets: [],
    staff: [],
    settings: { sites: [], categories: [], departments: [], locations: [] },
    selectedIds: new Set(),
  };

  const index = {
    assetsById: new Map(),
    assetsByTag: new Map(),
    staffById: new Map(),
    staffByEmail: new Map(),
    staffByCode: new Map(),
    assetsByStaffId: new Map(),
  };

  function esc(v) {
    return String(v ?? '').replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function toast(msg, type = 'info') {
    const fn = window.itamToast || window.showItamToast;
    if (typeof fn === 'function') fn(msg, type);
  }

  function fmtMoney(n) {
    const num = Number(n) || 0;
    return '$' + Math.round(num).toLocaleString();
  }

  function csvCell(v) {
    let s = String(v ?? '');
    if (CSV_FORMULA_PREFIX.test(s)) s = `'${s}`;
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function downloadBlob(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    try { a.click(); } finally { a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500); }
  }

  function mountOpsStyles() {
    if (!document.head || document.getElementById('itam-ops-inline-style')) return;
    const style = document.createElement('style');
    style.id = 'itam-ops-inline-style';
    style.textContent = `
      .itam-ops-modal-backdrop {
        position: fixed !important;
        inset: 0 !important;
        z-index: 90 !important;
        background: rgba(15, 23, 42, 0.54) !important;
        backdrop-filter: blur(3px);
        -webkit-backdrop-filter: blur(3px);
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        padding: 16px !important;
        font-family: var(--font-sans, 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif);
      }
      .itam-ops-modal-card {
        width: min(640px, 100%);
        max-height: calc(100vh - 32px);
        overflow-y: auto;
        background: #ffffff;
        border: 1px solid #cbd5e1;
        border-radius: 14px;
        padding: 18px 20px;
        color: #0f172a;
        box-shadow: 0 24px 56px rgba(15, 23, 42, 0.25);
      }
      .itam-ops-bulk-bar {
        position: fixed;
        bottom: 58px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 45;
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        padding: 8px 14px;
        background: #0f172a;
        color: #ffffff;
        border-radius: 9999px;
        border: 1px solid rgba(148, 163, 184, 0.3);
        box-shadow: 0 12px 30px rgba(15, 23, 42, 0.28);
        font-family: var(--font-sans, 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif);
        font-size: 12px;
      }
      .itam-ops-bulk-bar button {
        padding: 5px 11px;
        border-radius: 9999px;
        font-size: 12px;
        font-weight: 600;
        border: 0;
        cursor: pointer;
      }
      .itam-ops-copy-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        margin-left: 5px;
        padding: 2px 5px;
        border-radius: 5px;
        border: 1px solid #e2e8f0;
        background: #f8fafc;
        color: #475569;
        font-size: 10px;
        font-weight: 600;
        cursor: pointer;
        vertical-align: middle;
      }
      .itam-ops-copy-btn:hover {
        background: #e2e8f0;
        color: #0f172a;
      }
      .itam-ops-copyable { cursor: copy; }
      .itam-ops-copied-flash {
        background-color: #d1fae5 !important;
        transition: background-color 220ms ease;
      }
      #itam-utility-dock {
        position: fixed;
        bottom: 12px;
        left: 12px;
        z-index: 35;
        display: inline-flex;
        align-items: center;
        gap: 2px;
        padding: 4px;
        border-radius: 9999px;
        background: rgba(15, 23, 42, 0.90);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        border: 1px solid rgba(148, 163, 184, 0.25);
        box-shadow: 0 8px 24px rgba(15, 23, 42, 0.22);
        transition: opacity 160ms ease, transform 160ms ease;
        font-family: var(--font-sans, 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif);
      }
      #itam-utility-dock button {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 5px 10px;
        border: 0;
        border-radius: 9999px;
        background: transparent;
        color: #e2e8f0;
        font-size: 11px;
        font-weight: 600;
        line-height: 1;
        cursor: pointer;
        white-space: nowrap;
      }
      #itam-utility-dock button:hover {
        background: rgba(255, 255, 255, 0.14);
        color: #ffffff;
      }
      #itam-utility-dock .itam-dock-sep {
        width: 1px;
        height: 14px;
        background: rgba(148, 163, 184, 0.28);
      }
      #itam-toast-container {
        position: fixed;
        top: 14px;
        right: 14px;
        z-index: 100;
        display: flex;
        flex-direction: column;
        gap: 8px;
        width: min(360px, calc(100vw - 28px));
        pointer-events: none;
        font-family: var(--font-sans, 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif);
      }
      .itam-toast {
        pointer-events: auto;
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 10px;
        padding: 11px 14px;
        border-radius: 10px;
        font-size: 12px;
        font-weight: 600;
        line-height: 1.45;
        box-shadow: 0 12px 28px rgba(15, 23, 42, 0.18);
        border: 1px solid transparent;
        cursor: pointer;
      }
      .itam-toast-success { background: #ecfdf5; color: #065f46; border-color: #a7f3d0; }
      .itam-toast-error { background: #fff1f2; color: #9f1239; border-color: #fecdd3; }
      .itam-toast-info { background: #f8fafc; color: #0f172a; border-color: #cbd5e1; }
    `;
    document.head.appendChild(style);
  }

  function parseDateKey(raw) {
    if (!raw) return null;
    const s = String(raw).trim();
    if (!s) return null;
    const ymd = s.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
    if (ymd) return `${ymd[1]}-${ymd[2]}-${ymd[3]}`;
    const dmy = s.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
    if (dmy) {
      const a = Number(dmy[1]);
      const b = Number(dmy[2]);
      let day, month;
      if (a > 12) {
        day = a;
        month = b;
      } else if (b > 12) {
        month = a;
        day = b;
      } else {
        // Default to DD/MM/YYYY (NZ/VN locale) when ambiguous
        day = a;
        month = b;
      }
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        return `${dmy[3]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      }
      return null;
    }
    if (/[a-zA-Z]{3,}/.test(s)) {
      const ts = Date.parse(s);
      if (Number.isFinite(ts)) return new Date(ts).toISOString().slice(0, 10);
    }
    return null;
  }

  function getAssetEventDateKey(asset) {
    const eventKey = parseDateKey(asset?.eventDates);
    const dueKey = parseDateKey(asset?.eventDueDate);
    return eventKey || dueKey || '';
  }

  function rebuildIndexes() {
    index.assetsById.clear();
    index.assetsByTag.clear();
    index.staffById.clear();
    index.staffByEmail.clear();
    index.staffByCode.clear();
    index.assetsByStaffId.clear();

    for (const a of Array.isArray(state.assets) ? state.assets : []) {
      if (!a || a.deletedAt) continue;
      const aid = String(a.id || '').trim();
      if (aid) index.assetsById.set(aid.toLowerCase(), a);
      const tag = String(a.tag || '').trim();
      if (tag) {
        if (!index.assetsByTag.has(tag)) index.assetsByTag.set(tag, []);
        index.assetsByTag.get(tag).push(a);
      }
      const sid = String(a.staffId || '').trim().toLowerCase();
      if (sid) {
        if (!index.assetsByStaffId.has(sid)) index.assetsByStaffId.set(sid, []);
        index.assetsByStaffId.get(sid).push(a);
      }
    }

    for (const s of Array.isArray(state.staff) ? state.staff : []) {
      if (!s) continue;
      const sid = String(s.staffId || s.id || '').trim().toLowerCase();
      if (sid) index.staffById.set(sid, s);
      const em = String(s.email || '').trim().toLowerCase();
      if (em) index.staffByEmail.set(em, s);
      const code = String(s.staffCode || s.employeeIdCode || '').trim().toLowerCase();
      if (code && !index.staffByCode.has(code)) index.staffByCode.set(code, s);
    }
  }

  function upsertAssetInCache(assetObj) {
    if (!assetObj || typeof assetObj !== 'object' || Array.isArray(assetObj)) return false;
    const aid = String(assetObj.id || '').trim().toLowerCase();
    if (!aid) return false;
    const idx = state.assets.findIndex((a) => String(a?.id || '').trim().toLowerCase() === aid);
    if (assetObj.deletedAt) {
      if (idx !== -1) {
        state.assets.splice(idx, 1);
        return true;
      }
      return false;
    }
    if (idx !== -1) state.assets[idx] = assetObj;
    else state.assets.push(assetObj);
    return true;
  }

  function upsertStaffInCache(staffObj) {
    if (!staffObj || typeof staffObj !== 'object' || Array.isArray(staffObj)) return false;
    const sid = String(staffObj.staffId || staffObj.id || '').trim().toLowerCase();
    if (!sid) return false;
    const idx = state.staff.findIndex((s) => String(s?.staffId || s?.id || '').trim().toLowerCase() === sid);
    if (idx !== -1) state.staff[idx] = staffObj;
    else state.staff.push(staffObj);
    return true;
  }

  function pruneSelectedIds() {
    if (state.selectedIds.size === 0) return;
    let changed = false;
    for (const selId of [...state.selectedIds]) {
      const low = String(selId).toLowerCase();
      if (!index.assetsById.has(low) && !index.assetsByTag.has(selId)) {
        state.selectedIds.delete(selId);
        changed = true;
      }
    }
    if (changed) renderBulkBar();
  }

  function refreshHostViews() {
    try { if (typeof window.loadAllData === 'function') window.loadAllData(true); } catch (_) {}
    try { if (typeof window.refreshAssetMaster === 'function') window.refreshAssetMaster(); } catch (_) {}
    try { if (typeof window.loadStaffDirectoryData === 'function') window.loadStaffDirectoryData(true); } catch (_) {}
    try { if (typeof window.fetchAndRenderStaffDirectory === 'function') window.fetchAndRenderStaffDirectory(); } catch (_) {}
    try { if (typeof window.renderHistoryLogs === 'function') window.renderHistoryLogs(true); } catch (_) {}
  }

  function copyText(text, flashEl) {
    const clean = String(text ?? '').trim();
    if (!clean) return;
    const done = () => {
      toast(`Copied: ${clean}`, 'success');
      if (flashEl) {
        flashEl.classList.add('itam-ops-copied-flash');
        setTimeout(() => flashEl.classList.remove('itam-ops-copied-flash'), 700);
      }
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(clean).then(done).catch(() => fallbackCopy(clean, done));
    } else {
      fallbackCopy(clean, done);
    }
  }

  function fallbackCopy(text, cb) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (_) {}
    ta.remove();
    cb();
  }

  function extractRowUuid(tr, dataAttr) {
    const direct = dataAttr ? tr.getAttribute(dataAttr) : null;
    if (direct && UUID_RE.test(direct)) return direct.match(UUID_RE)[0].toLowerCase();
    const trClick = tr.getAttribute('onclick') || '';
    const trMatch = trClick.match(UUID_RE);
    if (trMatch) return trMatch[0].toLowerCase();
    const els = tr.querySelectorAll('[onclick], [data-asset-id], [data-staff-id]');
    for (const el of els) {
      if (el.classList?.contains('itam-ops-row-chk')) continue;
      const attrVal = (dataAttr && el.getAttribute(dataAttr)) || el.getAttribute('onclick') || '';
      const m = attrVal.match(UUID_RE);
      if (m) return m[0].toLowerCase();
    }
    return '';
  }

  function getCellCleanText(td) {
    if (!td) return '';
    let out = '';
    for (const node of td.childNodes) {
      if (node.nodeType === 1 && node.classList?.contains('itam-ops-copy-btn')) continue;
      out += node.textContent || '';
    }
    return out.trim();
  }

  function findMainInventoryTable() {
    const view = document.getElementById('viewAssetMaster');
    if (!view) return null;
    const tables = view.querySelectorAll('table');
    for (const tbl of tables) {
      if (tbl.closest('#sectionInventoryReport, #sectionCapex, #sectionHistory')) continue;
      if (tbl.querySelector('tbody')) return tbl;
    }
    return null;
  }

  function isInventoryTableVisible() {
    const view = document.getElementById('viewAssetMaster');
    if (!view || !isVisibleEl(view)) return false;
    const tbl = findMainInventoryTable();
    return Boolean(tbl && isVisibleEl(tbl));
  }

  function getSelectedAssets() {
    const out = [];
    for (const selId of state.selectedIds) {
      const byId = index.assetsById.get(String(selId).toLowerCase());
      if (byId) {
        out.push(byId);
      } else {
        const byTag = index.assetsByTag.get(selId);
        if (byTag && byTag[0]) out.push(byTag[0]);
      }
    }
    return out;
  }

  function syncBulkBarVisibility() {
    const bar = document.getElementById('itam-ops-bulk-bar');
    if (!bar) return;
    const shouldShow = state.selectedIds.size > 0 && isInventoryTableVisible() && !hasAnyOpenModal();
    bar.style.display = shouldShow ? 'inline-flex' : 'none';
  }

  function renderBulkBar() {
    let bar = document.getElementById('itam-ops-bulk-bar');
    const count = state.selectedIds.size;
    if (count === 0) {
      if (bar) bar.remove();
      return;
    }
    mountOpsStyles();
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'itam-ops-bulk-bar';
      bar.className = 'itam-ops-bulk-bar';
      document.body.appendChild(bar);
    }
    bar.innerHTML = `
      <span><strong>${count}</strong> selected</span>
      <button type="button" id="itam-ops-bulk-clear" style="background:rgba(255,255,255,0.16);color:#fff;">Clear</button>
      <button type="button" id="itam-ops-bulk-receipt" style="background:#0f766e;color:#fff;">Handover Receipt</button>
      <button type="button" id="itam-ops-bulk-edit" style="background:#2563eb;color:#fff;">Bulk Edit</button>`;
    bar.querySelector('#itam-ops-bulk-clear')?.addEventListener('click', () => {
      state.selectedIds.clear();
      syncTableCheckboxes();
      renderBulkBar();
    });
    bar.querySelector('#itam-ops-bulk-receipt')?.addEventListener('click', () => {
      const items = getSelectedAssets();
      if (items.length > 0) openReceiptModal({ mode: 'handover', assets: items });
    });
    bar.querySelector('#itam-ops-bulk-edit')?.addEventListener('click', () => {
      const items = getSelectedAssets();
      if (items.length > 0) openBulkEditModal(items);
    });
    syncBulkBarVisibility();
  }

  function syncTableCheckboxes() {
    const tbl = findMainInventoryTable();
    if (!tbl) return;
    const rowChks = tbl.querySelectorAll('input.itam-ops-row-chk');
    let checked = 0;
    rowChks.forEach((chk) => {
      const isSel = state.selectedIds.has(chk.dataset.assetId || '');
      chk.checked = isSel;
      if (isSel) checked += 1;
    });
    const selAll = tbl.querySelector('input.itam-ops-sel-all');
    if (selAll) {
      selAll.checked = rowChks.length > 0 && checked === rowChks.length;
      selAll.indeterminate = checked > 0 && checked < rowChks.length;
    }
  }

  function resolveRowAsset(tr, cols, claimedIds) {
    // 1. Exact UUID from row/cell onclick or data-asset-id
    const rowUid = extractRowUuid(tr, 'data-asset-id');
    if (rowUid && index.assetsById.has(rowUid)) {
      return index.assetsById.get(rowUid);
    }

    // 2. Match via Tag column (ignoring injected Copy button), disambiguating duplicate tags
    const tds = Array.from(tr.children).filter((td) => !td.classList.contains('itam-ops-chk-td'));
    const readCol = (idx) => (idx >= 0 && tds[idx] ? getCellCleanText(tds[idx]) : '');

    let candidates = null;
    if (cols.tag >= 0 && tds[cols.tag]) {
      const tagEl = tds[cols.tag].querySelector('button:not(.itam-ops-copy-btn), a');
      const tagTxt = (tagEl ? tagEl.textContent : getCellCleanText(tds[cols.tag])).trim();
      if (tagTxt && index.assetsByTag.has(tagTxt)) {
        candidates = index.assetsByTag.get(tagTxt);
      }
    }
    if (!candidates) {
      for (const td of tds) {
        const primary = td.querySelector('button:not(.itam-ops-copy-btn), a');
        const txt = (primary ? primary.textContent : getCellCleanText(td)).trim();
        if (!txt) continue;
        if (index.assetsById.has(txt.toLowerCase())) return index.assetsById.get(txt.toLowerCase());
        if (index.assetsByTag.has(txt)) {
          candidates = index.assetsByTag.get(txt);
          break;
        }
      }
    }
    if (!candidates || candidates.length === 0) return null;
    if (candidates.length === 1) return candidates[0];

    // Disambiguate duplicate tags (e.g. SRD 205, SRD-204) using Serial, Model, Site, Status & unclaimed preference
    const rowSerial = readCol(cols.serial).toLowerCase();
    const rowModel = readCol(cols.model).toLowerCase();
    const rowSite = readCol(cols.site).toLowerCase();
    const rowStatus = readCol(cols.status).toLowerCase();
    const rowFull = tds.map((td) => getCellCleanText(td).toLowerCase()).join(' ');

    let best = candidates[0];
    let bestScore = -1;
    for (const cand of candidates) {
      let score = 0;
      const cid = String(cand.id || '');
      if (claimedIds && !claimedIds.has(cid)) score += 3;
      const cSer = String(cand.serial || '').trim().toLowerCase();
      if (cSer && rowSerial && cSer === rowSerial) score += 10;
      else if (cSer && rowFull.includes(cSer)) score += 6;
      const cModel = String(cand.model || '').trim().toLowerCase();
      if (cModel && rowModel && rowModel.includes(cModel)) score += 4;
      const cSite = String(cand.site || '').trim().toLowerCase();
      if (cSite && rowSite && rowSite.includes(cSite)) score += 2;
      const cStatus = String(cand.status || '').trim().toLowerCase();
      if (cStatus && rowStatus && rowStatus.includes(cStatus)) score += 2;
      if (score > bestScore) {
        bestScore = score;
        best = cand;
      }
    }
    return best;
  }

  function removeLegacyEventDateBar() {
    document.getElementById('itam-ops-event-bar')?.remove();
  }

  function findSortSelectInAssetMaster() {
    const view = document.getElementById('viewAssetMaster');
    if (!view) return null;
    const selects = Array.from(view.querySelectorAll('select'));
    for (const sel of selects) {
      const opts = Array.from(sel.options || []).map((o) => `${o.value} ${o.textContent}`.toLowerCase());
      if (opts.some((t) => t.includes('asset tag') || t.includes('tag id') || t.includes('serial'))) {
        return sel;
      }
    }
    return null;
  }

  function patchNativeEventDateSort() {
    if (typeof window.sortFilteredInventory === 'function' && !window.sortFilteredInventory.__itamEventSortPatched) {
      const origSortFilteredInventory = window.sortFilteredInventory;
      const wrappedSort = function (filtered, field, direction) {
        if (field === 'event_date' || field === 'eventDate') {
          if (!Array.isArray(filtered) || filtered.length < 2) return;
          const dir = direction === 'asc' ? 1 : -1;
          const keyCache = new Map();
          const getKey = (asset) => {
            if (!keyCache.has(asset)) keyCache.set(asset, getAssetEventDateKey(asset));
            return keyCache.get(asset);
          };
          filtered.sort((a, b) => {
            const keyA = getKey(a);
            const keyB = getKey(b);
            // Empty/missing dates always sort last in either direction
            if (!keyA && !keyB) return 0;
            if (!keyA) return 1;
            if (!keyB) return -1;
            if (keyA !== keyB) return keyA.localeCompare(keyB) * dir;
            return String(a?.tag || '').localeCompare(String(b?.tag || ''), undefined, { numeric: true, sensitivity: 'base' });
          });
          return;
        }
        return origSortFilteredInventory.call(this, filtered, field, direction);
      };
      wrappedSort.__itamEventSortPatched = true;
      window.sortFilteredInventory = wrappedSort;
    }

    if (typeof window.onSortFieldChange === 'function' && !window.onSortFieldChange.__itamEventSortPatched) {
      const origOnSortFieldChange = window.onSortFieldChange;
      const wrappedChange = function (field) {
        return origOnSortFieldChange.call(this, field);
      };
      wrappedChange.__itamEventSortPatched = true;
      window.onSortFieldChange = wrappedChange;
    }
  }

  function wireExistingSortEventDate() {
    patchNativeEventDateSort();
    const sortSel = findSortSelectInAssetMaster();
    if (!sortSel) return;

    let opt = Array.from(sortSel.options || []).find((o) => o.value === 'event_date');
    if (!opt) {
      opt = document.createElement('option');
      opt.value = 'event_date';
      opt.textContent = 'Event Date';
      sortSel.appendChild(opt);
    }
  }

  function enhanceInventoryTable() {
    const tbl = findMainInventoryTable();
    if (!tbl || state.assets.length === 0) return;
    tbl.classList.add('itam-ops-has-chk');

    const headRow = tbl.querySelector('thead tr');
    if (headRow && !headRow.querySelector('.itam-ops-chk-th')) {
      const th = document.createElement('th');
      th.className = 'itam-ops-chk-th px-2 py-2 text-center';
      th.style.width = '34px';
      th.innerHTML = '<input type="checkbox" class="itam-ops-sel-all" title="Select all visible rows" />';
      headRow.insertBefore(th, headRow.firstChild);
      th.querySelector('input')?.addEventListener('change', (ev) => {
        const check = ev.target.checked;
        tbl.querySelectorAll('input.itam-ops-row-chk').forEach((c) => {
          const aid = c.dataset.assetId;
          if (!aid) return;
          if (check) state.selectedIds.add(aid);
          else state.selectedIds.delete(aid);
          c.checked = check;
        });
        renderBulkBar();
      });
    }

    // Map logical column indices (excluding our prepended checkbox header)
    const rawHeaders = headRow
      ? Array.from(headRow.children)
          .filter((h) => !h.classList.contains('itam-ops-chk-th'))
          .map((h) => h.textContent.trim().toLowerCase())
      : [];
    const cols = {
      tag: rawHeaders.findIndex((h) => h.includes('tag')),
      serial: rawHeaders.findIndex((h) => h.includes('serial')),
      email: rawHeaders.findIndex((h) => h.includes('email')),
      model: rawHeaders.findIndex((h) => h.includes('model') || h.includes('device') || h.includes('description')),
      site: rawHeaders.findIndex((h) => h.includes('site')),
      status: rawHeaders.findIndex((h) => h.includes('status')),
    };

    const claimedIds = new Set();
    const rows = tbl.querySelectorAll('tbody tr');
    rows.forEach((tr) => {
      // Guard colspan / empty-state / loading rows so they don't shift off-grid
      const colspanTd = tr.querySelector('td[colspan]');
      if (colspanTd) {
        if (!tr.dataset.itamColspanAdjusted) {
          tr.dataset.itamColspanAdjusted = '1';
          const cur = Number(colspanTd.getAttribute('colspan')) || 1;
          colspanTd.setAttribute('colspan', String(cur + 1));
        }
        return;
      }

      const asset = resolveRowAsset(tr, cols, claimedIds);
      if (asset?.id) claimedIds.add(String(asset.id));

      let chkTd = tr.querySelector('.itam-ops-chk-td');
      if (!chkTd) {
        chkTd = document.createElement('td');
        chkTd.className = 'itam-ops-chk-td px-2 py-2 text-center';
        tr.insertBefore(chkTd, tr.firstChild);
      }

      if (asset) {
        const aid = String(asset.id || asset.tag);
        let chk = chkTd.querySelector('input.itam-ops-row-chk');
        if (!chk) {
          chk = document.createElement('input');
          chk.type = 'checkbox';
          chk.className = 'itam-ops-row-chk';
          chk.addEventListener('change', (ev) => {
            const targetId = ev.target.dataset.assetId;
            if (!targetId) return;
            if (ev.target.checked) state.selectedIds.add(targetId);
            else state.selectedIds.delete(targetId);
            syncTableCheckboxes();
            renderBulkBar();
          });
          chkTd.replaceChildren(chk);
        }
        chk.dataset.assetId = aid;
        chk.checked = state.selectedIds.has(aid);
      } else {
        chkTd.replaceChildren();
      }

      const dataTds = Array.from(tr.children).filter((td) => !td.classList.contains('itam-ops-chk-td'));
      if (cols.tag >= 0 && dataTds[cols.tag] && asset?.tag) {
        let cBtn = dataTds[cols.tag].querySelector('.itam-ops-copy-btn');
        if (!cBtn) {
          cBtn = document.createElement('button');
          cBtn.type = 'button';
          cBtn.className = 'itam-ops-copy-btn';
          cBtn.textContent = 'Copy';
          cBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            copyText(cBtn.dataset.copyVal || '', dataTds[cols.tag]);
          });
          dataTds[cols.tag].appendChild(cBtn);
        }
        cBtn.dataset.copyVal = asset.tag;
        cBtn.title = `Copy ${asset.tag}`;
      }

      for (const idx of [cols.serial, cols.email]) {
        const cell = idx >= 0 ? dataTds[idx] : null;
        if (!cell || cell.dataset.itamCopyBound) continue;
        const val = getCellCleanText(cell);
        if (!val || val === '-' || val === '—' || cell.querySelector('button, a')) continue;
        cell.dataset.itamCopyBound = '1';
        cell.classList.add('itam-ops-copyable');
        cell.title = `Click to copy "${val}"`;
        cell.addEventListener('click', (e) => {
          e.stopPropagation();
          const curVal = getCellCleanText(cell);
          if (curVal && curVal !== '-' && curVal !== '—') copyText(curVal, cell);
        });
      }
    });
    wireExistingSortEventDate();
    syncTableCheckboxes();
  }

  function resolveStaffRow(tr, emailIdx) {
    // 1. Exact UUID from row/button onclick or data-staff-id
    const rowUid = extractRowUuid(tr, 'data-staff-id');
    if (rowUid && index.staffById.has(rowUid)) {
      return index.staffById.get(rowUid);
    }

    const cells = Array.from(tr.children);
    // 2. Exact email cell match
    if (emailIdx >= 0 && cells[emailIdx]) {
      const em = cells[emailIdx].textContent.trim().toLowerCase();
      if (em && index.staffByEmail.has(em)) return index.staffByEmail.get(em);
    }

    // 3. Exact email token or exact cell text match against staffCode (never substring includes!)
    for (const td of cells) {
      const txt = td.textContent.trim().toLowerCase();
      if (!txt) continue;
      if (index.staffByEmail.has(txt)) return index.staffByEmail.get(txt);
      if (index.staffByCode.has(txt)) return index.staffByCode.get(txt);
      const emMatch = txt.match(/[^\s@]+@[^\s@]+\.[^\s@]+/);
      if (emMatch && index.staffByEmail.has(emMatch[0])) return index.staffByEmail.get(emMatch[0]);
    }
    return null;
  }

  function enhanceStaffTable() {
    const tbody = document.getElementById('tblSectionStaffBody');
    if (!tbody) return;
    const tbl = tbody.closest('table');
    const headers = tbl ? Array.from(tbl.querySelectorAll('thead th')).map((h) => h.textContent.trim().toLowerCase()) : [];
    const emailIdx = headers.findIndex((h) => h.includes('email'));

    tbody.querySelectorAll('tr').forEach((tr) => {
      if (tr.querySelector('td[colspan]')) return;
      const cells = Array.from(tr.children);
      if (emailIdx >= 0 && cells[emailIdx] && !cells[emailIdx].dataset.itamCopyBound) {
        const val = cells[emailIdx].textContent.trim();
        if (val && val.includes('@')) {
          cells[emailIdx].dataset.itamCopyBound = '1';
          cells[emailIdx].classList.add('itam-ops-copyable');
          cells[emailIdx].title = `Click to copy "${val}"`;
          cells[emailIdx].addEventListener('click', (e) => {
            e.stopPropagation();
            const cur = cells[emailIdx].textContent.trim();
            if (cur && cur.includes('@')) copyText(cur, cells[emailIdx]);
          });
        }
      }

      const staff = resolveStaffRow(tr, emailIdx);
      const lastTd = cells[cells.length - 1];
      if (!staff || !lastTd) {
        tr.querySelector('.itam-ops-return-btn')?.remove();
        tr.querySelector('.itam-ops-swap-btn')?.remove();
        return;
      }

      const sid = String(staff.staffId || staff.id).toLowerCase();
      const held = index.assetsByStaffId.get(sid) || [];

      if (held.length === 0) {
        tr.querySelector('.itam-ops-return-btn')?.remove();
        tr.querySelector('.itam-ops-swap-btn')?.remove();
        return;
      }

      let retBtn = tr.querySelector('.itam-ops-return-btn');
      if (!retBtn) {
        retBtn = document.createElement('button');
        retBtn.type = 'button';
        retBtn.className = 'itam-ops-return-btn px-2 py-1 ml-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-md text-[11px] font-semibold cursor-pointer';
        retBtn.title = '1-Click Offboarding Return Flow';
        retBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const curSid = retBtn.dataset.staffId;
          const curStaff = index.staffById.get(curSid);
          const curHeld = index.assetsByStaffId.get(curSid) || [];
          if (curStaff && curHeld.length > 0) openOffboardingReturnModal(curStaff, curHeld);
        });
        lastTd.appendChild(retBtn);
      }
      retBtn.dataset.staffId = sid;
      const retLabel = `Return (${held.length})`;
      if (retBtn.textContent !== retLabel) retBtn.textContent = retLabel;

      const isActiveStaff = String(staff.status || 'Active') === 'Active';
      let swapBtn = tr.querySelector('.itam-ops-swap-btn');
      if (isActiveStaff) {
        if (!swapBtn) {
          swapBtn = document.createElement('button');
          swapBtn.type = 'button';
          swapBtn.className = 'itam-ops-swap-btn px-2 py-1 ml-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-md text-[11px] font-semibold cursor-pointer';
          swapBtn.textContent = 'Swap';
          swapBtn.title = '1-Step Asset Swap / Loaner';
          swapBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const curSid = swapBtn.dataset.staffId;
            const curStaff = index.staffById.get(curSid);
            const curHeld = index.assetsByStaffId.get(curSid) || [];
            if (curStaff && curHeld.length > 0) {
              openAssetSwapModal({ staff: curStaff, oldAsset: curHeld[0], staffAssets: curHeld });
            }
          });
          lastTd.appendChild(swapBtn);
        }
        swapBtn.dataset.staffId = sid;
      } else if (swapBtn) {
        swapBtn.remove();
      }
    });
  }

  function injectStaffAllocationAuditButton() {
    const view = document.getElementById('viewStaffDirectory');
    if (!view) return;

    // Deduplicate: if a legacy Multi-Asset Users button already exists in Staff Directory,
    // upgrade it to open Allocation Audit (which includes Multi-Device Holders + Department Mismatch)
    // instead of rendering two overlapping audit buttons side-by-side.
    const legacyMultiBtn = Array.from(view.querySelectorAll('button')).find((b) => {
      if (b.id === 'itam-ops-alloc-audit-btn') return false;
      const oc = b.getAttribute('onclick') || '';
      const txt = b.textContent || '';
      return /multi[\s_-]*asset/i.test(oc) || /multi[\s-]*(asset|device)\s*user/i.test(txt);
    });

    if (legacyMultiBtn) {
      if (!legacyMultiBtn.dataset.itamAllocAuditMerged) {
        legacyMultiBtn.dataset.itamAllocAuditMerged = '1';
        legacyMultiBtn.title = 'Allocation Audit — Multi-Device Holders & Department Mismatch';
        legacyMultiBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          openAllocationAuditModal();
        }, true);
      }
      document.getElementById('itam-ops-alloc-audit-btn')?.remove();
      return;
    }

    if (document.getElementById('itam-ops-alloc-audit-btn')) return;
    const targetBtn = Array.from(view.querySelectorAll('button')).find((b) =>
      /add\s+staff|export|refresh|sync|history/i.test(b.textContent || '')
    );
    const host = targetBtn?.parentElement;
    if (!host) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'itam-ops-alloc-audit-btn';
    btn.className = 'px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition active:scale-95 cursor-pointer whitespace-nowrap';
    btn.textContent = 'Allocation Audit';
    btn.title = 'Detect multi-device holders and department device-to-headcount mismatches';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openAllocationAuditModal();
    });
    host.appendChild(btn);
  }

  function injectMonthlyReportButton() {
    const section = document.getElementById('sectionInventoryReport');
    if (!section || document.getElementById('itam-ops-monthly-report-btn')) return;
    const exportBtn = Array.from(section.querySelectorAll('button')).find((b) =>
      /export.*csv/i.test(b.textContent || '')
    );
    const host = exportBtn?.parentElement;
    if (!host) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'itam-ops-monthly-report-btn';
    btn.className = 'px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition active:scale-95 cursor-pointer whitespace-nowrap';
    btn.textContent = 'Monthly Report';
    btn.title = 'Generate 1-click Monthly Close Report (CSV & Print PDF)';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openMonthlyCloseReportModal();
    });
    host.insertBefore(btn, exportBtn);
  }

  function mountModalBackdrop(backdrop) {
    mountOpsStyles();
    document.querySelectorAll('.itam-ops-modal-backdrop').forEach((el) => el.remove());
    document.body.appendChild(backdrop);
    syncBulkBarVisibility();
    return () => {
      backdrop.remove();
      syncBulkBarVisibility();
    };
  }

  function openBulkEditModal(selectedAssets) {
    const list = (Array.isArray(selectedAssets) ? selectedAssets : []).filter(Boolean);
    if (list.length === 0) return;
    const backdrop = document.createElement('div');
    backdrop.className = 'itam-ops-modal-backdrop';
    const siteOpts = (state.settings?.sites || []).map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
    const locList = (state.settings?.locations || []).map((l) => `<option value="${esc(l)}">`).join('');
    const statusOpts = VALID_STATUSES.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
    const todayIso = new Date().toISOString().slice(0, 10);

    backdrop.innerHTML = `
      <div class="itam-ops-modal-card">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
          <strong style="font-size:15px;">Bulk Edit ${list.length} Asset(s)</strong>
          <button type="button" class="itam-ops-close-x" style="border:0;background:transparent;font-size:20px;cursor:pointer;color:#64748b;">&times;</button>
        </div>
        <div style="font-size:11px;color:#64748b;margin-bottom:12px;">Only fields you opt into will change. Asset Tags and Serial Numbers are never modified. Saved atomically in 1 revision.</div>
        <div style="display:grid;gap:10px;font-size:12px;">
          <label style="display:grid;gap:4px;"><span>Site</span>
            <select id="be-site" style="padding:7px;border:1px solid #cbd5e1;border-radius:8px;"><option value="">— No change —</option>${siteOpts}</select>
          </label>
          <label style="display:grid;gap:4px;"><span>Location (leave blank for no change)</span>
            <input id="be-location" list="be-loc-list" placeholder="No change" style="padding:7px;border:1px solid #cbd5e1;border-radius:8px;" />
            <datalist id="be-loc-list">${locList}</datalist>
          </label>
          <label style="display:grid;gap:4px;"><span>Status</span>
            <select id="be-status" style="padding:7px;border:1px solid #cbd5e1;border-radius:8px;"><option value="">— No change —</option>${statusOpts}</select>
          </label>
          <label style="display:flex;align-items:center;gap:6px;font-size:12px;">
            <input type="checkbox" id="be-unassign" />
            <span>Unassign current holder if changing status away from Checked out</span>
          </label>
          <div style="display:grid;gap:4px;"><span>Last Device Health Check Date</span>
            <div style="display:flex;gap:6px;">
              <input id="be-health-date" type="date" style="flex:1;padding:7px;border:1px solid #cbd5e1;border-radius:8px;" />
              <button type="button" id="be-today" style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-weight:600;cursor:pointer;">Today</button>
            </div>
          </div>
          <label style="display:grid;gap:4px;"><span>Verify Required</span>
            <select id="be-verify" style="padding:7px;border:1px solid #cbd5e1;border-radius:8px;">
              <option value="__none__">— No change —</option>
              <option value="Yes">Set: Yes</option>
              <option value="">Clear (Verified)</option>
            </select>
          </label>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;">
          <button type="button" class="itam-ops-cancel" style="padding:8px 14px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-weight:600;cursor:pointer;">Cancel</button>
          <button type="button" id="be-apply" style="padding:8px 14px;border:0;border-radius:8px;background:#2563eb;color:#fff;font-weight:700;cursor:pointer;">Apply to ${list.length} Asset(s)</button>
        </div>
      </div>`;

    const close = mountModalBackdrop(backdrop);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
    backdrop.querySelector('.itam-ops-close-x')?.addEventListener('click', close);
    backdrop.querySelector('.itam-ops-cancel')?.addEventListener('click', close);
    backdrop.querySelector('#be-today')?.addEventListener('click', () => {
      const inp = backdrop.querySelector('#be-health-date');
      if (inp) inp.value = todayIso;
    });
    backdrop.querySelector('#be-apply')?.addEventListener('click', () => {
      const updates = {};
      const site = backdrop.querySelector('#be-site')?.value;
      const loc = backdrop.querySelector('#be-location')?.value.trim();
      const status = backdrop.querySelector('#be-status')?.value;
      const hDate = backdrop.querySelector('#be-health-date')?.value;
      const verify = backdrop.querySelector('#be-verify')?.value;
      if (site) updates.site = site;
      if (loc) updates.location = loc;
      if (status) updates.status = status;
      if (hDate) updates.lastDeviceHealthCheckDate = hDate;
      if (verify !== '__none__') updates.verifyRequired = verify;

      if (Object.keys(updates).length === 0) {
        toast('Select at least one field to update.', 'info');
        return;
      }
      const btn = backdrop.querySelector('#be-apply');
      btn.disabled = true;
      btn.textContent = 'Applying...';
      window.google.script.run
        .withSuccessHandler((res) => {
          close();
          toast(`Updated ${res?.updatedCount ?? 0} asset(s)${res?.skipped?.length ? ` (${res.skipped.length} skipped)` : ''}.`, (res?.updatedCount ?? 0) > 0 ? 'success' : 'info');
          state.selectedIds.clear();
          renderBulkBar();
          refreshHostViews();
        })
        .withFailureHandler((err) => {
          btn.disabled = false;
          btn.textContent = `Apply to ${list.length} Asset(s)`;
          toast('Bulk edit failed: ' + (err?.message || 'Unknown error'), 'error');
        })
        .bulkUpdateAssets({
          ids: list.map((a) => String(a.id || a.tag)),
          updates,
          unassignIfNeeded: Boolean(backdrop.querySelector('#be-unassign')?.checked),
        });
    });
  }

  function openOffboardingReturnModal(staff, heldAssets) {
    const heldList = (Array.isArray(heldAssets) ? heldAssets : []).filter(Boolean);
    if (!staff || heldList.length === 0) return;
    const backdrop = document.createElement('div');
    backdrop.className = 'itam-ops-modal-backdrop';
    const sid = String(staff.staffId || staff.id);
    const sName = staff.fullName || staff.name || '';
    const rowsHtml = heldList.map((a) => `
      <tr style="border-bottom:1px solid #f1f5f9;">
        <td style="padding:6px 8px;"><input type="checkbox" class="ob-chk" data-asset-id="${esc(a.id)}" checked /></td>
        <td style="padding:6px 8px;font-weight:700;font-family:var(--font-mono);font-size:12px;">${esc(a.tag)}</td>
        <td style="padding:6px 8px;font-size:12px;">${esc(a.model || '')}</td>
        <td style="padding:6px 8px;">
          <select class="ob-status" data-asset-id="${esc(a.id)}" style="padding:4px 6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;">
            ${RETURN_STATUSES.map((st) => `<option value="${esc(st)}">${esc(st)}</option>`).join('')}
          </select>
        </td>
      </tr>`).join('');

    backdrop.innerHTML = `
      <div class="itam-ops-modal-card">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
          <strong style="font-size:15px;">Offboarding Return — ${esc(sName)}</strong>
          <button type="button" class="itam-ops-close-x" style="border:0;background:transparent;font-size:20px;cursor:pointer;color:#64748b;">&times;</button>
        </div>
        <div style="font-size:12px;color:#475569;margin-bottom:10px;">${esc(staff.email || '')} · ${heldList.length} active device(s) · Processed atomically in 1 revision</div>
        <div style="max-height:240px;overflow:auto;border:1px solid #e2e8f0;border-radius:10px;margin-bottom:12px;">
          <table style="width:100%;border-collapse:collapse;text-align:left;">
            <thead style="background:#f8fafc;font-size:11px;color:#475569;"><tr><th style="padding:6px 8px;"></th><th style="padding:6px 8px;">Tag</th><th style="padding:6px 8px;">Model</th><th style="padding:6px 8px;">Return Status</th></tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
        <label style="display:grid;gap:4px;font-size:12px;margin-bottom:10px;"><span>Shared Return Note</span>
          <input id="ob-note" placeholder="e.g. Charger + laptop returned in good condition" style="padding:7px;border:1px solid #cbd5e1;border-radius:8px;" />
        </label>
        <label style="display:flex;align-items:center;gap:6px;font-size:12px;margin-bottom:14px;">
          <input type="checkbox" id="ob-offboard" />
          <span>Also mark staff as Offboarded (only if all devices are returned)</span>
        </label>
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;">
          <button type="button" id="ob-receipt" style="padding:8px 12px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-size:12px;font-weight:600;cursor:pointer;">Copy / Print Return Receipt</button>
          <div style="display:flex;gap:8px;">
            <button type="button" class="itam-ops-cancel" style="padding:8px 14px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-size:12px;font-weight:600;cursor:pointer;">Cancel</button>
            <button type="button" id="ob-submit" style="padding:8px 14px;border:0;border-radius:8px;background:#b45309;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">Return ${heldList.length} Device(s)</button>
          </div>
        </div>
      </div>`;

    const close = mountModalBackdrop(backdrop);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
    backdrop.querySelector('.itam-ops-close-x')?.addEventListener('click', close);
    backdrop.querySelector('.itam-ops-cancel')?.addEventListener('click', close);

    const gatherSelected = () => {
      const chks = Array.from(backdrop.querySelectorAll('.ob-chk')).filter((c) => c.checked);
      return chks.map((c) => {
        const aid = c.dataset.assetId;
        const stSel = backdrop.querySelector(`.ob-status[data-asset-id="${aid}"]`);
        const asset = heldList.find((a) => String(a.id) === String(aid));
        return { assetId: aid, targetStatus: stSel?.value || 'Available', asset };
      });
    };

    backdrop.querySelector('#ob-receipt')?.addEventListener('click', () => {
      const sel = gatherSelected();
      openReceiptModal({
        mode: 'return',
        staffName: sName,
        staffEmail: staff.email || '',
        notes: backdrop.querySelector('#ob-note')?.value || '',
        assets: sel.filter((x) => x.asset).map((x) => ({ ...x.asset, status: x.targetStatus })),
      });
    });

    backdrop.querySelector('#ob-submit')?.addEventListener('click', () => {
      const sel = gatherSelected();
      if (sel.length === 0) {
        toast('Select at least one device to return.', 'info');
        return;
      }
      const btn = backdrop.querySelector('#ob-submit');
      btn.disabled = true;
      btn.textContent = 'Returning...';
      const returnNote = backdrop.querySelector('#ob-note')?.value || '';
      window.google.script.run
        .withSuccessHandler((res) => {
          close();
          toast(`Returned ${res?.returnedCount ?? 0} device(s)${res?.staffOffboarded ? ' & offboarded staff' : ''}.`, 'success');
          if (res?.offboardWarning) toast(res.offboardWarning, 'info');
          refreshHostViews();
        })
        .withFailureHandler((err) => {
          btn.disabled = false;
          btn.textContent = `Return ${sel.length} Device(s)`;
          toast('Return failed: ' + (err?.message || 'Unknown error'), 'error');
        })
        .bulkReturnStaffAssets({
          staffId: sid,
          returns: sel.map((x) => ({ assetId: x.assetId, targetStatus: x.targetStatus, note: returnNote })),
          returnNote,
          offboardStaff: Boolean(backdrop.querySelector('#ob-offboard')?.checked),
        });
    });
  }

  // --- 1-Step Asset Swap / Loaner Flow ---
  function openAssetSwapModal({ staff, oldAsset, staffAssets } = {}) {
    const resolvedStaff = staff || index.staffById.get(String(oldAsset?.staffId || '').toLowerCase());
    if (!resolvedStaff) {
      toast('Active staff assignee not found for this device.', 'error');
      return;
    }
    const sid = String(resolvedStaff.staffId || resolvedStaff.id);
    const held = Array.isArray(staffAssets) && staffAssets.length
      ? staffAssets.filter(Boolean)
      : (index.assetsByStaffId.get(sid.toLowerCase()) || []);
    if (held.length === 0) {
      toast('This staff member currently holds no active devices.', 'info');
      return;
    }
    const initialOld = oldAsset || held[0];
    const availablePool = (Array.isArray(state.assets) ? state.assets : []).filter(
      (a) => a && !a.deletedAt && !a.staffId && String(a.status || '') === 'Available' && String(a.id) !== String(initialOld.id)
    );
    const sName = resolvedStaff.fullName || resolvedStaff.name || '';
    const backdrop = document.createElement('div');
    backdrop.className = 'itam-ops-modal-backdrop';

    const sortPoolForOld = (oldDev, query) => {
      const q = String(query || '').trim().toLowerCase();
      const targetSite = String(oldDev?.site || resolvedStaff.site || '').trim().toLowerCase();
      const targetCat = String(oldDev?.category || '').trim().toLowerCase();
      return availablePool
        .filter((a) => String(a.id) !== String(oldDev?.id || ''))
        .filter((a) => !q || `${a.tag} ${a.model} ${a.serial} ${a.site} ${a.category}`.toLowerCase().includes(q))
        .sort((a, b) => {
          const score = (x) =>
            (String(x.site || '').trim().toLowerCase() === targetSite ? 2 : 0) +
            (String(x.category || '').trim().toLowerCase() === targetCat ? 1 : 0);
          return score(b) - score(a) || String(a.tag || '').localeCompare(String(b.tag || ''));
        });
    };

    backdrop.innerHTML = `
      <div class="itam-ops-modal-card">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
          <strong style="font-size:15px;">1-Step Asset Swap / Loaner — ${esc(sName)}</strong>
          <button type="button" class="itam-ops-close-x" style="border:0;background:transparent;font-size:20px;cursor:pointer;color:#64748b;">&times;</button>
        </div>
        <div style="font-size:12px;color:#475569;margin-bottom:12px;">
          ${esc(resolvedStaff.email || '')} · ${esc(resolvedStaff.site || '')} · Unassigns old device, assigns replacement, and cross-links notes atomically in 1 step.
        </div>
        <div style="display:grid;gap:10px;font-size:12px;">
          <label style="display:grid;gap:4px;"><span>Current Device to Return</span>
            <select id="sw-old" style="padding:7px;border:1px solid #cbd5e1;border-radius:8px;">
              ${held.map((a) => `<option value="${esc(a.id)}" ${String(a.id) === String(initialOld.id) ? 'selected' : ''}>${esc(a.tag)} — ${esc(a.model || a.category || '')} (${esc(a.site || '')})</option>`).join('')}
            </select>
          </label>
          <label style="display:grid;gap:4px;"><span>Old Device Target Status</span>
            <select id="sw-old-status" style="padding:7px;border:1px solid #cbd5e1;border-radius:8px;">
              <option value="In repair" selected>In repair (broken / servicing)</option>
              <option value="Available">Available (spare / upgrade return)</option>
              <option value="Broken">Broken (damaged / out of service)</option>
            </select>
          </label>
          <div style="display:grid;gap:4px;">
            <span>Replacement / Loaner Device (${availablePool.length} Available)</span>
            <input id="sw-search" type="search" placeholder="Filter by tag, model, serial, site..." style="padding:7px;border:1px solid #cbd5e1;border-radius:8px;" />
            <select id="sw-new" size="5" style="padding:4px;border:1px solid #cbd5e1;border-radius:8px;font-size:12px;background:#fff;"></select>
          </div>
          <label style="display:grid;gap:4px;"><span>Swap / Loaner Reason &amp; Note (linked to both devices)</span>
            <input id="sw-note" placeholder="e.g. Battery swollen — issued loaner while in repair" style="padding:7px;border:1px solid #cbd5e1;border-radius:8px;" />
          </label>
        </div>
        <div id="sw-footer" style="display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin-top:16px;">
          <button type="button" class="itam-ops-cancel" style="padding:8px 14px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-size:12px;font-weight:600;cursor:pointer;">Cancel</button>
          <button type="button" id="sw-submit" style="padding:8px 15px;border:0;border-radius:8px;background:#4f46e5;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">Swap Devices</button>
        </div>
      </div>`;

    const close = mountModalBackdrop(backdrop);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
    backdrop.querySelector('.itam-ops-close-x')?.addEventListener('click', close);
    backdrop.querySelector('.itam-ops-cancel')?.addEventListener('click', close);

    const oldSel = backdrop.querySelector('#sw-old');
    const searchInput = backdrop.querySelector('#sw-search');
    const newSel = backdrop.querySelector('#sw-new');

    const renderNewOptions = () => {
      const curOld = held.find((a) => String(a.id) === String(oldSel.value)) || held[0];
      const matches = sortPoolForOld(curOld, searchInput.value);
      const prevVal = newSel.value;
      if (matches.length === 0) {
        newSel.innerHTML = '<option value="" disabled>No matching Available devices</option>';
        return;
      }
      newSel.innerHTML = matches.slice(0, 120).map((a, idx) => {
        const selected = prevVal ? String(a.id) === String(prevVal) : idx === 0;
        const label = `${a.tag} — ${a.model || a.category || ''} (${a.site || ''}${a.serial ? ` · S/N ${a.serial}` : ''})`;
        return `<option value="${esc(a.id)}" ${selected ? 'selected' : ''}>${esc(label)}</option>`;
      }).join('');
    };

    oldSel.addEventListener('change', renderNewOptions);
    searchInput.addEventListener('input', renderNewOptions);
    renderNewOptions();

    backdrop.querySelector('#sw-submit')?.addEventListener('click', () => {
      const oldAssetId = oldSel.value;
      const newAssetId = newSel.value;
      const oldTargetStatus = backdrop.querySelector('#sw-old-status')?.value || 'In repair';
      const note = backdrop.querySelector('#sw-note')?.value.trim() || '';
      if (!oldAssetId || !newAssetId) {
        toast('Select both the current device and an Available replacement device.', 'info');
        return;
      }
      const btn = backdrop.querySelector('#sw-submit');
      btn.disabled = true;
      btn.textContent = 'Swapping...';
      window.google.script.run
        .withSuccessHandler((res) => {
          toast(res?.message || 'Devices swapped successfully.', 'success');
          refreshHostViews();
          const newDev = res?.newAsset || availablePool.find((a) => String(a.id) === String(newAssetId));
          const oldDev = res?.oldAsset || held.find((a) => String(a.id) === String(oldAssetId));
          const card = backdrop.querySelector('.itam-ops-modal-card');
          if (card) {
            card.innerHTML = `
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
                <strong style="font-size:15px;color:#065f46;">Swap Completed</strong>
                <button type="button" class="itam-ops-close-x" style="border:0;background:transparent;font-size:20px;cursor:pointer;color:#64748b;">&times;</button>
              </div>
              <p style="font-size:12.5px;color:#334155;margin:0 0 14px;">${esc(res?.message || 'Swap saved.')}</p>
              <div style="display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;">
                <button type="button" id="sw-done-close" style="padding:8px 14px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-size:12px;font-weight:600;cursor:pointer;">Done</button>
                <button type="button" id="sw-open-receipt" style="padding:8px 14px;border:0;border-radius:8px;background:#0f766e;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">Open Handover Receipt</button>
              </div>`;
            card.querySelector('.itam-ops-close-x')?.addEventListener('click', close);
            card.querySelector('#sw-done-close')?.addEventListener('click', close);
            card.querySelector('#sw-open-receipt')?.addEventListener('click', () => {
              close();
              const receiptAssets = [newDev, oldDev].filter(Boolean);
              openReceiptModal({
                mode: 'handover',
                staffName: sName,
                staffEmail: resolvedStaff.email || '',
                notes: `Swap: Returned ${oldDev?.tag || ''} (${oldTargetStatus}), Issued ${newDev?.tag || ''}${note ? ' · ' + note : ''}`,
                assets: receiptAssets,
              });
            });
          } else {
            close();
          }
        })
        .withFailureHandler((err) => {
          btn.disabled = false;
          btn.textContent = 'Swap Devices';
          toast('Swap failed: ' + (err?.message || 'Unknown error'), 'error');
        })
        .swapStaffAsset({
          staffId: sid,
          oldAssetId,
          newAssetId,
          oldTargetStatus,
          note,
        });
    });
  }

  // --- Device / Staff Allocation Audit Modal ---
  function openAllocationAuditModal() {
    const backdrop = document.createElement('div');
    backdrop.className = 'itam-ops-modal-backdrop';
    let activeTab = 'multi';
    let computersOnly = true;

    const activeStaff = (Array.isArray(state.staff) ? state.staff : []).filter((s) => s && String(s.status || 'Active') === 'Active');
    const activeAssets = (Array.isArray(state.assets) ? state.assets : []).filter((a) => a && !a.deletedAt && !['Sold', 'Disposed', 'Retired'].includes(String(a.status || '')));

    const activeStaffById = new Map();
    for (const s of activeStaff) activeStaffById.set(String(s.staffId || s.id).toLowerCase(), s);

    const buildMultiHolders = () => {
      const byStaffCat = new Map();
      for (const a of activeAssets) {
        if (!a.staffId) continue;
        const st = activeStaffById.get(String(a.staffId).toLowerCase());
        if (!st) continue;
        const cat = String(a.category || 'Other').trim() || 'Other';
        if (computersOnly && !COMPUTER_CAT_RE.test(cat)) continue;
        const groupKey = computersOnly ? `${st.staffId || st.id}::Computers` : `${st.staffId || st.id}::${cat.toLowerCase()}`;
        if (!byStaffCat.has(groupKey)) {
          byStaffCat.set(groupKey, { staff: st, category: computersOnly ? 'Computers (Laptop/Mac/PC)' : cat, items: [] });
        }
        byStaffCat.get(groupKey).items.push(a);
      }
      return [...byStaffCat.values()]
        .filter((g) => g.items.length >= 2)
        .sort((a, b) => b.items.length - a.items.length || String(a.staff.name || '').localeCompare(String(b.staff.name || '')));
    };

    const buildDeptSummary = () => {
      const deptMap = new Map();
      const ensureDept = (raw) => {
        const name = String(raw || '').trim() || '(No Department)';
        if (!deptMap.has(name)) deptMap.set(name, { dept: name, staffIds: new Set(), assignedCount: 0, heldByStaff: new Set() });
        return deptMap.get(name);
      };
      for (const s of activeStaff) {
        ensureDept(s.department).staffIds.add(String(s.staffId || s.id).toLowerCase());
      }
      for (const a of activeAssets) {
        if (!a.staffId) continue;
        const owner = activeStaffById.get(String(a.staffId).toLowerCase());
        const deptName = owner ? owner.department : a.department;
        const row = ensureDept(deptName);
        row.assignedCount += 1;
        row.heldByStaff.add(String(a.staffId).toLowerCase());
      }
      return [...deptMap.values()]
        .map((r) => {
          const staffCount = r.staffIds.size;
          const zeroDeviceStaff = [...r.staffIds].filter((sid) => !r.heldByStaff.has(sid)).length;
          const ratio = staffCount > 0 ? Number((r.assignedCount / staffCount).toFixed(2)) : r.assignedCount;
          const flagged = staffCount >= 3 && (ratio < 0.7 || ratio > 1.5);
          return { dept: r.dept, staffCount, assignedCount: r.assignedCount, ratio, zeroDeviceStaff, flagged };
        })
        .sort((a, b) => Number(b.flagged) - Number(a.flagged) || b.staffCount - a.staffCount);
    };

    const close = mountModalBackdrop(backdrop);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });

    const render = () => {
      const multi = buildMultiHolders();
      const depts = buildDeptSummary();
      const flaggedDepts = depts.filter((d) => d.flagged).length;

      const bodyHtml = activeTab === 'multi'
        ? `
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:#334155;cursor:pointer;">
              <input type="checkbox" id="aa-comp-only" ${computersOnly ? 'checked' : ''} />
              <span>Computers only (Laptop / Mac / PC / Workstation)</span>
            </label>
            <span style="font-size:11px;color:#64748b;">${multi.length} active holder(s) with 2+ devices</span>
          </div>
          <div style="max-height:360px;overflow:auto;border:1px solid #e2e8f0;border-radius:10px;">
            <table style="width:100%;border-collapse:collapse;font-size:12px;text-align:left;">
              <thead style="background:#f8fafc;position:sticky;top:0;font-size:11px;color:#475569;">
                <tr>
                  <th style="padding:7px 8px;">Staff</th>
                  <th style="padding:7px 8px;">Site</th>
                  <th style="padding:7px 8px;">Category</th>
                  <th style="padding:7px 8px;">Devices</th>
                  <th style="padding:7px 8px;">Actions</th>
                </tr>
              </thead>
              <tbody>
                ${multi.length ? multi.map((g) => {
                  const sid = String(g.staff.staffId || g.staff.id).toLowerCase();
                  const allHeld = index.assetsByStaffId.get(sid) || [];
                  const tagsHtml = g.items.map((a) =>
                    `<button type="button" class="aa-copy-tag" data-copy="${esc(a.tag)}" style="display:inline-block;margin:1px 3px 1px 0;padding:1px 6px;border-radius:6px;border:1px solid #cbd5e1;background:#f8fafc;font-family:var(--font-mono);font-size:11px;font-weight:700;cursor:pointer;" title="${esc(a.model || '')} — click to copy">${esc(a.tag)}</button>`
                  ).join('');
                  return `
                    <tr style="border-top:1px solid #f1f5f9;">
                      <td style="padding:7px 8px;">
                        <div style="font-weight:700;color:#0f172a;">${esc(g.staff.fullName || g.staff.name || '')}</div>
                        <div style="font-size:11px;color:#64748b;">${esc(g.staff.department || '')}</div>
                      </td>
                      <td style="padding:7px 8px;">${esc(g.staff.site || '')}</td>
                      <td style="padding:7px 8px;">${esc(g.category)} <strong>(${g.items.length})</strong></td>
                      <td style="padding:7px 8px;">${tagsHtml}</td>
                      <td style="padding:7px 8px;white-space:nowrap;">
                        <button type="button" class="aa-return-btn" data-sid="${esc(sid)}" style="padding:4px 8px;border:1px solid #fde68a;background:#fffbeb;color:#92400e;border-radius:6px;font-size:11px;font-weight:700;cursor:pointer;">Return (${allHeld.length})</button>
                        <button type="button" class="aa-swap-btn" data-sid="${esc(sid)}" style="padding:4px 8px;margin-left:4px;border:1px solid #c7d2fe;background:#eef2ff;color:#4338ca;border-radius:6px;font-size:11px;font-weight:700;cursor:pointer;">Swap</button>
                      </td>
                    </tr>`;
                }).join('') : '<tr><td colspan="5" style="padding:20px;text-align:center;color:#64748b;">No active staff members hold multiple devices in this scope.</td></tr>'}
              </tbody>
            </table>
          </div>`
        : `
          <div style="font-size:11px;color:#64748b;margin-bottom:8px;">
            Flags departments with &ge;3 active staff where Devices/Staff ratio is below <strong>0.70</strong> or above <strong>1.50</strong>.
          </div>
          <div style="max-height:360px;overflow:auto;border:1px solid #e2e8f0;border-radius:10px;">
            <table style="width:100%;border-collapse:collapse;font-size:12px;text-align:left;">
              <thead style="background:#f8fafc;position:sticky;top:0;font-size:11px;color:#475569;">
                <tr>
                  <th style="padding:7px 8px;">Department</th>
                  <th style="padding:7px 8px;text-align:right;">Active Staff</th>
                  <th style="padding:7px 8px;text-align:right;">Assigned Devices</th>
                  <th style="padding:7px 8px;text-align:right;">Devices / Staff</th>
                  <th style="padding:7px 8px;text-align:right;">Staff w/ 0 Devices</th>
                </tr>
              </thead>
              <tbody>
                ${depts.map((d) => `
                  <tr style="border-top:1px solid #f1f5f9;${d.flagged ? 'background:#fffbeb;' : ''}">
                    <td style="padding:7px 8px;font-weight:700;color:#0f172a;">
                      ${esc(d.dept)}
                      ${d.flagged ? '<span style="margin-left:6px;padding:1px 6px;border-radius:99px;background:#fef3c7;color:#92400e;border:1px solid #fde68a;font-size:10px;font-weight:700;">Review</span>' : ''}
                    </td>
                    <td style="padding:7px 8px;text-align:right;font-variant-numeric:tabular-nums;">${d.staffCount}</td>
                    <td style="padding:7px 8px;text-align:right;font-variant-numeric:tabular-nums;font-weight:700;">${d.assignedCount}</td>
                    <td style="padding:7px 8px;text-align:right;font-variant-numeric:tabular-nums;font-weight:700;color:${d.flagged ? '#b45309' : '#0f172a'};">${d.staffCount > 0 ? d.ratio.toFixed(2) : '—'}</td>
                    <td style="padding:7px 8px;text-align:right;font-variant-numeric:tabular-nums;color:${d.zeroDeviceStaff > 0 ? '#be123c' : '#64748b'};">${d.zeroDeviceStaff}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>`;

      backdrop.innerHTML = `
        <div class="itam-ops-modal-card" style="width:min(780px,100%);">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
            <strong style="font-size:15px;">Device / Staff Allocation Audit</strong>
            <button type="button" class="itam-ops-close-x" style="border:0;background:transparent;font-size:20px;cursor:pointer;color:#64748b;">&times;</button>
          </div>
          <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;">
            <button type="button" id="aa-tab-multi" style="padding:6px 12px;border-radius:999px;font-size:12px;font-weight:700;cursor:pointer;${activeTab === 'multi' ? 'background:#0f172a;color:#fff;border:1px solid #0f172a;' : 'background:#fff;color:#475569;border:1px solid #cbd5e1;'}">Multi-Device Holders (${multi.length})</button>
            <button type="button" id="aa-tab-dept" style="padding:6px 12px;border-radius:999px;font-size:12px;font-weight:700;cursor:pointer;${activeTab === 'dept' ? 'background:#0f172a;color:#fff;border:1px solid #0f172a;' : 'background:#fff;color:#475569;border:1px solid #cbd5e1;'}">Department Mismatch (${flaggedDepts} flagged)</button>
          </div>
          ${bodyHtml}
          <div style="display:flex;justify-content:flex-end;margin-top:14px;">
            <button type="button" class="itam-ops-cancel" style="padding:8px 14px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-size:12px;font-weight:600;cursor:pointer;">Close</button>
          </div>
        </div>`;

      backdrop.querySelector('.itam-ops-close-x')?.addEventListener('click', close);
      backdrop.querySelector('.itam-ops-cancel')?.addEventListener('click', close);
      backdrop.querySelector('#aa-tab-multi')?.addEventListener('click', () => { activeTab = 'multi'; render(); });
      backdrop.querySelector('#aa-tab-dept')?.addEventListener('click', () => { activeTab = 'dept'; render(); });
      backdrop.querySelector('#aa-comp-only')?.addEventListener('change', (ev) => { computersOnly = ev.target.checked; render(); });
      backdrop.querySelectorAll('.aa-copy-tag').forEach((b) => b.addEventListener('click', () => copyText(b.dataset.copy, b)));
      backdrop.querySelectorAll('.aa-return-btn').forEach((b) => {
        b.addEventListener('click', () => {
          const st = activeStaffById.get(b.dataset.sid);
          const held = index.assetsByStaffId.get(b.dataset.sid) || [];
          if (st && held.length) {
            close();
            openOffboardingReturnModal(st, held);
          }
        });
      });
      backdrop.querySelectorAll('.aa-swap-btn').forEach((b) => {
        b.addEventListener('click', () => {
          const st = activeStaffById.get(b.dataset.sid);
          const held = index.assetsByStaffId.get(b.dataset.sid) || [];
          if (st && held.length) {
            close();
            openAssetSwapModal({ staff: st, oldAsset: held[0], staffAssets: held });
          }
        });
      });
    };

    render();
  }

  // --- 1-Click Monthly Close Report Modal ---
  function openMonthlyCloseReportModal() {
    const backdrop = document.createElement('div');
    backdrop.className = 'itam-ops-modal-backdrop';
    let selectedMonth = new Date().toISOString().slice(0, 7);
    let reportData = null;

    backdrop.innerHTML = `
      <div class="itam-ops-modal-card" style="width:min(840px,100%);">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <strong style="font-size:15px;">Monthly Close Report</strong>
            <input type="month" id="mr-month" value="${esc(selectedMonth)}" style="padding:5px 9px;border:1px solid #cbd5e1;border-radius:8px;font-size:12px;font-weight:600;" />
          </div>
          <button type="button" class="itam-ops-close-x" style="border:0;background:transparent;font-size:20px;cursor:pointer;color:#64748b;">&times;</button>
        </div>
        <div id="mr-body" style="font-size:12px;color:#334155;">Loading monthly report...</div>
        <div style="display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin-top:14px;">
          <button type="button" class="itam-ops-cancel" style="padding:8px 14px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-size:12px;font-weight:600;cursor:pointer;">Close</button>
          <button type="button" id="mr-csv" disabled style="padding:8px 14px;border:0;border-radius:8px;background:#0f766e;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">Download CSV (Excel)</button>
          <button type="button" id="mr-print" disabled style="padding:8px 14px;border:0;border-radius:8px;background:#0f172a;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">Print / Save PDF</button>
        </div>
      </div>`;

    const close = mountModalBackdrop(backdrop);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
    backdrop.querySelector('.itam-ops-close-x')?.addEventListener('click', close);
    backdrop.querySelector('.itam-ops-cancel')?.addEventListener('click', close);

    const bodyEl = backdrop.querySelector('#mr-body');
    const csvBtn = backdrop.querySelector('#mr-csv');
    const printBtn = backdrop.querySelector('#mr-print');

    const renderReport = (res) => {
      reportData = res;
      csvBtn.disabled = false;
      printBtn.disabled = false;
      const t = res.totals || {};
      const m = res.movements || {};
      const sm = res.staffMovements || {};
      const sites = Array.isArray(res.bySite) ? res.bySite : [];

      bodyEl.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-bottom:12px;">
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:9px;">
            <div style="font-size:10px;color:#64748b;font-weight:700;text-transform:uppercase;">Active Fleet</div>
            <div style="font-size:17px;font-weight:800;color:#0f172a;">${t.totalActive ?? 0}</div>
            <div style="font-size:10px;color:#64748b;">${t.checkedOut ?? 0} deployed · ${t.available ?? 0} spare</div>
          </div>
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:9px;">
            <div style="font-size:10px;color:#64748b;font-weight:700;text-transform:uppercase;">Repair / Broken</div>
            <div style="font-size:17px;font-weight:800;color:#b45309;">${(t.inRepair ?? 0) + (t.broken ?? 0)}</div>
            <div style="font-size:10px;color:#64748b;">${t.inRepair ?? 0} repair · ${t.broken ?? 0} broken</div>
          </div>
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:9px;">
            <div style="font-size:10px;color:#64748b;font-weight:700;text-transform:uppercase;">${esc(res.month)} Activity</div>
            <div style="font-size:17px;font-weight:800;color:#4f46e5;">${m.total ?? 0}</div>
            <div style="font-size:10px;color:#64748b;">+${m.assignments ?? 0} asgn · ${m.returns ?? 0} ret · ${m.swaps ?? 0} swap</div>
          </div>
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:9px;">
            <div style="font-size:10px;color:#64748b;font-weight:700;text-transform:uppercase;">Staff &amp; Value</div>
            <div style="font-size:15px;font-weight:800;color:#059669;">${fmtMoney(t.totalBookValue)}</div>
            <div style="font-size:10px;color:#64748b;">Staff +${sm.created ?? 0} / -${sm.offboarded ?? 0} offb</div>
          </div>
        </div>
        <div style="max-height:300px;overflow:auto;border:1px solid #e2e8f0;border-radius:10px;">
          <table style="width:100%;border-collapse:collapse;font-size:11.5px;text-align:left;">
            <thead style="background:#f8fafc;position:sticky;top:0;font-size:10.5px;color:#475569;">
              <tr>
                <th style="padding:7px 8px;">Site</th>
                <th style="padding:7px 6px;text-align:right;">Active</th>
                <th style="padding:7px 6px;text-align:right;">Deployed</th>
                <th style="padding:7px 6px;text-align:right;">Spare</th>
                <th style="padding:7px 6px;text-align:right;">Rep/Brk</th>
                <th style="padding:7px 6px;text-align:right;">NBV</th>
                <th style="padding:7px 6px;text-align:right;">+Asgn</th>
                <th style="padding:7px 6px;text-align:right;">Ret</th>
                <th style="padding:7px 6px;text-align:right;">Swap</th>
              </tr>
            </thead>
            <tbody>
              ${sites.map((r) => `
                <tr style="border-top:1px solid #f1f5f9;">
                  <td style="padding:6px 8px;font-weight:700;color:#0f172a;">${esc(r.site)}</td>
                  <td style="padding:6px;text-align:right;font-variant-numeric:tabular-nums;font-weight:700;">${r.totalActive}</td>
                  <td style="padding:6px;text-align:right;font-variant-numeric:tabular-nums;">${r.checkedOut}</td>
                  <td style="padding:6px;text-align:right;font-variant-numeric:tabular-nums;color:#059669;">${r.available}</td>
                  <td style="padding:6px;text-align:right;font-variant-numeric:tabular-nums;color:${r.inRepair + r.broken > 0 ? '#b45309' : '#64748b'};">${r.inRepair + r.broken}</td>
                  <td style="padding:6px;text-align:right;font-variant-numeric:tabular-nums;">${fmtMoney(r.totalBookValue)}</td>
                  <td style="padding:6px;text-align:right;font-variant-numeric:tabular-nums;">${r.movements?.assignments ?? 0}</td>
                  <td style="padding:6px;text-align:right;font-variant-numeric:tabular-nums;">${r.movements?.returns ?? 0}</td>
                  <td style="padding:6px;text-align:right;font-variant-numeric:tabular-nums;">${r.movements?.swaps ?? 0}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>`;
    };

    const loadMonth = (mStr) => {
      selectedMonth = mStr;
      reportData = null;
      csvBtn.disabled = true;
      printBtn.disabled = true;
      bodyEl.textContent = `Loading report for ${mStr}...`;
      window.google.script.run
        .withSuccessHandler((res) => {
          if (res?.success) renderReport(res);
          else bodyEl.textContent = res?.message || 'Failed to build monthly report.';
        })
        .withFailureHandler((err) => {
          bodyEl.textContent = 'Report error: ' + (err?.message || 'Unknown error');
        })
        .generateMonthlyCloseReport({ month: mStr });
    };

    backdrop.querySelector('#mr-month')?.addEventListener('change', (ev) => {
      if (ev.target.value) loadMonth(ev.target.value);
    });

    csvBtn?.addEventListener('click', () => {
      if (!reportData) return;
      const t = reportData.totals || {};
      const m = reportData.movements || {};
      const sm = reportData.staffMovements || {};
      const lines = [
        ['IT Asset Master — Monthly Close Report', reportData.month],
        ['Generated At', reportData.generatedAt],
        [],
        ['Metric', 'Value'],
        ['Total Active Fleet', t.totalActive ?? 0],
        ['Checked Out', t.checkedOut ?? 0],
        ['Available (Spare)', t.available ?? 0],
        ['In Repair', t.inRepair ?? 0],
        ['Broken', t.broken ?? 0],
        ['Retired / Disposed / Sold', t.retiredDisposedSold ?? 0],
        ['Total Acquisition Cost (NZD)', t.totalCost ?? 0],
        ['Total Net Book Value (NZD)', t.totalBookValue ?? 0],
        ['Monthly Audit Entries', m.total ?? 0],
        ['Monthly Registrations', m.registrations ?? 0],
        ['Monthly Assignments', m.assignments ?? 0],
        ['Monthly Returns', m.returns ?? 0],
        ['Monthly Swaps', m.swaps ?? 0],
        ['Monthly Status -> Repair/Broken', m.repairsOrBroken ?? 0],
        ['Monthly Staff Joined', sm.created ?? 0],
        ['Monthly Staff Offboarded', sm.offboarded ?? 0],
        [],
        ['Site Breakdown'],
        ['Site', 'Active', 'Checked Out', 'Available', 'In Repair', 'Broken', 'Retired/Disposed/Sold', 'Cost (NZD)', 'NBV (NZD)', 'Registrations', 'Assignments', 'Returns', 'Swaps', 'Repair/Broken Events'],
        ...(reportData.bySite || []).map((r) => [
          r.site, r.totalActive, r.checkedOut, r.available, r.inRepair, r.broken, r.retiredDisposedSold,
          r.totalCost, r.totalBookValue, r.movements?.registrations ?? 0, r.movements?.assignments ?? 0,
          r.movements?.returns ?? 0, r.movements?.swaps ?? 0, r.movements?.repairsOrBroken ?? 0,
        ]),
        [],
        ['Monthly Audit Movements (latest 100)'],
        ['Date', 'Log ID', 'Asset Tag', 'Site', 'Reason', 'Status', 'Summary'],
        ...(reportData.recentMovements || []).map((mv) => [mv.date, mv.logId, mv.assetTag, mv.site, mv.reason, mv.status, mv.diffSummary]),
      ];
      const csv = '\uFEFF' + lines.map((row) => row.map(csvCell).join(',')).join('\r\n');
      const fname = `itam-monthly-report-${reportData.month}.csv`;
      downloadBlob(csv, fname, 'text/csv;charset=utf-8');
      toast(`Exported ${fname}`, 'success');
    });

    printBtn?.addEventListener('click', () => {
      if (!reportData) return;
      const t = reportData.totals || {};
      const m = reportData.movements || {};
      const sm = reportData.staffMovements || {};
      const w = window.open('', '_blank', 'width=920,height=760');
      if (!w) { toast('Allow pop-ups to print report.', 'info'); return; }
      w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Monthly Close Report ${esc(reportData.month)}</title><style>body{font-family:Arial,sans-serif;color:#111;padding:28px;font-size:11.5px;}h1{font-size:18px;margin:0 0 4px;}h2{font-size:13px;margin:18px 0 6px;}table{width:100%;border-collapse:collapse;margin:8px 0;}th,td{border:1px solid #333;padding:5px 7px;text-align:left;}th{background:#f2f2f2;}.num{text-align:right;font-variant-numeric:tabular-nums;}.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:12px 0;}.kpi{border:1px solid #333;padding:8px;}</style></head><body><h1>IT Asset Master — Monthly Close Report (${esc(reportData.month)})</h1><div>Generated: ${esc(String(reportData.generatedAt || '').slice(0, 19).replace('T', ' '))} UTC</div><div class="kpis"><div class="kpi"><div>Active Fleet</div><strong>${t.totalActive ?? 0}</strong> (${t.checkedOut ?? 0} deployed / ${t.available ?? 0} spare)</div><div class="kpi"><div>Repair / Broken</div><strong>${(t.inRepair ?? 0) + (t.broken ?? 0)}</strong> (${t.inRepair ?? 0} repair / ${t.broken ?? 0} broken)</div><div class="kpi"><div>Monthly Movements</div><strong>${m.total ?? 0}</strong> (+${m.assignments ?? 0} asgn, ${m.returns ?? 0} ret, ${m.swaps ?? 0} swap)</div><div class="kpi"><div>Fleet NBV / Staff</div><strong>${esc(fmtMoney(t.totalBookValue))}</strong> (+${sm.created ?? 0} / -${sm.offboarded ?? 0} staff)</div></div><h2>Fleet &amp; Movements by Site</h2><table><thead><tr><th>Site</th><th class="num">Active</th><th class="num">Deployed</th><th class="num">Spare</th><th class="num">Rep/Brk</th><th class="num">NBV</th><th class="num">Asgn</th><th class="num">Ret</th><th class="num">Swap</th></tr></thead><tbody>${(reportData.bySite || []).map((r) => `<tr><td>${esc(r.site)}</td><td class="num">${r.totalActive}</td><td class="num">${r.checkedOut}</td><td class="num">${r.available}</td><td class="num">${r.inRepair + r.broken}</td><td class="num">${esc(fmtMoney(r.totalBookValue))}</td><td class="num">${r.movements?.assignments ?? 0}</td><td class="num">${r.movements?.returns ?? 0}</td><td class="num">${r.movements?.swaps ?? 0}</td></tr>`).join('')}</tbody></table><h2>Monthly Activity Log (${(reportData.recentMovements || []).length} shown)</h2><table><thead><tr><th>Date</th><th>Tag</th><th>Site</th><th>Reason</th><th>Summary</th></tr></thead><tbody>${(reportData.recentMovements || []).slice(0, 60).map((mv) => `<tr><td>${esc(mv.date)}</td><td>${esc(mv.assetTag)}</td><td>${esc(mv.site)}</td><td>${esc(mv.reason)}</td><td>${esc(mv.diffSummary)}</td></tr>`).join('') || '<tr><td colspan="5">No audit entries recorded in this month.</td></tr>'}</tbody></table><script>window.onload=()=>window.print();</script></body></html>`);
      w.document.close();
    });

    loadMonth(selectedMonth);
  }

  function openReceiptModal({ mode = 'handover', staffName = '', staffEmail = '', notes = '', assets = [] } = {}) {
    const safeAssets = (Array.isArray(assets) ? assets : []).filter(Boolean);
    const first = safeAssets[0] || {};
    const initName = staffName || first.assignedUser || '';
    const initEmail = staffEmail || first.userEmail || '';
    const todayIso = new Date().toISOString().slice(0, 10);

    const backdrop = document.createElement('div');
    backdrop.className = 'itam-ops-modal-backdrop';
    backdrop.innerHTML = `
      <div class="itam-ops-modal-card">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
          <strong style="font-size:15px;">IT Equipment Handover / Return Receipt</strong>
          <button type="button" class="itam-ops-close-x" style="border:0;background:transparent;font-size:20px;cursor:pointer;color:#64748b;">&times;</button>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:12px;margin-bottom:10px;">
          <label style="display:grid;gap:4px;"><span>Type</span>
            <select id="rc-mode" style="padding:7px;border:1px solid #cbd5e1;border-radius:8px;">
              <option value="handover" ${mode === 'handover' ? 'selected' : ''}>Handover (Issue)</option>
              <option value="return" ${mode === 'return' ? 'selected' : ''}>Return (Offboarding)</option>
            </select>
          </label>
          <label style="display:grid;gap:4px;"><span>Date</span>
            <input id="rc-date" type="date" value="${esc(todayIso)}" style="padding:7px;border:1px solid #cbd5e1;border-radius:8px;" />
          </label>
          <label style="display:grid;gap:4px;"><span>Staff Name</span>
            <input id="rc-name" value="${esc(initName)}" placeholder="Staff full name" style="padding:7px;border:1px solid #cbd5e1;border-radius:8px;" />
          </label>
          <label style="display:grid;gap:4px;"><span>Staff Email</span>
            <input id="rc-email" value="${esc(initEmail)}" placeholder="staff@company.com" style="padding:7px;border:1px solid #cbd5e1;border-radius:8px;" />
          </label>
        </div>
        <label style="display:grid;gap:4px;font-size:12px;margin-bottom:10px;"><span>Accessories &amp; Notes</span>
          <input id="rc-notes" value="${esc(notes)}" placeholder="e.g. Laptop + USB-C charger + sleeve" style="padding:7px;border:1px solid #cbd5e1;border-radius:8px;" />
        </label>
        <div style="max-height:180px;overflow:auto;border:1px solid #e2e8f0;border-radius:10px;margin-bottom:12px;">
          <table style="width:100%;border-collapse:collapse;font-size:11px;text-align:left;">
            <thead style="background:#f8fafc;"><tr><th style="padding:6px;">Tag</th><th style="padding:6px;">Model</th><th style="padding:6px;">Serial</th><th style="padding:6px;">Condition</th><th style="padding:6px;">Status</th></tr></thead>
            <tbody>${safeAssets.map((a) => `<tr style="border-top:1px solid #f1f5f9;"><td style="padding:6px;font-weight:700;">${esc(a.tag)}</td><td style="padding:6px;">${esc(a.model || '')}</td><td style="padding:6px;">${esc(a.serial || '—')}</td><td style="padding:6px;">${esc(a.condition || '—')}</td><td style="padding:6px;">${esc(a.status || '')}</td></tr>`).join('')}</tbody>
          </table>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button type="button" class="itam-ops-cancel" style="padding:8px 14px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-size:12px;font-weight:600;cursor:pointer;">Close</button>
          <button type="button" id="rc-copy" style="padding:8px 14px;border:0;border-radius:8px;background:#0f766e;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">Copy for Slack / Email</button>
          <button type="button" id="rc-print" style="padding:8px 14px;border:0;border-radius:8px;background:#0f172a;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">Print Sign-off Sheet</button>
        </div>
      </div>`;

    const close = mountModalBackdrop(backdrop);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
    backdrop.querySelector('.itam-ops-close-x')?.addEventListener('click', close);
    backdrop.querySelector('.itam-ops-cancel')?.addEventListener('click', close);

    const getFields = () => ({
      m: backdrop.querySelector('#rc-mode')?.value || 'handover',
      dt: backdrop.querySelector('#rc-date')?.value || todayIso,
      name: backdrop.querySelector('#rc-name')?.value.trim() || '(Unassigned)',
      email: backdrop.querySelector('#rc-email')?.value.trim() || '',
      note: backdrop.querySelector('#rc-notes')?.value.trim() || '',
    });

    backdrop.querySelector('#rc-copy')?.addEventListener('click', () => {
      const f = getFields();
      const title = f.m === 'return' ? 'IT Equipment Return Receipt' : 'IT Equipment Handover Receipt';
      const lines = [
        `*${title}* (${f.dt})`,
        `Staff: ${f.name}${f.email ? ` <${f.email}>` : ''}`,
        ...safeAssets.map((a, idx) => `${idx + 1}. ${a.tag} | ${a.model || ''} | SN: ${a.serial || 'N/A'} | ${a.status || ''}`),
        ...(f.note ? [`Notes: ${f.note}`] : []),
      ];
      copyText(lines.join('\n'), backdrop.querySelector('#rc-copy'));
    });

    backdrop.querySelector('#rc-print')?.addEventListener('click', () => {
      const f = getFields();
      const title = f.m === 'return' ? 'IT Equipment Return Sign-off Sheet' : 'IT Equipment Handover Sign-off Sheet';
      const w = window.open('', '_blank', 'width=820,height=720');
      if (!w) { toast('Allow pop-ups to print receipt.', 'info'); return; }
      w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:Arial,sans-serif;color:#111;padding:32px;font-size:12px;}h1{font-size:18px;margin:0 0 6px;}table{width:100%;border-collapse:collapse;margin:16px 0;}th,td{border:1px solid #333;padding:7px 8px;text-align:left;}th{background:#f2f2f2;}.sigs{display:grid;grid-template-columns:1fr 1fr;gap:32px;margin-top:44px;}.line{border-top:1px solid #111;padding-top:6px;margin-top:42px;}</style></head><body><h1>${esc(title)}</h1><div>Date: <strong>${esc(f.dt)}</strong> &nbsp;|&nbsp; Staff: <strong>${esc(f.name)}</strong> ${f.email ? `(${esc(f.email)})` : ''}</div><table><thead><tr><th>#</th><th>Asset Tag</th><th>Model</th><th>Serial No</th><th>Condition</th><th>Site</th><th>Status</th></tr></thead><tbody>${safeAssets.map((a, i) => `<tr><td>${i + 1}</td><td>${esc(a.tag)}</td><td>${esc(a.model || '')}</td><td>${esc(a.serial || '')}</td><td>${esc(a.condition || '')}</td><td>${esc(a.site || '')}</td><td>${esc(a.status || '')}</td></tr>`).join('')}</tbody></table><div><strong>Accessories / Notes:</strong> ${esc(f.note || 'Standard kit / checked')}</div><div class="sigs"><div><div class="line">Staff Signature &amp; Date</div></div><div><div class="line">IT Representative Signature &amp; Date</div></div></div><script>window.onload=()=>window.print();</script></body></html>`);
      w.document.close();
    });
  }

  function resolveViewedModalAsset(modal) {
    const globalId = window.currentViewingAssetId || window.currentAsset?.id || '';
    if (globalId && index.assetsById.has(String(globalId).toLowerCase())) {
      return index.assetsById.get(String(globalId).toLowerCase());
    }
    const tagEl = modal.querySelector('#modalAssetTag') || document.getElementById('modalAssetTag');
    const tag = tagEl?.textContent?.trim() || '';
    if (!tag) return null;
    const candidates = index.assetsByTag.get(tag) || [];
    if (candidates.length <= 1) return candidates[0] || null;
    const modalText = (modal.textContent || '').toLowerCase();
    return candidates.find((a) => a.serial && modalText.includes(String(a.serial).toLowerCase())) || candidates[0];
  }

  // Mount Handover Receipt & Swap Device on the live #modalAsset (and #modalAssetDetail fallback)
  function injectModalActionButtons() {
    for (const modalId of ['modalAsset', 'modalAssetDetail']) {
      const assetModal = document.getElementById(modalId);
      if (!assetModal) continue;
      const contentBox = assetModal.querySelector(`#${modalId}Content`) || assetModal.firstElementChild || assetModal;
      if (!contentBox) continue;

      let bar = assetModal.querySelector('.itam-ops-modal-bar');
      if (!bar) {
        bar = document.createElement('div');
        bar.className = 'itam-ops-modal-bar';
        bar.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:8px;padding:10px 18px;background:#f8fafc;border-top:1px solid #e2e8f0;border-radius:0 0 14px 14px;flex-shrink:0;';
        contentBox.appendChild(bar);
      }

      if (!bar.querySelector('.itam-ops-modal-receipt')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'itam-ops-modal-receipt px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1';
        btn.textContent = 'Handover Receipt';
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const found = resolveViewedModalAsset(assetModal);
          if (found) openReceiptModal({ mode: 'handover', assets: [found] });
          else toast('Could not identify the currently viewed asset.', 'info');
        });
        bar.appendChild(btn);
      }

      const viewed = resolveViewedModalAsset(assetModal);
      const owner = viewed?.staffId ? index.staffById.get(String(viewed.staffId).toLowerCase()) : null;
      const canSwap = Boolean(viewed && viewed.staffId && String(viewed.status || '') === 'Checked out' && (!owner || String(owner.status || 'Active') === 'Active'));
      let swapBtn = bar.querySelector('.itam-ops-modal-swap');
      if (canSwap) {
        if (!swapBtn) {
          swapBtn = document.createElement('button');
          swapBtn.type = 'button';
          swapBtn.className = 'itam-ops-modal-swap px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1';
          swapBtn.textContent = 'Swap Device';
          swapBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const curAsset = resolveViewedModalAsset(assetModal);
            if (curAsset) openAssetSwapModal({ oldAsset: curAsset });
          });
          bar.appendChild(swapBtn);
        }
        swapBtn.style.display = 'inline-flex';
      } else if (swapBtn) {
        swapBtn.style.display = 'none';
      }
    }
  }

  // --- Lightweight Keyboard Shortcuts ('/' to focus search, 'Esc' to close topmost modal) ---
  function isVisibleEl(el) {
    if (!el || el.classList?.contains('hidden')) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    return Boolean(el.offsetParent || style.position === 'fixed');
  }

  function findVisibleLegacyModals() {
    const selector = [
      '.modal-root-dialog:not(.hidden)',
      '#modalAsset:not(.hidden)', '#modalLog:not(.hidden)', '#modalSpecialLog:not(.hidden)',
      '#modalAssetDetail:not(.hidden)', '#modalSettings:not(.hidden)', '#modalRecycleBin:not(.hidden)',
      '#modalCreateAsset:not(.hidden)', '#modalTagConfirm:not(.hidden)', '#modalATConfirm:not(.hidden)',
      '#modalRollbackConfirm:not(.hidden)', '#modalEditStaffMember:not(.hidden)',
      '#modalStaffChangeLog:not(.hidden)', '#modalMultiRowBreakdown:not(.hidden)',
      '#modalStaffAssignedAssets:not(.hidden)', '#modalUnlinkedAssetUsers:not(.hidden)',
      '#modalStaffCategoryFilters:not(.hidden)', '#modalLinkAssetUserToProfile:not(.hidden)',
      '#modalReconcileFormerEmployee:not(.hidden)', '#modalReviewStagedChange:not(.hidden)',
      '#modalConfirmChange:not(.hidden)', '#modalRejectChange:not(.hidden)',
      '#modalChangeThread:not(.hidden)', '#modalMultiAssetUsers:not(.hidden)',
      '#modalAdminUserDirectory:not(.hidden)', '#modalAMAssignSites:not(.hidden)',
      '#modalAssetMasterFilter:not(.hidden)', '#modalExportCenter:not(.hidden)',
      '#modalBatchLogDetails:not(.hidden)',
    ].join(',');
    return Array.from(document.querySelectorAll(selector)).filter(isVisibleEl);
  }

  function hasAnyOpenModal() {
    if (document.querySelector('.itam-ops-modal-backdrop')) return true;
    const ac = document.getElementById('itam-audit-confirm-modal');
    if (ac && ac.style.display === 'flex') return true;
    const db = document.getElementById('itam-db-storage-modal');
    if (db && db.style.display === 'flex') return true;
    return findVisibleLegacyModals().length > 0;
  }

  function findSafeLegacyCloseButton(modal) {
    const buttons = Array.from(modal.querySelectorAll('button')).filter(isVisibleEl);
    // 1. Explicit onclick close handler (e.g. closeAssetModal(), closeSettingsModal())
    const byOnclick = buttons.find((b) => /\bclose[A-Za-z0-9_]*\s*\(/i.test(b.getAttribute('onclick') || ''));
    if (byOnclick) return byOnclick;
    // 2. Explicit aria-label or title "Close"
    const byAria = buttons.find((b) => {
      const aria = (b.getAttribute('aria-label') || '').trim().toLowerCase();
      const title = (b.getAttribute('title') || '').trim().toLowerCase();
      return aria === 'close' || aria.startsWith('close ') || title === 'close' || title.startsWith('close ');
    });
    if (byAria) return byAria;
    // 3. Exact literal "×" or "Close" button text
    const byExactClose = buttons.find((b) => {
      const txt = (b.textContent || '').trim().toLowerCase();
      return txt === '×' || txt === '✕' || txt === 'close';
    });
    if (byExactClose) return byExactClose;
    // 4. Exact literal "Cancel" ONLY inside a modal footer (never an action like "Cancel Request")
    const byFooterCancel = buttons.find((b) => {
      const txt = (b.textContent || '').trim().toLowerCase();
      return txt === 'cancel' && Boolean(b.closest('.border-t, .modal-footer, footer'));
    });
    return byFooterCancel || null;
  }

  function closeTopmostModal() {
    // Strict z-index priority: ops overlays (90) -> audit confirm (90) -> DB storage (85) -> legacy modals (75)
    const opsModals = Array.from(document.querySelectorAll('.itam-ops-modal-backdrop'));
    if (opsModals.length > 0) {
      opsModals[opsModals.length - 1].remove();
      syncBulkBarVisibility();
      return true;
    }
    const ac = document.getElementById('itam-audit-confirm-modal');
    if (ac && ac.style.display === 'flex') {
      const cancelBtn = ac.querySelector('#itam-ac-cancel');
      if (cancelBtn && !cancelBtn.disabled) cancelBtn.click();
      syncBulkBarVisibility();
      return true;
    }
    const db = document.getElementById('itam-db-storage-modal');
    if (db && db.style.display === 'flex') {
      db.style.display = 'none';
      syncBulkBarVisibility();
      return true;
    }
    const legacy = findVisibleLegacyModals();
    if (legacy.length > 0) {
      const top = legacy[legacy.length - 1];
      const closeBtn = findSafeLegacyCloseButton(top);
      if (closeBtn) {
        closeBtn.click();
      } else {
        top.classList.add('hidden');
      }
      setTimeout(() => {
        if (!hasAnyOpenModal()) {
          document.documentElement.classList.remove('modal-open');
          document.body.classList.remove('modal-open');
        }
        syncBulkBarVisibility();
      }, 40);
      return true;
    }
    return false;
  }

  function focusActiveTabSearch() {
    const candidates = [
      { container: '#viewRecycleBin', input: '#inputItamRecycleSearch' },
      { container: '#viewStaffDirectory', input: '#txtSectionStaffSearch, #viewStaffDirectory input[type="search"], #viewStaffDirectory input[placeholder*="Search" i]' },
      { container: '#sectionHistory', input: '#txtSearchHistory' },
      { container: '#sectionCapex', input: '#txtSearchCapexLedger' },
      { container: '#viewAssetMaster', input: '#txtSearchAssetMaster, #txtAssetSearch, #viewAssetMaster input[type="search"], #viewAssetMaster input[placeholder*="Search" i]' },
    ];
    for (const c of candidates) {
      const box = document.querySelector(c.container);
      if (!box || !isVisibleEl(box)) continue;
      const inp = Array.from(document.querySelectorAll(c.input)).find(isVisibleEl);
      if (inp) {
        inp.focus();
        if (typeof inp.select === 'function') inp.select();
        return true;
      }
    }
    return false;
  }

  function bindKeyboardShortcuts() {
    if (window.__itamOpsShortcutsBound) return;
    window.__itamOpsShortcutsBound = true;
    window.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        if (closeTopmostModal()) {
          ev.preventDefault();
          ev.stopPropagation();
        }
        return;
      }
      if (ev.key === '/' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        const tag = ev.target?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || ev.target?.isContentEditable) return;
        if (hasAnyOpenModal()) return;
        if (focusActiveTabSearch()) {
          ev.preventDefault();
        }
      }
    });
  }

  function removeLegacyTriageBar() {
    document.getElementById('itam-ops-triage-bar')?.remove();
    document.getElementById('itam-ops-drawer-root')?.remove();
  }

  let isEnhancingDom = false;
  const FLEET_ADV_KEY = 'itam_fleet_advanced_open_v1';
  let fleetAdvancedOpen = false;
  try {
    fleetAdvancedOpen = sessionStorage.getItem(FLEET_ADV_KEY) === '1';
  } catch (_) {}

  function setFleetAdvancedOpen(open) {
    fleetAdvancedOpen = Boolean(open);
    try {
      sessionStorage.setItem(FLEET_ADV_KEY, fleetAdvancedOpen ? '1' : '0');
    } catch (_) {}
  }

  function applyFleetAdvancedVisibility() {
    const view = document.getElementById('viewFleetIntelligence');
    if (!view) return;

    const btnChanges = document.getElementById('btnFleetSubTabChanges');
    const btnWorkload = document.getElementById('btnFleetSubTabWorkload');
    if (btnChanges) btnChanges.classList.toggle('hidden', !fleetAdvancedOpen);
    if (btnWorkload) btnWorkload.classList.toggle('hidden', !fleetAdvancedOpen);

    const toggleBtn = document.getElementById('btnFleetAdvancedRulesToggle');
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-expanded', fleetAdvancedOpen ? 'true' : 'false');
      toggleBtn.textContent = fleetAdvancedOpen ? 'Advanced / Rules ▾' : 'Advanced / Rules ▸';
      toggleBtn.className = fleetAdvancedOpen
        ? 'px-3 py-1.5 rounded-xl font-bold bg-slate-200/90 text-slate-900 flex items-center gap-1.5 transition text-xs shrink-0 ml-auto'
        : 'px-3 py-1.5 rounded-xl font-medium text-slate-600 hover:text-slate-900 hover:bg-white/70 flex items-center gap-1.5 transition text-xs shrink-0 ml-auto';
    }

    const rulesBtn = document.getElementById('btnFleetOpenHardwareRules');
    if (rulesBtn) rulesBtn.classList.toggle('hidden', !fleetAdvancedOpen);

    // Hide Workload Policy Readiness snapshot card in Overview when collapsed;
    // expand sibling EOL Horizon card across both columns so there is no gap.
    const workloadTrack = document.getElementById('trackFleetWorkloadOverview');
    const workloadCard = workloadTrack?.closest('.rounded-2xl, .rounded-xl');
    const grid = workloadCard?.parentElement;
    if (workloadCard) {
      workloadCard.classList.toggle('hidden', !fleetAdvancedOpen);
      if (grid && grid.classList.contains('grid')) {
        const eolBtn = Array.from(grid.querySelectorAll('button')).find((b) =>
          (b.getAttribute('onclick') || '').includes("switchFleetSubTab('eol')")
        );
        const eolCard = eolBtn?.closest('.rounded-2xl, .rounded-xl');
        if (eolCard && eolCard !== workloadCard) {
          eolCard.classList.toggle('lg:col-span-2', !fleetAdvancedOpen);
        }
      }
    }

    // If user collapsed while viewing a secondary tab, fall back to Overview.
    if (!fleetAdvancedOpen) {
      const panelChanges = document.getElementById('panelFleetChanges');
      const panelWorkload = document.getElementById('panelFleetWorkload');
      const onSecondary =
        (panelChanges && !panelChanges.classList.contains('hidden')) ||
        (panelWorkload && !panelWorkload.classList.contains('hidden'));
      if (onSecondary && typeof window.switchFleetSubTab === 'function') {
        window.switchFleetSubTab('overview');
      }
    }
  }

  function patchSwitchFleetSubTabForAdvanced() {
    if (typeof window.switchFleetSubTab !== 'function' || window.switchFleetSubTab.__itamFleetAdvPatched) return;
    const origSwitch = window.switchFleetSubTab;
    const wrapped = function (tabName) {
      if ((tabName === 'changes' || tabName === 'workload') && !fleetAdvancedOpen) {
        setFleetAdvancedOpen(true);
        applyFleetAdvancedVisibility();
      }
      return origSwitch.apply(this, arguments);
    };
    wrapped.__itamFleetAdvPatched = true;
    window.switchFleetSubTab = wrapped;
  }

  function enhanceFleetIntelligenceUi() {
    const view = document.getElementById('viewFleetIntelligence');
    if (!view) return;
    const nav = view.querySelector('nav[aria-label="Fleet reports"]');
    if (nav) {
      if (!document.getElementById('btnFleetAdvancedRulesToggle')) {
        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.id = 'btnFleetAdvancedRulesToggle';
        toggleBtn.setAttribute('aria-expanded', fleetAdvancedOpen ? 'true' : 'false');
        toggleBtn.title = 'Show or hide Changes, Workload readiness, and Policy & Mappings';
        toggleBtn.addEventListener('click', () => {
          setFleetAdvancedOpen(!fleetAdvancedOpen);
          applyFleetAdvancedVisibility();
        });
        nav.appendChild(toggleBtn);
      }
      if (!document.getElementById('btnFleetOpenHardwareRules')) {
        const rulesBtn = document.createElement('button');
        rulesBtn.type = 'button';
        rulesBtn.id = 'btnFleetOpenHardwareRules';
        rulesBtn.className = 'hidden px-3 py-1.5 rounded-xl font-semibold text-cyan-800 bg-cyan-50 hover:bg-cyan-100 border border-cyan-200 flex items-center gap-1 transition text-xs shrink-0';
        rulesBtn.textContent = 'Policy & Mappings ↗';
        rulesBtn.title = 'Open Global Hardware Policy, Role/Title/Seniority Mappings, and Upgrade Impact Policies';
        rulesBtn.addEventListener('click', () => {
          if (typeof window.openSettings === 'function') window.openSettings();
          else if (typeof window.openSettingsModal === 'function') window.openSettingsModal();
        });
        nav.appendChild(rulesBtn);
      }
    }
    patchSwitchFleetSubTabForAdvanced();
    applyFleetAdvancedVisibility();
  }

  function getMergedDepartments() {
    const seen = new Set();
    const out = [];
    const add = (raw) => {
      const s = String(raw || '').trim();
      if (!s) return;
      const k = s.toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      out.push(s);
    };
    const sources = [
      ...(Array.isArray(state.settings?.departments) ? state.settings.departments : []),
      ...(Array.isArray(window.masterDepartments) ? window.masterDepartments : []),
      ...DEFAULT_DEPARTMENTS,
      ...state.staff.map((st) => st?.department),
    ];
    for (const v of sources) add(v);
    return out;
  }

  function populateSelectOptions(selectEl, values, { allowBlank = false, blankLabel = '— Not set —', currentValue = '' } = {}) {
    if (!selectEl || selectEl.tagName !== 'SELECT') return;
    const rawCurrent = String(currentValue ?? selectEl.value ?? '').trim();
    const seen = new Set();
    const options = [];
    if (allowBlank) options.push({ value: '', label: blankLabel });
    for (const v of values) {
      const s = String(v || '').trim();
      if (!s) continue;
      const k = s.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      options.push({ value: s, label: s });
    }
    let matchedValue = '';
    if (rawCurrent) {
      const match = options.find((o) => o.value.toLowerCase() === rawCurrent.toLowerCase());
      if (match) {
        matchedValue = match.value;
      } else {
        options.push({ value: rawCurrent, label: `${rawCurrent} (legacy)` });
        matchedValue = rawCurrent;
      }
    } else if (!allowBlank && options.length > 0) {
      matchedValue = options[0].value;
    }

    const same =
      selectEl.options.length === options.length &&
      Array.from(selectEl.options).every((o, i) => o.value === options[i].value && o.textContent === options[i].label);
    if (!same) {
      const frag = document.createDocumentFragment();
      for (const opt of options) {
        const el = document.createElement('option');
        el.value = opt.value;
        el.textContent = opt.label;
        frag.appendChild(el);
      }
      selectEl.replaceChildren(frag);
    }
    if (selectEl.value !== matchedValue) selectEl.value = matchedValue;
  }

  function upgradeInputToSelect(inputEl, values, opts = {}) {
    if (!inputEl || inputEl.tagName === 'SELECT') return inputEl;
    const sel = document.createElement('select');
    if (inputEl.id) sel.id = inputEl.id;
    if (inputEl.name) sel.name = inputEl.name;
    sel.className = inputEl.className || 'w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500';
    for (const attr of ['data-field', 'data-col', 'data-original']) {
      if (inputEl.hasAttribute(attr)) sel.setAttribute(attr, inputEl.getAttribute(attr));
    }
    if (inputEl.required) sel.required = true;
    if (inputEl.disabled) sel.disabled = true;
    populateSelectOptions(sel, values, { ...opts, currentValue: inputEl.value });
    sel.addEventListener('change', () => {
      if (typeof window.onFieldInputChanged === 'function') window.onFieldInputChanged(sel);
    });
    inputEl.replaceWith(sel);
    return sel;
  }

  function syncEditDepartmentLock(deptEl) {
    if (!deptEl) return;
    const hiddenStaff = document.getElementById('directAssignedStaff');
    const asset = window.currentViewingAsset || null;
    let isAssigned = false;
    let selectedStaffId = '';
    if (hiddenStaff) {
      const val = String(hiddenStaff.value || '').trim();
      if (val === '__KEEP__') {
        isAssigned = Boolean(asset?.staffId);
        selectedStaffId = isAssigned ? String(asset.staffId) : '';
      } else {
        isAssigned = Boolean(val);
        selectedStaffId = val;
      }
    } else {
      isAssigned = Boolean(asset?.staffId);
      selectedStaffId = isAssigned ? String(asset.staffId) : '';
    }

    const card = deptEl.closest('.field-card-edit') || deptEl.parentElement;
    let hint = card?.querySelector('.itam-ops-dept-sync-hint') || null;

    if (isAssigned) {
      if (selectedStaffId) {
        const staffMember = index.staffById.get(selectedStaffId.toLowerCase()) ||
          state.staff.find((st) => String(st.id || st.staffId || '') === selectedStaffId);
        if (staffMember && typeof staffMember.department === 'string') {
          populateSelectOptions(deptEl, getMergedDepartments(), {
            allowBlank: true,
            blankLabel: '— None —',
            currentValue: staffMember.department,
          });
        }
      }
      deptEl.disabled = true;
      deptEl.dataset.itamDeptLocked = '1';
      deptEl.classList.add('bg-slate-100', 'text-slate-500', 'cursor-not-allowed');
      deptEl.classList.remove('bg-white', 'text-slate-800');
      if (card && !hint) {
        hint = document.createElement('p');
        hint.className = 'itam-ops-dept-sync-hint text-[10px] font-semibold text-indigo-600 mt-1';
        hint.textContent = 'Synced with assigned staff';
        card.appendChild(hint);
      }
    } else {
      if (deptEl.dataset.itamDeptLocked === '1') {
        deptEl.disabled = false;
        delete deptEl.dataset.itamDeptLocked;
      }
      deptEl.classList.remove('bg-slate-100', 'text-slate-500', 'cursor-not-allowed');
      deptEl.classList.add('bg-white', 'text-slate-800');
      if (hint) hint.remove();
    }
  }

  function enhanceAssetFormDropdowns() {
    // 1. Edit modal (#modalAsset -> #containerDynamicEditFields)
    const editContainer = document.getElementById('containerDynamicEditFields');
    if (editContainer) {
      let deptSelect = null;
      const inputs = editContainer.querySelectorAll('.dynamic-asset-input');
      for (const el of inputs) {
        const field = String(el.getAttribute('data-field') || '').trim().toLowerCase();
        if (field === 'physical condition' || field === 'condition') {
          const sel = el.tagName === 'SELECT'
            ? el
            : upgradeInputToSelect(el, VALID_CONDITIONS, { allowBlank: true, blankLabel: '— Not set —' });
          if (el.tagName === 'SELECT') {
            populateSelectOptions(sel, VALID_CONDITIONS, { allowBlank: true, blankLabel: '— Not set —', currentValue: sel.value });
          }
        } else if (field === 'department' || field === 'dept' || field === 'user department') {
          const depts = getMergedDepartments();
          deptSelect = el.tagName === 'SELECT'
            ? el
            : upgradeInputToSelect(el, depts, { allowBlank: true, blankLabel: '— None —' });
          if (el.tagName === 'SELECT') {
            populateSelectOptions(deptSelect, depts, { allowBlank: true, blankLabel: '— None —', currentValue: deptSelect.value });
          }
          syncEditDepartmentLock(deptSelect);
        } else if (field === 'status' && el.tagName === 'SELECT') {
          populateSelectOptions(el, VALID_STATUSES, { allowBlank: false, currentValue: el.value });
        }
      }

      const hiddenStaff = document.getElementById('directAssignedStaff');
      if (hiddenStaff && deptSelect && !hiddenStaff.dataset.itamDeptSyncWired) {
        hiddenStaff.dataset.itamDeptSyncWired = '1';
        hiddenStaff.addEventListener('change', () => {
          const curDept = document.querySelector('#containerDynamicEditFields .dynamic-asset-input[data-field="Department" i]');
          if (curDept) syncEditDepartmentLock(curDept);
        });
      }
      if (typeof window.updateLiveDiffPreview === 'function' && !window.updateLiveDiffPreview.__itamDeptSyncPatched) {
        const origDiff = window.updateLiveDiffPreview;
        const wrappedDiff = function () {
          const curDept = document.querySelector('#containerDynamicEditFields .dynamic-asset-input[data-field="Department" i], #containerDynamicEditFields .dynamic-asset-input[data-field="Dept" i], #containerDynamicEditFields .dynamic-asset-input[data-field="User Department" i]');
          if (curDept) syncEditDepartmentLock(curDept);
          return origDiff.apply(this, arguments);
        };
        wrappedDiff.__itamDeptSyncPatched = true;
        window.updateLiveDiffPreview = wrappedDiff;
      }
    }

    // 2. Create modal (#modalCreateAsset)
    const createModal = document.getElementById('modalCreateAsset');
    if (createModal) {
      const selStatus = document.getElementById('selNewStatus');
      if (selStatus && selStatus.tagName === 'SELECT') {
        populateSelectOptions(selStatus, VALID_STATUSES, { allowBlank: false, currentValue: selStatus.value || 'Available' });
      }
      const selCond = document.getElementById('selNewCondition');
      if (selCond && selCond.tagName === 'SELECT') {
        populateSelectOptions(selCond, VALID_CONDITIONS, { allowBlank: true, blankLabel: '— Not set —', currentValue: selCond.value });
      }
      const newDept = document.getElementById('inputNewUserDept');
      if (newDept) {
        const depts = getMergedDepartments();
        if (newDept.tagName === 'SELECT') {
          populateSelectOptions(newDept, depts, { allowBlank: true, blankLabel: '— None —', currentValue: newDept.value });
        } else {
          upgradeInputToSelect(newDept, depts, { allowBlank: true, blankLabel: '— None —' });
        }
      }
    }
  }

  function refreshAllDom() {
    if (isEnhancingDom) return;
    isEnhancingDom = true;
    try {
      mountOpsStyles();
      removeLegacyTriageBar();
      removeLegacyEventDateBar();
      enhanceInventoryTable();
      enhanceStaffTable();
      injectStaffAllocationAuditButton();
      injectMonthlyReportButton();
      injectModalActionButtons();
      enhanceAssetFormDropdowns();
      enhanceFleetIntelligenceUi();
      syncBulkBarVisibility();
    } finally {
      isEnhancingDom = false;
    }
  }

  function handleRpcResult(methodName, result) {
    if (!result || result.success !== true) return;
    let dataChanged = false;
    if (Array.isArray(result.assets)) { state.assets = result.assets; dataChanged = true; }
    if (result.asset && typeof result.asset === 'object') {
      if (upsertAssetInCache(result.asset)) dataChanged = true;
    }
    if (result.oldAsset && typeof result.oldAsset === 'object') {
      if (upsertAssetInCache(result.oldAsset)) dataChanged = true;
    }
    if (result.newAsset && typeof result.newAsset === 'object') {
      if (upsertAssetInCache(result.newAsset)) dataChanged = true;
    }
    if (result.restoredItem && typeof result.restoredItem === 'object' && result.restoredItem.tag && result.restoredItem.id) {
      if (upsertAssetInCache(result.restoredItem)) dataChanged = true;
    }
    if (Array.isArray(result.staff)) {
      state.staff = result.staff;
      dataChanged = true;
    } else if (result.staff && typeof result.staff === 'object') {
      if (upsertStaffInCache(result.staff)) dataChanged = true;
    }
    if (result.settings && typeof result.settings === 'object') {
      state.settings = { ...state.settings, ...result.settings };
    }
    if (Array.isArray(result.sites)) state.settings.sites = result.sites;
    if (Array.isArray(result.locations)) state.settings.locations = result.locations;
    if (dataChanged) {
      rebuildIndexes();
      pruneSelectedIds();
    }
    queueMicrotask(refreshAllDom);
  }

  window.ITAMOps = {
    onRpcSuccess: handleRpcResult,
    syncBulkBarVisibility,
    openReceiptModal,
    openBulkEditModal,
    openOffboardingReturnModal,
    openAssetSwapModal,
    openAllocationAuditModal,
    openMonthlyCloseReportModal,
  };

  if (Array.isArray(window.__itamOpsQueue)) {
    for (const [m, r] of window.__itamOpsQueue) handleRpcResult(m, r);
    window.__itamOpsQueue = [];
  }
  if (state.assets.length === 0 && Array.isArray(window.masterAssets) && window.masterAssets.length > 0) {
    state.assets = window.masterAssets;
    if (Array.isArray(window.allStaffDirectory) && window.allStaffDirectory.length > 0 && state.staff.length === 0) {
      state.staff = window.allStaffDirectory;
    }
    rebuildIndexes();
  }

  mountOpsStyles();
  bindKeyboardShortcuts();

  // Scoped MutationObservers on workspace & modal roots (instead of observing all of document.body)
  let rafScheduled = false;
  const scheduleRefresh = () => {
    if (isEnhancingDom || rafScheduled) return;
    rafScheduled = true;
    requestAnimationFrame(() => {
      rafScheduled = false;
      refreshAllDom();
    });
  };

  const attachScopedObservers = () => {
    mountOpsStyles();
    const targetIds = ['viewAssetMaster', 'viewStaffDirectory', 'modalAsset', 'modalCreateAsset', 'modalAssetDetail'];
    for (const id of targetIds) {
      const el = document.getElementById(id);
      if (!el || el.dataset.itamOpsObserved) continue;
      el.dataset.itamOpsObserved = '1';
      const obs = new MutationObserver((records) => {
        if (isEnhancingDom) return;
        const ignoredSelector = '.itam-ops-modal-bar, .itam-ops-bulk-bar, #itam-chart-tooltip, #itam-toast-container, #badgeAssetFilterModalCount, #badgeHeaderFilterCount, #activeFiltersBar, #btnResetAssetFiltersToolbar, #modalAssetFilters';
        const relevant = records.some((r) => !r.target?.closest?.(ignoredSelector));
        if (relevant) scheduleRefresh();
      });
      const watchClass = id.startsWith('modal');
      const obsOpts = watchClass
        ? { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] }
        : { childList: true, subtree: true };
      obs.observe(el, obsOpts);
    }

    patchNativeEventDateSort();
    patchSwitchFleetSubTabForAdvanced();

    // Re-evaluate bulk bar visibility on top-nav or Asset Master inner sub-tab switches
    // without observing class mutations across the entire #viewAssetMaster subtree.
    const navRoot = document.getElementById('unifiedTopNavigation');
    if (navRoot && !navRoot.dataset.itamOpsNavWired) {
      navRoot.dataset.itamOpsNavWired = '1';
      navRoot.addEventListener('click', () => setTimeout(syncBulkBarVisibility, 40));
    }

    const assetView = document.getElementById('viewAssetMaster');
    if (assetView && !assetView.dataset.itamOpsSubtabWired) {
      assetView.dataset.itamOpsSubtabWired = '1';
      assetView.addEventListener('click', (ev) => {
        if (ev.target?.closest?.('button, [role="tab"]')) {
          setTimeout(syncBulkBarVisibility, 40);
        }
      });
    }

    for (const sid of ['sectionInventoryReport', 'sectionCapex', 'sectionHistory']) {
      const sec = document.getElementById(sid);
      if (!sec || sec.dataset.itamOpsVisObserved) continue;
      sec.dataset.itamOpsVisObserved = '1';
      const secObs = new MutationObserver(() => syncBulkBarVisibility());
      secObs.observe(sec, { attributes: true, attributeFilter: ['class'] });
    }

    refreshAllDom();
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', attachScopedObservers, { once: true });
  else attachScopedObservers();
})();
