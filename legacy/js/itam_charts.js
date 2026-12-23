/**
 * IT Asset Master — Lightweight Zero-Dependency SVG Charts
 * Renders interactive charts for Inventory Report
 * with responsive mobile layouts, hover/tap tooltips, and native site filter sync.
 */
(function () {
  if (window.ITAMCharts) return;

  const state = {
    assets: [],
    staff: [],
    invCollapsed: false,
  };

  const PALETTE = {
    indigo: '#4f46e5',
    emerald: '#10b981',
    amber: '#f59e0b',
    rose: '#e11d48',
    sky: '#0ea5e9',
    violet: '#8b5cf6',
    teal: '#14b8a6',
    orange: '#f97316',
    slate: '#94a3b8',
    darkSlate: '#475569',
  };

  const RETIRED_STATUSES = new Set(['sold', 'disposed', 'retired']);

  function esc(v) {
    return String(v ?? '').replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function operationalAssets(siteFilter) {
    const targetSite = siteFilter && siteFilter !== 'ALL' ? String(siteFilter).trim().toLowerCase() : '';
    return (state.assets || []).filter((a) => {
      if (!a || a.deletedAt) return false;
      const st = String(a.status || '').trim().toLowerCase();
      if (RETIRED_STATUSES.has(st)) return false;
      if (targetSite && String(a.site || '').trim().toLowerCase() !== targetSite) return false;
      return true;
    });
  }

  function normalizeSiteFilter(raw) {
    const cleaned = String(raw ?? '').replace(/^[\s\u{1F300}-\u{1FAFF}\u2600-\u27BF]+/u, '').trim();
    const low = cleaned.toLowerCase();
    if (!cleaned || low === 'all' || low === 'all sites') return 'ALL';
    return cleaned;
  }

  function getNativeInventorySiteSelect(section) {
    if (!section) return null;
    const selects = section.querySelectorAll('select');
    for (const sel of selects) {
      if (sel.closest('#itamInventoryChartsPanel')) continue;
      return sel;
    }
    return null;
  }

  function readActiveInventorySite(section) {
    const sel = getNativeInventorySiteSelect(section);
    if (sel && typeof sel.value === 'string') {
      return normalizeSiteFilter(sel.value);
    }
    const badge = document.getElementById('lblInventoryReportSiteBadge');
    if (badge && badge.textContent) {
      return normalizeSiteFilter(badge.textContent);
    }
    return 'ALL';
  }

  function wireNativeInventorySiteSync(section) {
    const sel = getNativeInventorySiteSelect(section);
    if (sel && !sel.dataset.itamChartsWired) {
      sel.dataset.itamChartsWired = '1';
      sel.addEventListener('change', () => setTimeout(renderInventoryCharts, 30));
    }
    const badge = document.getElementById('lblInventoryReportSiteBadge');
    if (badge && !badge.dataset.itamChartsObserved) {
      badge.dataset.itamChartsObserved = '1';
      const obs = new MutationObserver(() => renderInventoryCharts());
      obs.observe(badge, { childList: true, characterData: true, subtree: true });
    }
  }

  function computeAgeYears(asset) {
    if (typeof asset.ageYears === 'number' && Number.isFinite(asset.ageYears)) return asset.ageYears;
    const raw = String(asset.purchaseDate || '').trim();
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
    if (!m) return null;
    const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const diff = (Date.now() - ms) / (365.25 * 24 * 60 * 60 * 1000);
    return Math.max(0, Number(diff.toFixed(2)));
  }

  // --- Shared Floating Tooltip (Mouse Hover + Mobile Tap) ---
  let tooltipEl = null;
  let activeTapTarget = null;
  let globalDismissBound = false;

  function hideTooltip() {
    if (tooltipEl) tooltipEl.style.display = 'none';
    activeTapTarget = null;
  }

  function ensureTooltip() {
    if (tooltipEl) return tooltipEl;
    tooltipEl = document.createElement('div');
    tooltipEl.id = 'itam-chart-tooltip';
    tooltipEl.style.cssText = [
      'position:fixed', 'z-index:95', 'pointer-events:none', 'display:none',
      'background:#0f172a', 'color:#f8fafc', 'padding:7px 10px', 'border-radius:8px',
      'font-size:11px', 'line-height:1.4', 'font-family:var(--font-sans, sans-serif)',
      'box-shadow:0 10px 25px rgba(15,23,42,0.28)', 'max-width:240px', 'white-space:normal'
    ].join(';');
    document.body.appendChild(tooltipEl);
    if (!globalDismissBound) {
      globalDismissBound = true;
      document.addEventListener('click', (ev) => {
        if (!ev.target?.closest?.('[data-tip]')) hideTooltip();
      });
      window.addEventListener('scroll', hideTooltip, { passive: true, capture: true });
    }
    return tooltipEl;
  }

  function positionTipAtPoint(clientX, clientY) {
    if (!tooltipEl || tooltipEl.style.display === 'none') return;
    const pad = 12;
    const x = Math.min(window.innerWidth - tooltipEl.offsetWidth - pad, clientX + pad);
    const y = Math.min(window.innerHeight - tooltipEl.offsetHeight - pad, clientY + pad);
    tooltipEl.style.left = Math.max(pad, x) + 'px';
    tooltipEl.style.top = Math.max(pad, y) + 'px';
  }

  function bindTooltips(root) {
    const tip = ensureTooltip();
    root.querySelectorAll('[data-tip]').forEach((el) => {
      el.addEventListener('mouseenter', (ev) => {
        tip.innerHTML = el.getAttribute('data-tip') || '';
        tip.style.display = 'block';
        positionTipAtPoint(ev.clientX, ev.clientY);
      });
      el.addEventListener('mousemove', (ev) => positionTipAtPoint(ev.clientX, ev.clientY));
      el.addEventListener('mouseleave', () => {
        if (activeTapTarget !== el) hideTooltip();
      });
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (activeTapTarget === el && tip.style.display === 'block') {
          hideTooltip();
          return;
        }
        activeTapTarget = el;
        tip.innerHTML = el.getAttribute('data-tip') || '';
        tip.style.display = 'block';
        const rect = el.getBoundingClientRect();
        positionTipAtPoint(rect.left + rect.width / 2, rect.top);
      });
    });
  }

  // --- SVG Chart Primitives ---
  function renderDonutCard({ title, subtitle, slices, centerTop, centerBottom }) {
    const total = slices.reduce((s, x) => s + x.value, 0);
    const size = 148;
    const cx = size / 2;
    const cy = size / 2;
    const r = 52;
    const stroke = 20;
    const circ = 2 * Math.PI * r;

    let offset = 0;
    const arcs = total > 0
      ? slices
          .filter((s) => s.value > 0)
          .map((s) => {
            const pct = (s.value / total) * 100;
            const dash = (s.value / total) * circ;
            const seg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.color}" stroke-width="${stroke}" stroke-dasharray="${dash.toFixed(2)} ${(circ - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" class="itam-chart-interactive" data-tip="<strong>${esc(s.label)}</strong><br/>${s.value.toLocaleString()} device(s) · ${pct.toFixed(1)}%"></circle>`;
            offset += dash;
            return seg;
          })
          .join('')
      : `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#e2e8f0" stroke-width="${stroke}"></circle>`;

    const legend = slices
      .filter((s) => s.value > 0)
      .slice(0, 6)
      .map((s) => {
        const pct = total > 0 ? Math.round((s.value / total) * 100) : 0;
        return `
          <div class="itam-chart-interactive" style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;padding:3px 4px;border-radius:6px;" data-tip="<strong>${esc(s.label)}</strong>: ${s.value.toLocaleString()} (${pct}%)">
            <span style="display:flex;align-items:center;gap:6px;min-width:0;color:#334155;">
              <span style="width:9px;height:9px;border-radius:3px;background:${s.color};flex-shrink:0;"></span>
              <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(s.label)}</span>
            </span>
            <span style="font-weight:700;color:#0f172a;font-variant-numeric:tabular-nums;white-space:nowrap;">${s.value} <span style="font-weight:500;color:#64748b;">(${pct}%)</span></span>
          </div>`;
      })
      .join('');

    return `
      <div class="itam-chart-card">
        <div class="itam-chart-head">
          <div class="itam-chart-title">${esc(title)}</div>
          <div class="itam-chart-sub">${esc(subtitle)}</div>
        </div>
        <div class="itam-donut-layout">
          <div style="position:relative;width:${size}px;height:${size}px;flex-shrink:0;">
            <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${arcs}</svg>
            <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none;text-align:center;">
              <div style="font-size:18px;font-weight:800;color:#0f172a;line-height:1.1;font-variant-numeric:tabular-nums;">${esc(centerTop)}</div>
              <div style="font-size:10px;font-weight:600;color:#64748b;margin-top:2px;">${esc(centerBottom)}</div>
            </div>
          </div>
          <div style="flex:1;min-width:140px;width:100%;display:flex;flex-direction:column;gap:2px;">
            ${legend || '<div style="font-size:11px;color:#94a3b8;">No data in current scope.</div>'}
          </div>
        </div>
      </div>`;
  }

  function renderHorizontalBarCard({ title, subtitle, rows, maxItems = 7 }) {
    const visible = rows.slice(0, maxItems);
    const maxVal = Math.max(1, ...visible.map((r) => r.total));
    const totalAll = rows.reduce((s, r) => s + r.total, 0);

    const bars = visible.length
      ? visible
          .map((r) => {
            const widthPct = Math.max(2, Math.round((r.total / maxVal) * 100));
            const sharePct = totalAll > 0 ? ((r.total / totalAll) * 100).toFixed(1) : '0.0';
            const segments = Array.isArray(r.segments) && r.segments.length
              ? r.segments
                  .filter((seg) => seg.value > 0)
                  .map((seg) => {
                    const segW = (seg.value / Math.max(1, r.total)) * 100;
                    return `<div class="itam-chart-interactive" style="width:${segW.toFixed(2)}%;height:100%;background:${seg.color};" data-tip="<strong>${esc(r.label)} — ${esc(seg.label)}</strong><br/>${seg.value} of ${r.total} (${Math.round(segW)}%)"></div>`;
                  })
                  .join('')
              : `<div class="itam-chart-interactive" style="width:100%;height:100%;background:${r.color || PALETTE.indigo};" data-tip="<strong>${esc(r.label)}</strong><br/>${r.total} device(s) · ${sharePct}% of total"></div>`;

            return `
              <div style="display:flex;flex-direction:column;gap:3px;">
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;gap:8px;">
                  <span style="font-weight:600;color:#334155;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(r.label)}</span>
                  <span style="font-weight:700;color:#0f172a;font-variant-numeric:tabular-nums;white-space:nowrap;">${esc(r.rightLabel || String(r.total))}</span>
                </div>
                <div style="height:10px;background:#e2e8f0;border-radius:999px;overflow:hidden;">
                  <div style="width:${widthPct}%;height:100%;display:flex;border-radius:999px;overflow:hidden;">${segments}</div>
                </div>
              </div>`;
          })
          .join('')
      : '<div style="font-size:11px;color:#94a3b8;padding:18px 0;text-align:center;">No records available.</div>';

    const legendHtml = visible[0]?.segments
      ? `<div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:8px;font-size:10px;color:#475569;">
          ${visible[0].segments.map((s) => `<span style="display:inline-flex;align-items:center;gap:4px;"><span style="width:8px;height:8px;border-radius:2px;background:${s.color};"></span>${esc(s.label)}</span>`).join('')}
        </div>`
      : '';

    return `
      <div class="itam-chart-card">
        <div class="itam-chart-head">
          <div class="itam-chart-title">${esc(title)}</div>
          <div class="itam-chart-sub">${esc(subtitle)}</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px;">${bars}</div>
        ${legendHtml}
      </div>`;
  }

  function renderVerticalBarCard({ title, subtitle, buckets }) {
    const maxVal = Math.max(1, ...buckets.map((b) => b.value));
    const total = buckets.reduce((s, b) => s + b.value, 0);
    const cols = buckets
      .map((b) => {
        const hPct = b.value > 0 ? Math.max(6, Math.round((b.value / maxVal) * 100)) : 2;
        const pct = total > 0 ? ((b.value / total) * 100).toFixed(1) : '0.0';
        return `
          <div class="itam-chart-interactive" style="flex:1;min-width:46px;display:flex;flex-direction:column;align-items:center;gap:4px;" data-tip="<strong>${esc(b.label)}</strong><br/>${b.value} device(s) · ${pct}%">
            <div style="font-size:11px;font-weight:700;color:#0f172a;font-variant-numeric:tabular-nums;">${b.value}</div>
            <div style="width:100%;max-width:40px;height:96px;background:#e2e8f0;border-radius:6px;display:flex;align-items:flex-end;overflow:hidden;">
              <div style="width:100%;height:${hPct}%;background:${b.color};border-radius:6px 6px 0 0;transition:height 200ms;"></div>
            </div>
            <div style="font-size:10px;font-weight:600;color:#475569;text-align:center;line-height:1.2;white-space:nowrap;">${esc(b.shortLabel || b.label)}</div>
          </div>`;
      })
      .join('');

    return `
      <div class="itam-chart-card">
        <div class="itam-chart-head">
          <div class="itam-chart-title">${esc(title)}</div>
          <div class="itam-chart-sub">${esc(subtitle)}</div>
        </div>
        <div class="itam-vbar-scroll">${cols}</div>
      </div>`;
  }

  // --- Shared Styles ---
  function mountChartStyles() {
    if (!document.head || document.getElementById('itam-charts-style')) return;
    const style = document.createElement('style');
    style.id = 'itam-charts-style';
    style.textContent = `
      .itam-charts-wrap { background:#fff; border:1px solid #e2e8f0; border-radius:14px; padding:14px 16px; box-shadow:0 1px 2px rgba(15,23,42,0.03); }
      .itam-charts-toolbar { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; }
      .itam-charts-grid { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:12px; margin-top:12px; }
      @media (max-width: 960px) { .itam-charts-grid { grid-template-columns:1fr; } }
      .itam-chart-card { background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:12px 14px; min-width:0; transition:border-color 140ms ease, box-shadow 140ms ease; }
      .itam-chart-card:hover { border-color:#cbd5e1; box-shadow:0 4px 12px rgba(15,23,42,0.04); }
      .itam-chart-head { display:flex; align-items:baseline; justify-content:space-between; gap:8px; flex-wrap:wrap; }
      .itam-chart-title { font-size:12px; font-weight:800; color:#0f172a; letter-spacing:-0.01em; }
      .itam-chart-sub { font-size:10px; font-weight:600; color:#64748b; }
      .itam-chart-interactive { cursor:pointer; transition:opacity 120ms ease; }
      .itam-chart-interactive:hover { opacity:0.86; }
      .itam-donut-layout { display:flex; align-items:center; gap:16px; margin-top:10px; }
      .itam-vbar-scroll { display:flex; align-items:flex-end; justify-content:space-between; gap:8px; margin-top:10px; padding-top:4px; overflow-x:auto; -webkit-overflow-scrolling:touch; }
      @media (max-width: 640px) {
        .itam-charts-wrap { padding:12px; }
        .itam-donut-layout { flex-direction:column; align-items:center; gap:12px; }
      }
    `;
    document.head.appendChild(style);
  }

  // --- Inventory Report Charts (synced with native Inventory Report site filter) ---
  function renderInventoryCharts() {
    document.getElementById('itamFleetChartsPanel')?.remove();
    const section = document.getElementById('sectionInventoryReport');
    if (!section) return;
    mountChartStyles();
    wireNativeInventorySiteSync(section);

    let host = document.getElementById('itamInventoryChartsPanel');
    if (!host) {
      host = document.createElement('div');
      host.id = 'itamInventoryChartsPanel';
      host.className = 'itam-charts-wrap';
      const firstChild = section.firstElementChild;
      if (firstChild && firstChild.nextSibling) {
        section.insertBefore(host, firstChild.nextSibling);
      } else {
        section.prepend(host);
      }
    }

    const activeSite = readActiveInventorySite(section);
    const items = operationalAssets(activeSite);

    // 1. Status Breakdown
    const statusBuckets = {
      'Checked out': 0,
      'Available': 0,
      'In repair': 0,
      'Broken': 0,
      'Lost': 0,
      'Other': 0,
    };
    for (const a of items) {
      const s = String(a.status || 'Other').trim();
      if (Object.hasOwn(statusBuckets, s)) statusBuckets[s] += 1;
      else statusBuckets.Other += 1;
    }
    const deployedPct = items.length ? Math.round((statusBuckets['Checked out'] / items.length) * 100) : 0;
    const statusCard = renderDonutCard({
      title: 'Operational Status Breakdown',
      subtitle: `${items.length} active devices`,
      centerTop: `${deployedPct}%`,
      centerBottom: 'Deployed',
      slices: [
        { label: 'Checked out', value: statusBuckets['Checked out'], color: PALETTE.indigo },
        { label: 'Available (Spare)', value: statusBuckets['Available'], color: PALETTE.emerald },
        { label: 'In repair', value: statusBuckets['In repair'], color: PALETTE.amber },
        { label: 'Broken', value: statusBuckets['Broken'], color: PALETTE.rose },
        { label: 'Lost', value: statusBuckets['Lost'], color: PALETTE.darkSlate },
        { label: 'Other', value: statusBuckets['Other'], color: PALETTE.violet },
      ],
    });

    // 2. Site Capacity & Deployment (Stacked)
    const siteMap = new Map();
    for (const a of items) {
      const site = String(a.site || 'Unspecified').trim() || 'Unspecified';
      if (!siteMap.has(site)) siteMap.set(site, { label: site, deployed: 0, available: 0, attention: 0, total: 0 });
      const row = siteMap.get(site);
      row.total += 1;
      if (a.status === 'Checked out') row.deployed += 1;
      else if (a.status === 'Available') row.available += 1;
      else row.attention += 1;
    }
    const siteRows = [...siteMap.values()]
      .sort((a, b) => b.total - a.total)
      .map((r) => ({
        label: r.label,
        total: r.total,
        rightLabel: `${r.total} (${Math.round((r.deployed / Math.max(1, r.total)) * 100)}% used)`,
        segments: [
          { label: 'Checked out', value: r.deployed, color: PALETTE.indigo },
          { label: 'Available', value: r.available, color: PALETTE.emerald },
          { label: 'Attention', value: r.attention, color: PALETTE.rose },
        ],
      }));
    const siteCard = renderHorizontalBarCard({
      title: 'Site Capacity & Deployment',
      subtitle: 'Assigned vs spare buffer by office',
      rows: siteRows,
      maxItems: 7,
    });

    // 3. Category Mix
    const catMap = new Map();
    for (const a of items) {
      const cat = String(a.category || 'Other').trim() || 'Other';
      catMap.set(cat, (catMap.get(cat) || 0) + 1);
    }
    const catColors = [PALETTE.teal, PALETTE.indigo, PALETTE.sky, PALETTE.violet, PALETTE.amber, PALETTE.emerald, PALETTE.slate];
    const catRows = [...catMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([label, total], idx) => ({
        label,
        total,
        color: catColors[idx % catColors.length],
        rightLabel: `${total} (${items.length ? Math.round((total / items.length) * 100) : 0}%)`,
      }));
    const catCard = renderHorizontalBarCard({
      title: 'Device Category Mix',
      subtitle: `${catMap.size} categories`,
      rows: catRows,
      maxItems: 7,
    });

    // 4. Fleet Age Distribution
    const ageBuckets = [
      { label: 'Under 1 year (New)', shortLabel: '<1y', value: 0, color: PALETTE.emerald },
      { label: '1 to 2 years', shortLabel: '1–2y', value: 0, color: PALETTE.sky },
      { label: '2 to 3 years', shortLabel: '2–3y', value: 0, color: PALETTE.indigo },
      { label: '3 to 4 years', shortLabel: '3–4y', value: 0, color: PALETTE.amber },
      { label: '4+ years (Aging/EOL)', shortLabel: '4y+', value: 0, color: PALETTE.rose },
      { label: 'No purchase date', shortLabel: 'Unknown', value: 0, color: PALETTE.slate },
    ];
    for (const a of items) {
      const age = computeAgeYears(a);
      if (age === null) ageBuckets[5].value += 1;
      else if (age < 1) ageBuckets[0].value += 1;
      else if (age < 2) ageBuckets[1].value += 1;
      else if (age < 3) ageBuckets[2].value += 1;
      else if (age < 4) ageBuckets[3].value += 1;
      else ageBuckets[4].value += 1;
    }
    const ageCard = renderVerticalBarCard({
      title: 'Fleet Age Distribution',
      subtitle: 'Based on purchase date',
      buckets: ageBuckets,
    });

    const scopeLabel = activeSite === 'ALL' ? 'All Sites' : activeSite;
    host.innerHTML = `
      <div class="itam-charts-toolbar">
        <div>
          <div style="font-size:13px;font-weight:800;color:#0f172a;">Visual Inventory Analytics</div>
          <div style="font-size:11px;color:#64748b;">Scope: ${esc(scopeLabel)} · Hover or tap any bar or slice for exact counts and percentages</div>
        </div>
        <button type="button" id="btnItamToggleInvCharts" style="padding:5px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:11px;font-weight:600;color:#334155;background:#f8fafc;cursor:pointer;">${state.invCollapsed ? 'Show Charts' : 'Hide Charts'}</button>
      </div>
      ${state.invCollapsed ? '' : `<div class="itam-charts-grid">${statusCard}${siteCard}${catCard}${ageCard}</div>`}`;

    host.querySelector('#btnItamToggleInvCharts')?.addEventListener('click', () => {
      state.invCollapsed = !state.invCollapsed;
      renderInventoryCharts();
    });
    bindTooltips(host);
  }

  function renderAll() {
    try { renderInventoryCharts(); } catch (e) { console.warn('[ITAMCharts] inventory render error:', e); }
  }

  window.ITAMCharts = {
    onRpcSuccess(methodName, result) {
      if (!result || result.success === false) return;
      if (['fetchAssetMasterFullData', 'getAssetMasterInitialData', 'fetchAssetMasterSyncData'].includes(methodName)) {
        if (Array.isArray(result.assets)) state.assets = result.assets;
        if (Array.isArray(result.staff)) state.staff = result.staff;
        renderAll();
      }
    },
    refresh: renderAll,
  };

  // Re-render when switching to Inventory Report or when legacy global masterAssets is already populated
  const bootstrap = () => {
    if (Array.isArray(window.__itamChartsQueue) && window.__itamChartsQueue.length) {
      const queued = window.__itamChartsQueue.splice(0);
      for (const [m, r] of queued) window.ITAMCharts.onRpcSuccess(m, r);
    }
    if (Array.isArray(window.masterAssets) && window.masterAssets.length && !state.assets.length) {
      state.assets = window.masterAssets;
    }
    renderAll();
    document.addEventListener('click', (ev) => {
      const btn = ev.target?.closest?.('#tabBtnInventory');
      if (btn) setTimeout(renderAll, 120);
    });
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  else bootstrap();
})();
