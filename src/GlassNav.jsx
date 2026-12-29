import React, { useEffect, useId, useRef, useState } from "react";
import { Home, GraduationCap, CalendarCheck, Search } from "lucide-react";
import "./glass-nav.css";

// Barra inferior flutuante Liquid Glass no estilo "Name Pill" (referência:
// @_code_and_chill_, "Liquid glass navigation, 4 ways", item 04): vidro
// escuro fumê translúcido e SOMENTE o item ativo mostra o nome, expandido
// numa pílula interna larga com ícone + nome em amarelo; os inativos mostram
// só o ícone e se comprimem nas laterais. Na troca, a pílula morfia com
// movimento líquido/elástico (o anterior encolhe, o novo expande, o nome
// aparece/some) via transição de flex-grow — sem corte seco. Refração real
// nas bordas (SVG feDisplacementMap, mapa gerado por canvas: só a faixa da
// borda dobra a luz). No arrasto, uma lente de vidro segue o dedo via
// requestAnimationFrame + translate3d, sem re-render por movimento; onde
// backdrop-filter:url() não é suportado (Safari), cai para o blur saturado.
const ITEMS = [
  { page: "Início", label: "Visão geral", short: "Início", Icon: Home },
  { page: "Notas", label: "Matérias", short: "Matérias", Icon: GraduationCap },
  { page: "Planejamento", label: "Planejamento geral", short: "Plano", Icon: CalendarCheck },
  { page: "Busca", label: "Buscar", short: "Buscar", Icon: Search },
  { page: "Configurações", label: "Configurações", short: "Perfil", avatar: true },
];

// Mapa de deslocamento: cinza neutro no centro (sem distorção) e vetor
// apontando para fora na faixa da borda, mais forte bem na extremidade —
// é isso que "dobra" o fundo nas bordas como vidro de verdade.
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
  const lensRef = useRef(null);
  const itemRefs = useRef([]);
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
  // Quem está expandido na pílula: durante o arrasto, o item sob o dedo —
  // a pílula morfia ao vivo seguindo a lente; fora dele, a página ativa.
  const shownIndex = dragIndex >= 0 ? dragIndex : activeIndex;

  // Gera o mapa da barra no tamanho real e liga a refração só onde o
  // navegador suporta backdrop-filter com url() (Chrome/Android sim).
  useEffect(() => {
    if (!window.CSS || !CSS.supports("backdrop-filter", "url(#x)")) return;
    if (window.matchMedia("(prefers-reduced-transparency: reduce)").matches) return;
    let timer = 0;
    const apply = () => {
      const nav = navRef.current;
      const gm = glassMapRef.current;
      if (!nav || !gm) return;
      const nr = nav.getBoundingClientRect();
      if (nr.width < 10) return;
      gm.setAttribute("href", makeDisplacementMap(Math.round(nr.width), Math.round(nr.height), 17));
      gm.setAttribute("width", nr.width);
      gm.setAttribute("height", nr.height);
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
  // Item cujo centro está mais perto do dedo (a geometria muda enquanto a
  // pílula morfia, por isso mede os botões de verdade a cada frame).
  const nearestIndex = (clientX) => {
    let best = 0;
    let bestDist = Infinity;
    itemRefs.current.forEach((el, i) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      const dist = Math.abs(clientX - (r.left + r.width / 2));
      if (dist < bestDist) { bestDist = dist; best = i; }
    });
    return best;
  };
  // Pinta a lente direto no DOM, 1x por frame: segue o dedo e estica com a
  // velocidade, como o vidro líquido do iOS.
  const paint = () => {
    rafRef.current = 0;
    const d = dragRef.current;
    const nav = navRef.current;
    const lens = lensRef.current;
    if (!d || !nav || !lens) return;
    const nr = nav.getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(nav).paddingLeft) || 6;
    const maxX = nr.width - pad * 2 - d.lensW;
    const x = Math.min(Math.max(d.clientX - nr.left - pad - d.lensW / 2, 0), Math.max(maxX, 0));
    lens.style.transform =
      `translate3d(${x}px,0,0) scaleX(${d.stretch}) scaleY(${Math.max(2 - d.stretch, 0.94)})`;
    const idx = nearestIndex(d.clientX);
    setDragIndex((prev) => (prev === idx ? prev : idx));
  };
  const schedulePaint = () => {
    if (!rafRef.current) rafRef.current = requestAnimationFrame(paint);
  };
  const onPointerDown = (e) => {
    const nav = navRef.current;
    if (nav) {
      const r = nav.getBoundingClientRect();
      nav.style.setProperty("--mx", `${((e.clientX - r.left) / r.width) * 100}%`);
    }
    dragRef.current = {
      id: e.pointerId, startX: e.clientX, clientX: e.clientX,
      stretch: 1, moved: false, lensW: 110,
      lastX: e.clientX, lastT: performance.now(),
    };
  };
  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.startX;
    if (!d.moved && Math.abs(dx) < 6) return;
    const nav = navRef.current;
    if (!d.moved) {
      d.moved = true;
      try { nav.setPointerCapture(e.pointerId); } catch {}
      // A lente nasce do tamanho da pílula expandida atual.
      const activeEl = itemRefs.current[Math.max(shownIndex, 0)];
      if (activeEl) d.lensW = Math.round(activeEl.getBoundingClientRect().width);
      const lens = lensRef.current;
      if (lens) {
        lens.style.width = `${d.lensW}px`;
        // Mapa de refração da lente no tamanho dela (canvas pequeno, barato).
        const lm = lensMapRef.current;
        if (lm && refract) {
          const lr = lens.getBoundingClientRect();
          lm.setAttribute("href", makeDisplacementMap(Math.round(d.lensW), Math.round(lr.height) || 56, 13));
          lm.setAttribute("width", d.lensW);
          lm.setAttribute("height", Math.round(lr.height) || 56);
        }
      }
      nav.classList.add("is-dragging");
    }
    const now = performance.now();
    const vel = Math.abs(e.clientX - d.lastX) / Math.max(now - d.lastT, 1);
    d.lastX = e.clientX; d.lastT = now;
    d.clientX = e.clientX;
    d.stretch = Math.min(1 + vel * 0.22, 1.28);
    const r = nav.getBoundingClientRect();
    nav.style.setProperty("--mx", `${((e.clientX - r.left) / r.width) * 100}%`);
    schedulePaint();
  };
  const endDrag = (e) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = 0; }
    const nav = navRef.current;
    if (nav) nav.classList.remove("is-dragging");
    if (!d || !d.moved) { setDragIndex(-1); return; }
    suppressClickRef.current = true;
    setTimeout(() => { suppressClickRef.current = false; }, 350);
    const target = nearestIndex(d.clientX);
    setDragIndex(-1);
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
        <span ref={lensRef} className="glass-nav-lens" aria-hidden="true" />
        {ITEMS.map((item, index) => {
          const isActive = index === shownIndex;
          const Icon = item.Icon;
          return (
            <button
              key={item.page}
              ref={(el) => { itemRefs.current[index] = el; }}
              type="button"
              className={"glass-nav-item" + (isActive ? " is-active" : "")}
              aria-label={item.label}
              aria-current={index === activeIndex ? "page" : undefined}
              title={item.label}
              onClick={() => { if (!suppressClickRef.current) go(item.page); }}
            >
              {item.avatar ? (
                <span className="glass-nav-avatar" aria-hidden="true">L</span>
              ) : (
                <Icon
                  size={23}
                  strokeWidth={isActive ? 2.4 : 1.9}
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
