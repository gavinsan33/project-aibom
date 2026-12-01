// Adds an expand button to every Mermaid diagram that opens it in an
// in-page overlay where it can be zoomed and panned. Material renders each
// diagram into a closed shadow root on a <div class="mermaid">, so the host
// is wrapped and moved with a CSS transform rather than styled from inside.
(() => {
  const icon = (d) =>
    `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const ICONS = {
    expand: icon("M5 5h5v2H7v3H5V5m9 0h5v5h-2V7h-3V5m3 9h2v5h-5v-2h3v-3m-7 3v2H5v-5h2v3h3Z"),
    close: icon("M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12 19 6.41Z"),
    in: icon("M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2Z"),
    out: icon("M19 13H5v-2h14v2Z"),
    fit: icon("M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6M3 5a2 2 0 0 1 2-2h4v2H5v4H3V5m0 10h2v4h4v2H5a2 2 0 0 1-2-2v-4m12 4h4v-4h2v4a2 2 0 0 1-2 2h-4v-2m4-16a2 2 0 0 1 2 2v4h-2V5h-4V3h4Z"),
  };
  const MAX_ZOOM = 8;
  const STEP = 1.25;

  // The open diagram: wrap, host, trigger button, transform (x, y, s), the
  // fit-to-window scale, and active pointers for dragging and pinching.
  let open = null;

  const apply = () => {
    const { host, x, y, s } = open;
    host.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
  };

  function fit() {
    const { wrap, w, h } = open;
    const pad = 48;
    const s = Math.min((wrap.clientWidth - pad) / w, (wrap.clientHeight - pad) / h);
    Object.assign(open, { fitScale: s, s, x: (wrap.clientWidth - w * s) / 2, y: (wrap.clientHeight - h * s) / 2 });
    apply();
  }

  // Zoom by factor f keeping the point (cx, cy), in overlay coordinates, still.
  function zoomAt(f, cx, cy) {
    const min = Math.min(open.fitScale, 1) / 2;
    const s = Math.min(Math.max(open.s * f, min), MAX_ZOOM);
    open.x = cx - ((cx - open.x) * s) / open.s;
    open.y = cy - ((cy - open.y) * s) / open.s;
    open.s = s;
    apply();
  }
  const zoomCenter = (f) => zoomAt(f, open.wrap.clientWidth / 2, open.wrap.clientHeight / 2);

  function button(cls, label, svg, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = cls;
    b.title = label;
    b.setAttribute("aria-label", label);
    b.innerHTML = svg;
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      onClick();
    });
    return b;
  }

  function close() {
    if (!open) return;
    const { wrap, host, trigger } = open;
    wrap.classList.remove("mermaid-expanded");
    host.style.transform = host.style.width = "";
    trigger.innerHTML = ICONS.expand;
    trigger.title = "Expand diagram";
    trigger.setAttribute("aria-label", "Expand diagram");
    document.documentElement.classList.remove("mermaid-lock");
    open = null;
    trigger.focus();
  }

  function expand(wrap) {
    close();
    const host = wrap.querySelector("div.mermaid");
    const trigger = wrap.querySelector(".mermaid-expand");
    // Pin the size the diagram has in the page; the transform scales that.
    const r = host.getBoundingClientRect();
    host.style.width = `${r.width}px`;
    wrap.classList.add("mermaid-expanded");
    document.documentElement.classList.add("mermaid-lock");
    trigger.innerHTML = ICONS.close;
    trigger.title = "Close diagram";
    trigger.setAttribute("aria-label", "Close diagram");
    open = { wrap, host, trigger, w: r.width, h: r.height, pointers: new Map() };
    fit();
    trigger.focus();
  }

  function enhance(host) {
    if (host.parentElement?.classList.contains("mermaid-wrap")) return;
    const wrap = document.createElement("div");
    wrap.className = "mermaid-wrap";
    host.replaceWith(wrap);
    wrap.append(host);

    const tools = document.createElement("div");
    tools.className = "mermaid-tools";
    tools.append(
      button("mermaid-zoom", "Zoom in", ICONS.in, () => zoomCenter(STEP)),
      button("mermaid-zoom", "Zoom out", ICONS.out, () => zoomCenter(1 / STEP)),
      button("mermaid-zoom", "Fit to window", ICONS.fit, fit),
      button("mermaid-expand", "Expand diagram", ICONS.expand, () =>
        open?.wrap === wrap ? close() : expand(wrap)),
    );
    wrap.append(tools);

    wrap.addEventListener("wheel", (e) => {
      if (open?.wrap !== wrap) return;
      e.preventDefault();
      // Trackpad pinches arrive as ctrl+wheel with small deltas.
      const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002));
      const b = wrap.getBoundingClientRect();
      zoomAt(f, e.clientX - b.left, e.clientY - b.top);
    }, { passive: false });

    // Drag to pan with one pointer, pinch to zoom with two.
    wrap.addEventListener("pointerdown", (e) => {
      if (open?.wrap !== wrap || e.target.closest("button")) return;
      try {
        wrap.setPointerCapture(e.pointerId);
      } catch {
        // Not an active pointer (synthetic event); panning still works.
      }
      open.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      open.moved = false;
      wrap.classList.add("mermaid-dragging");
    });
    wrap.addEventListener("pointermove", (e) => {
      const p = open?.wrap === wrap && open.pointers.get(e.pointerId);
      if (!p) return;
      const pts = [...open.pointers.values()];
      if (pts.length === 2) {
        const other = pts.find((q) => q !== p);
        const before = Math.hypot(p.x - other.x, p.y - other.y);
        const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
        const b = wrap.getBoundingClientRect();
        if (before > 0) zoomAt(after / before, (e.clientX + other.x) / 2 - b.left, (e.clientY + other.y) / 2 - b.top);
      } else {
        open.x += e.clientX - p.x;
        open.y += e.clientY - p.y;
        apply();
      }
      if (Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y) > 2) open.moved = true;
      p.x = e.clientX;
      p.y = e.clientY;
    });
    const release = (e) => {
      if (open?.wrap !== wrap) return;
      open.pointers.delete(e.pointerId);
      if (!open.pointers.size) wrap.classList.remove("mermaid-dragging");
    };
    wrap.addEventListener("pointerup", release);
    wrap.addEventListener("pointercancel", release);

    wrap.addEventListener("dblclick", (e) => {
      if (open?.wrap === wrap && !e.target.closest("button")) fit();
    });
  }

  // Diagrams render asynchronously and again after instant navigation, so
  // watch for Material's shadow hosts (a <div>; the source is a <pre>).
  const scan = () => document.querySelectorAll("div.mermaid").forEach(enhance);
  new MutationObserver(() => {
    if (open && !open.wrap.isConnected) {
      document.documentElement.classList.remove("mermaid-lock");
      open = null;
    }
    scan();
  }).observe(document.body, { childList: true, subtree: true });
  scan();

  document.addEventListener("keydown", (e) => {
    if (!open) return;
    const pan = 60;
    const keys = {
      Escape: close,
      "+": () => zoomCenter(STEP),
      "=": () => zoomCenter(STEP),
      "-": () => zoomCenter(1 / STEP),
      0: fit,
      ArrowLeft: () => { open.x += pan; apply(); },
      ArrowRight: () => { open.x -= pan; apply(); },
      ArrowUp: () => { open.y += pan; apply(); },
      ArrowDown: () => { open.y -= pan; apply(); },
    };
    if (keys[e.key] && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      keys[e.key]();
    }
  });
  window.addEventListener("resize", () => open && fit());
})();
