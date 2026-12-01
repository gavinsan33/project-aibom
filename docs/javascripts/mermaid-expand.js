// Adds an expand button to every Mermaid diagram that opens it in an
// in-page overlay, scaled to fit the window. Material renders each diagram
// into a closed shadow root on a <div class="mermaid">, so the host is
// wrapped and scaled with CSS zoom rather than styled from inside.
(() => {
  const icon = (d) =>
    `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const EXPAND = icon("M5 5h5v2H7v3H5V5m9 0h5v5h-2V7h-3V5m3 9h2v5h-5v-2h3v-3m-7 3v2H5v-5h2v3h3Z");
  const CLOSE = icon("M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12 19 6.41Z");

  let open = null; // { wrap, host, trigger }

  function fit() {
    const { wrap, host } = open;
    host.style.zoom = "";
    const r = host.getBoundingClientRect();
    const pad = 48;
    const z = Math.min((wrap.clientWidth - pad) / r.width, (wrap.clientHeight - pad) / r.height);
    host.style.zoom = String(Math.max(z, 1));
  }

  function close() {
    if (!open) return;
    const { wrap, host, trigger } = open;
    wrap.classList.remove("mermaid-expanded");
    host.style.zoom = host.style.width = "";
    wrap.querySelector(".mermaid-expand").innerHTML = EXPAND;
    wrap.querySelector(".mermaid-expand").setAttribute("aria-label", "Expand diagram");
    document.documentElement.classList.remove("mermaid-lock");
    open = null;
    trigger.focus();
  }

  function expand(wrap) {
    const host = wrap.querySelector("div.mermaid");
    const btn = wrap.querySelector(".mermaid-expand");
    // Pin the width the diagram has in the page so zoom scales that layout.
    host.style.width = `${host.getBoundingClientRect().width}px`;
    wrap.classList.add("mermaid-expanded");
    document.documentElement.classList.add("mermaid-lock");
    btn.innerHTML = CLOSE;
    btn.setAttribute("aria-label", "Close diagram");
    open = { wrap, host, trigger: btn };
    fit();
    btn.focus();
  }

  function enhance(host) {
    if (host.parentElement?.classList.contains("mermaid-wrap")) return;
    const wrap = document.createElement("div");
    wrap.className = "mermaid-wrap";
    host.replaceWith(wrap);
    wrap.append(host);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "mermaid-expand";
    btn.title = "Expand diagram";
    btn.setAttribute("aria-label", "Expand diagram");
    btn.innerHTML = EXPAND;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      open?.wrap === wrap ? close() : expand(wrap);
    });
    wrap.append(btn);
    // Clicking the backdrop, outside the diagram, closes it.
    wrap.addEventListener("click", (e) => {
      if (open?.wrap === wrap && e.target === wrap) close();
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
    if (e.key === "Escape") close();
  });
  window.addEventListener("resize", () => open && fit());
})();
