/* DP-03: progressive visual motion, independent of the demo model and form lifecycle. */
"use strict";
(() => {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const active = new Set();
  const running = new WeakMap();
  function animate(el, frames, duration) {
    if (!el || reduced.matches || typeof el.animate !== "function") return;
    running.get(el)?.cancel();
    const motion = el.animate(frames, { duration, easing: "cubic-bezier(.2,.75,.25,1)" });
    running.set(el, motion);
    active.add(motion);
    const cleanup = () => {
      active.delete(motion);
      if (running.get(el) === motion) running.delete(el);
    };
    motion.addEventListener("finish", cleanup, { once: true });
    motion.addEventListener("cancel", cleanup, { once: true });
  }
  reduced.addEventListener("change", () => {
    if (reduced.matches) for (const motion of active) motion.cancel();
  });
  const entrance = [{ opacity: .65, transform: "translateY(6px)" }, { opacity: 1, transform: "translateY(0)" }];
  let intent = null;
  document.addEventListener("click", event => {
    intent = null;
    const button = event.target.closest?.("button");
    if (!button) return;
    if (button.dataset.view && button.getAttribute("aria-current") !== "page") {
      intent = { view: button.dataset.view };
    } else if (button.dataset.action === "detail-tab") {
      const current = document.querySelector("[data-detail-panel]:not([hidden])");
      if (current && current.dataset.detailPanel !== button.dataset.id) intent = { tab: button.dataset.id };
    }
  }, true);
  document.addEventListener("click", () => {
    const next = intent;
    intent = null;
    if (!next || reduced.matches) return;
    if (next.view) {
      const selected = document.querySelector('[data-view][aria-current="page"]');
      if (selected?.dataset.view !== next.view) return;
      animate(document.getElementById("workspace"), entrance, 230);
      if (next.view === "overview") animateOverview(false);
      if (next.view === "fleet") {
        document.querySelectorAll("#workspace .bar i").forEach(bar =>
          animate(bar, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], 550));
      }
    } else if (next.tab) {
      const current = document.querySelector("[data-detail-panel]:not([hidden])");
      if (current?.dataset.detailPanel === next.tab) animate(current, entrance, 180);
    }
  });
  function animateOverview(enter) {
    const hero = document.querySelector(".home-hero");
    if (!hero) return;
    if (enter) animate(hero, entrance, 230);
    document.querySelectorAll(".home-segment").forEach(segment =>
      animate(segment, [{ transform: "scaleX(.05)" }, { transform: "scaleX(1)" }], 420));
  }
  animateOverview(true);
})();
