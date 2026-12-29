import React, { useRef, useState } from "react";
import { Home, GraduationCap, CalendarCheck, Search } from "lucide-react";
import "./glass-nav.css";

// Barra inferior flutuante Liquid Glass (imitação web fiel ao original da
// Apple/iOS): refração nas bordas via SVG feDisplacementMap como filtro de
// backdrop onde o navegador suporta, specular highlight que reage ao toque,
// lente ativa que desliza com spring e estica levemente. Só telas existentes.
const ITEMS = [
  { page: "Início", label: "Visão geral", Icon: Home },
  { page: "Notas", label: "Matérias", Icon: GraduationCap },
  { page: "Planejamento", label: "Planejamento geral", Icon: CalendarCheck },
  { page: "Busca", label: "Buscar", Icon: Search },
  { page: "Configurações", label: "Configurações", avatar: true },
];

export default function GlassNav({ active, subjects = [], onNavigate }) {
  const navRef = useRef(null);
  const dragRef = useRef(null);
  const suppressClickRef = useRef(false);
  const [drag, setDrag] = useState(null); // {index: posição fracionária da lente, stretch}
  const activeIndex = ITEMS.findIndex(
    (item) => item.page === active || (item.page === "Notas" && subjects.includes(active))
  );
  const go = (page) => {
    onNavigate(page);
    window.scrollTo({ top: 0, behavior: "auto" });
  };
  // Arrastar a lente (igual Instagram): a lente acompanha o dedo esticando
  // como vidro; ao soltar, snap com spring para o botão mais próximo e navega.
  const itemWidth = () => {
    const el = navRef.current;
    if (!el) return 1;
    const pad = parseFloat(getComputedStyle(el).paddingLeft) || 8;
    return (el.clientWidth - pad * 2) / ITEMS.length;
  };
  const onPointerDown = (e) => {
    onPointer(e);
    const el = navRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(el).paddingLeft) || 8;
    const pos = (e.clientX - r.left - pad) / itemWidth() - 0.5;
    dragRef.current = { id: e.pointerId, startX: e.clientX, startPos: Math.min(Math.max(pos, 0), ITEMS.length - 1), moved: false, lastX: e.clientX, lastT: performance.now() };
  };
  const onPointerMove = (e) => {
    onPointer(e);
    const d = dragRef.current;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.startX;
    if (!d.moved && Math.abs(dx) < 7) return;
    if (!d.moved) { d.moved = true; try { navRef.current.setPointerCapture(e.pointerId); } catch {} }
    const now = performance.now();
    const vel = Math.abs(e.clientX - d.lastX) / Math.max(now - d.lastT, 1); // px/ms
    d.lastX = e.clientX; d.lastT = now;
    const pos = Math.min(Math.max(d.startPos + dx / itemWidth(), 0), ITEMS.length - 1);
    setDrag({ index: pos, stretch: Math.min(1 + vel * 0.35, 1.35) });
  };
  const endDrag = (e) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d || !d.moved) { setDrag(null); return; }
    suppressClickRef.current = true;
    setTimeout(() => { suppressClickRef.current = false; }, 350);
    const el = navRef.current;
    const r = el.getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(el).paddingLeft) || 8;
    const pos = (e.clientX - r.left - pad) / itemWidth() - 0.5;
    const target = Math.min(Math.max(Math.round(pos), 0), ITEMS.length - 1);
    setDrag(null);
    go(ITEMS[target].page);
  };
  // Specular highlight acompanha o dedo/mouse sobre o vidro.
  const onPointer = (e) => {
    const el = navRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${((e.clientX - r.left) / r.width) * 100}%`);
    el.style.setProperty("--my", `${((e.clientY - r.top) / r.height) * 100}%`);
  };
  return (
    <>
      {/* Filtro de refração do vidro (usado via backdrop-filter onde há suporte) */}
      <svg className="glass-nav-svg" aria-hidden="true" focusable="false">
        <defs>
          <filter id="studyhall-liquid-glass" x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.008 0.012" numOctaves="2" seed="7" result="noise" />
            <feGaussianBlur in="noise" stdDeviation="2" result="soft" />
            <feDisplacementMap in="SourceGraphic" in2="soft" scale="26" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
      </svg>
      <nav
        ref={navRef}
        className={"glass-nav" + (drag ? " is-dragging" : "")}
        aria-label="Navegação principal"
        onPointerMove={onPointerMove}
        onPointerDown={onPointerDown}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <span className="glass-nav-specular" aria-hidden="true" />
        <span
          className={"glass-nav-indicator" + (activeIndex < 0 ? " is-hidden" : "")}
          style={{ transform: `translateX(${(drag ? drag.index : Math.max(activeIndex, 0)) * 100}%)`, "--stretch": drag ? drag.stretch : 1 }}
          aria-hidden="true"
        >
          <span key={activeIndex} className="glass-nav-lens" />
        </span>
        {ITEMS.map((item, index) => {
          const isActive = drag ? index === Math.round(drag.index) : index === activeIndex;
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
    </>
  );
}
