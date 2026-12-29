import React, { useEffect, useId, useRef, useState } from "react";
import { Home, GraduationCap, CalendarCheck, Search } from "lucide-react";
import "./glass-nav.css";

// Barra inferior flutuante Liquid Glass "name pill": pílula de vidro com
// ícone + nome de cada seção visíveis, lente ativa em pílula de vidro claro
// e refração real nas bordas (SVG feDisplacementMap com mapa de
// deslocamento gerado por canvas: só a faixa da borda dobra a luz, o centro
// fica limpo). Fluidez: a lente é movida direto no DOM via
// requestAnimationFrame + translate3d, sem re-render a cada movimento.
// Onde backdrop-filter:url() não é suportado (Safari), cai para o blur
// saturado — mesmo visual, sem a dobra de luz da borda.
const ITEMS = [
  { page: "Início", label: "Visão geral", short: "Início", Icon: Home },
  { page: "Notas", label: "Matérias", short: "Matérias", Icon: GraduationCap },
  { page: "Planejamento", label: "Planejamento geral", short: "Plano", Icon: CalendarCheck },
  { page: "Busca", label: "Buscar", short: "Buscar", Icon: Search },
  { page: "Configurações", label: "Configurações", short: "Perfil", avatar: true },
];
const clampPos = (v) => Math.min(Math.max(v, 0), ITEMS.length - 1);

// Mapa de deslocamento da pílula: cinza neutro no centro (sem distorção) e
// vetor apontando para fora na faixa da borda, mais forte bem na extremidade
// — é isso que "dobra" o fundo nas bordas como vidro de verdade.
function makeDisplacementMap(w, h, band) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(w, h);
  const r = Math.min(h / 2, w / 2);
  const cx = w / 2;
  const cy = h / 2;
  const hx = w / 2 - r;
  const hy = h / 2 - r;
  const sdf = (x, y) => {
    const qx = Math.abs(x - cx) - hx;
    const qy = Math.abs(y - cy) - hy;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = sdf(x + 0.5, y + 0.5);
      let R = 128;
      let G = 128;
      if (d < 0 && d > -band) {
        const s = Math.pow(1 + d / band, 1.4);
        const e = 1.2;
        let nx = sdf(x + e, y) - sdf(x - e, y);
        let ny = sdf(x, y + e) - sdf(x, y - e);
        const m = Math.hypot(nx, ny) || 1;
        nx /= m;
        ny /= m;
        R = 128 + 127 * nx * s;
        G = 128 + 127 * ny * s;
      }
      const i = (y * w + x) * 4;
      img.data[i] = R;
      img.data[i + 1] = G;
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

export default function GlassNav({ active, subjects = [], onNavigate }) {
  const navRef = useRef(null);
  const indicatorRef = useRef(null);
  const lensRef = useRef(null);
  const glassMapRef = useRef(null);
  const lensMapRef = useRef(null);
  const dragRef = useRef(null);
  const rafRef = useRef(0);
  const suppressClickRef = useRef(false);
  const [dragIndex, setDragIndex] = useState(-1); // só muda ao cruzar de botão
  const [refract, setRefract] = useState(false);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const glassFilterId = `gn-glass-${uid}`;
  const lensFilterId = `gn-lens-${uid}`;
  const activeIndex = ITEMS.findIndex(
    (item) => item.page === active || (item.page === "Notas" && subjects.includes(active))
  );

  // Gera os mapas no tamanho real da barra/lente e liga a refração só onde
  // o navegador suporta backdrop-filter com url() (Chrome/Android sim).
  useEffect(() => {
    if (!window.CSS || !CSS.supports("backdrop-filter", "url(#x)")) return;
    if (window.matchMedia("(prefers-reduced-transparency: reduce)").matches) return;
    let timer = 0;
    const apply = () => {
      const nav = navRef.current;
      const lens = lensRef.current;
      const gm = glassMapRef.current;
      const lm = lensMapRef.current;
      if (!nav || !lens || !gm || !lm) return;
      const nr = nav.getBoundingClientRect();
      const lr = lens.getBoundingClientRect();
      if (nr.width < 10 || lr.width < 10) return;
      gm.setAttribute("href", makeDisplacementMap(Math.round(nr.width), Math.round(nr.height), 17));
      gm.setAttribute("width", nr.width);
      gm.setAttribute("height", nr.height);
      lm.setAttribute("href", makeDisplacementMap(Math.round(lr.width), Math.round(lr.height), 13));
      lm.setAttribute("width", lr.width);
      lm.setAttribute("height", lr.height);
      setRefract(true);
    };
    apply();
    const onResize = () => {
      clearTimeout(timer);
      timer = setTimeout(apply, 160);
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, []);

  const go = (page) => {
    onNavigate(page);
    window.scrollTo({ top: 0, behavior: "auto" });
  };
  const itemWidth = () => {
    const el = navRef.current;
    if (!el) return 1;
    const pad = parseFloat(getComputedStyle(el).paddingLeft) || 7;
    return (el.clientWidth - pad * 2) / ITEMS.length;
  };
  const posFromX = (clientX) => {
    const el = navRef.current;
    const r = el.getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(el).paddingLeft) || 7;
    return clampPos((clientX - r.left - pad) / itemWidth() - 0.5);
  };
  // Aplica a posição da lente direto no DOM, 1x por frame.
  const paint = () => {
    rafRef.current = 0;
    const d = dragRef.current;
    const ind = indicatorRef.current;
    if (!d || !ind) return;
    ind.style.transform = `translate3d(${d.pos * 100}%,0,0)`;
    if (lensRef.current) {
      lensRef.current.style.transform = `scaleX(${d.stretch}) scaleY(${2 - d.stretch > 0.94 ? 0.96 : 2 - d.stretch})`;
    }
    const rounded = Math.round(d.pos);
    setDragIndex((prev) => (prev === rounded ? prev : rounded));
  };
  const schedulePaint = () => {
    if (!rafRef.current) rafRef.current = requestAnimationFrame(paint);
  };
  const onPointerDown = (e) => {
    dragRef.current = {
      id: e.pointerId, startX: e.clientX, startPos: posFromX(e.clientX),
      pos: posFromX(e.clientX), stretch: 1, moved: false,
      lastX: e.clientX, lastT: performance.now(),
    };
  };
  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.startX;
    if (!d.moved && Math.abs(dx) < 6) return;
    if (!d.moved) {
      d.moved = true;
      try { navRef.current.setPointerCapture(e.pointerId); } catch {}
      navRef.current.classList.add("is-dragging");
      if (indicatorRef.current) indicatorRef.current.classList.remove("is-hidden");
    }
    const now = performance.now();
    const vel = Math.abs(e.clientX - d.lastX) / Math.max(now - d.lastT, 1);
    d.lastX = e.clientX; d.lastT = now;
    d.pos = clampPos(d.startPos + dx / itemWidth());
    d.stretch = Math.min(1 + vel * 0.22, 1.28);
    schedulePaint();
  };
  const endDrag = (e) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = 0; }
    setDragIndex(-1);
    if (!d || !d.moved) return;
    suppressClickRef.current = true;
    setTimeout(() => { suppressClickRef.current = false; }, 350);
    const target = Math.round(clampPos(d.pos));
    const nav = navRef.current;
    const ind = indicatorRef.current;
    if (lensRef.current) lensRef.current.style.transform = "";
    // Solta o modo arrasto e deixa a transição (spring) assentar a lente.
    requestAnimationFrame(() => {
      if (nav) nav.classList.remove("is-dragging");
      if (ind) ind.style.transform = `translate3d(${target * 100}%,0,0)`;
    });
    go(ITEMS[target].page);
  };
  return (
    <>
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
        <defs>
          <filter id={glassFilterId} x="-5%" y="-20%" width="110%" height="140%" colorInterpolationFilters="sRGB">
            <feImage ref={glassMapRef} preserveAspectRatio="none" result="map" />
            <feDisplacementMap in="SourceGraphic" in2="map" scale="24" xChannelSelector="R" yChannelSelector="G" />
          </filter>
          <filter id={lensFilterId} x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
            <feImage ref={lensMapRef} preserveAspectRatio="none" result="map" />
            <feDisplacementMap in="SourceGraphic" in2="map" scale="15" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
      </svg>
      <nav
        ref={navRef}
        className={"glass-nav" + (refract ? " is-refract" : "")}
        style={{
          "--gn-filter": `url(#${glassFilterId})`,
          "--gn-lens-filter": `url(#${lensFilterId})`,
        }}
        aria-label="Navegação principal"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <span className="glass-nav-specular" aria-hidden="true" />
        <span
          ref={indicatorRef}
          className={"glass-nav-indicator" + (activeIndex < 0 ? " is-hidden" : "")}
          style={{ transform: `translate3d(${Math.max(activeIndex, 0) * 100}%,0,0)` }}
          aria-hidden="true"
        >
          <span ref={lensRef} className="glass-nav-lens" />
        </span>
        {ITEMS.map((item, index) => {
          const isActive = dragIndex >= 0 ? index === dragIndex : index === activeIndex;
          const Icon = item.Icon;
          return (
            <button
              key={item.page}
              type="button"
              className={"glass-nav-item" + (isActive ? " is-active" : "")}
              aria-label={item.label}
              aria-current={isActive ? "page" : undefined}
              title={item.label}
              onClick={() => { if (!suppressClickRef.current) go(item.page); }}
            >
              {item.avatar ? (
                <span className="glass-nav-avatar" aria-hidden="true">L</span>
              ) : (
                <Icon
                  size={24}
                  strokeWidth={isActive ? 2.5 : 1.9}
                  fill={isActive ? "currentColor" : "none"}
                  aria-hidden="true"
                />
              )}
              <span className="glass-nav-label" aria-hidden="true">{item.short}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
