/* DP-11 — progressive, explicit-interaction motion. Never owns application state. */
"use strict";
(() => {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const active = new Set();
  const running = new WeakMap();
  const tokens = getComputedStyle(document.documentElement);
  const duration = (name, fallback) => {
    const raw = tokens.getPropertyValue(name).trim();
    const ms = /^\d+(?:\.\d+)?ms$/.test(raw) ? parseFloat(raw) : fallback;
    return Math.max(0, Math.min(ms, 700));
  };
  const timing = {
    page: duration("--motion-page", 220),
    panel: duration("--motion-panel", 180),
    chart: duration("--motion-chart", 480),
    layout: duration("--motion-layout", 170)
  };
  const easing = tokens.getPropertyValue("--demo-ease").trim() || "cubic-bezier(.2,.75,.25,1)";
  const entrance = [{ opacity: .78, transform: "translateY(5px)" }, { opacity: 1, transform: "translateY(0)" }];
  const panelEntrance = [{ opacity: .85, transform: "translateY(3px)" }, { opacity: 1, transform: "translateY(0)" }];
  const distribution = [{ transform: "scaleX(.08)" }, { transform: "scaleX(1)" }];
  function animate(el, frames, ms) {
    if (!el?.isConnected || reduced.matches || !ms || typeof el.animate !== "function") return;
    running.get(el)?.cancel();
    let motion;
    try { motion = el.animate(frames, { duration: ms, easing, fill: "none" }); }
    catch { return; } // Visual enhancement must not interrupt application operations.
    running.set(el, motion);
    active.add(motion);
    const cleanup = () => {
      active.delete(motion);
      if (running.get(el) === motion) running.delete(el);
    };
    motion.addEventListener("finish", cleanup, { once: true });
    motion.addEventListener("cancel", cleanup, { once: true });
  }
  const cancelAll = () => {
    for (const motion of [...active]) motion.cancel();
  };
  const onPreference = () => { if (reduced.matches) cancelAll(); };
  if (typeof reduced.addEventListener === "function") reduced.addEventListener("change", onPreference);
  else if (typeof reduced.addListener === "function") reduced.addListener(onPreference);

  function animateCharts(page) {
    const selector = page === "fleet" ? "#workspace .bar i" :
      ["overview", "report"].includes(page) ? "#workspace .home-segment" : null;
    if (!selector) return;
    document.querySelectorAll(selector).forEach(bar => animate(bar, distribution, timing.chart));
  }
  const activeView = () => document.querySelector('.sidebar [data-view][aria-current="page"]')?.dataset.view;
  const activePanel = () => document.querySelector("[data-detail-panel]:not([hidden])");
  let intent = null;
  document.addEventListener("click", event => {
    intent = null;
    const button = event.target.closest?.("button");
    if (!button || button.disabled || reduced.matches) return;
    if (button.dataset.view && button.dataset.view !== activeView()) {
      intent = { type: "page", target: button.dataset.view };
    } else if (button.dataset.action === "detail-tab") {
      const target = button.dataset.id;
      if (activePanel()?.dataset.detailPanel !== target) intent = { type: "panel", target };
    } else if (button.dataset.action === "inventory-layout" && button.getAttribute("aria-pressed") !== "true") {
      intent = { type: "layout", target: button.dataset.id };
    }
  }, true);
  // Loaded after app.js: observe the completed synchronous action, not the input intent alone.
  document.addEventListener("click", () => {
    const next = intent;
    intent = null;
    if (!next || reduced.matches) return;
    if (next.type === "page") {
      if (activeView() !== next.target) return;
      cancelAll();
      animate(document.getElementById("workspace"), entrance, timing.page);
      animateCharts(next.target);
    } else if (next.type === "panel") {
      const current = activePanel();
      if (current?.dataset.detailPanel === next.target) animate(current, panelEntrance, timing.panel);
    } else if (next.type === "layout") {
      const selected = document.querySelector('.inventory-layout-toggle [aria-pressed="true"]');
      if (selected?.dataset.id !== next.target) return;
      const target = document.querySelector(next.target === "cards" ? "#workspace .asset-grid" : "#workspace .inventory-panel .table-wrap");
      animate(target, panelEntrance, timing.layout);
    }
  });

  // If the user starts typing, stop a still-running presentation animation immediately.
  // Do not animate search, filtering, saves, or form updates.
  document.addEventListener("input", cancelAll, true);
  if (activeView() === "overview") {
    animate(document.querySelector(".home-hero"), entrance, timing.page);
    animateCharts("overview");
  }
})();
