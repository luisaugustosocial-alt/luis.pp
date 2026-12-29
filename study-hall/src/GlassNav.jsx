import React, { useRef, useState } from "react";
import { Home, GraduationCap, CalendarCheck, Search } from "lucide-react";
import "./glass-nav.css";

// Barra inferior flutuante Liquid Glass — fluidez em primeiro lugar:
// a lente é movida direto no DOM via requestAnimationFrame + translate3d
// (sem re-render do React a cada movimento do dedo), sem filtro SVG de
// refração (pesado demais no celular) e com blur leve. Visual de vidro
// mantido com transparência, saturação, brilho e bordas luminosas.
const ITEMS = [
  { page: "Início", label: "Visão geral", Icon: Home },
  { page: "Notas", label: "Matérias", Icon: GraduationCap },
  { page: "Planejamento", label: "Planejamento geral", Icon: CalendarCheck },
  { page: "Busca", label: "Buscar", Icon: Search },
  { page: "Configurações", label: "Configurações", avatar: true },
];
const clampPos = (v) => Math.min(Math.max(v, 0), ITEMS.length - 1);

export default function GlassNav({ active, subjects = [], onNavigate }) {
  const navRef = useRef(null);
  const indicatorRef = useRef(null);
  const lensRef = useRef(null);
  const dragRef = useRef(null);
  const rafRef = useRef(0);
  const suppressClickRef = useRef(false);
  const [dragIndex, setDragIndex] = useState(-1); // só muda ao cruzar de botão
  const activeIndex = ITEMS.findIndex(
    (item) => item.page === active || (item.page === "Notas" && subjects.includes(active))
  );
  const go = (page) => {
    onNavigate(page);
    window.scrollTo({ top: 0, behavior: "auto" });
  };
  const itemWidth = () => {
    const el = navRef.current;
    if (!el) return 1;
    const pad = parseFloat(getComputedStyle(el).paddingLeft) || 8;
    return (el.clientWidth - pad * 2) / ITEMS.length;
  };
  const posFromX = (clientX) => {
    const el = navRef.current;
    const r = el.getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(el).paddingLeft) || 8;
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
    <nav
      ref={navRef}
      className="glass-nav"
      aria-label="Navegação principal"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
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
                size={27}
                strokeWidth={isActive ? 2.5 : 1.9}
                fill={isActive ? "currentColor" : "none"}
                aria-hidden="true"
              />
            )}
            <span className="glass-nav-sr">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
