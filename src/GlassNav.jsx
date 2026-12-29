import React, { useRef } from "react";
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
  const activeIndex = ITEMS.findIndex(
    (item) => item.page === active || (item.page === "Notas" && subjects.includes(active))
  );
  const go = (page) => {
    onNavigate(page);
    window.scrollTo({ top: 0, behavior: "auto" });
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
          <filter id="luispp-liquid-glass" x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.008 0.012" numOctaves="2" seed="7" result="noise" />
            <feGaussianBlur in="noise" stdDeviation="2" result="soft" />
            <feDisplacementMap in="SourceGraphic" in2="soft" scale="26" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
      </svg>
      <nav
        ref={navRef}
        className="glass-nav"
        aria-label="Navegação principal"
        onPointerMove={onPointer}
        onPointerDown={onPointer}
      >
        <span className="glass-nav-specular" aria-hidden="true" />
        <span
          className={"glass-nav-indicator" + (activeIndex < 0 ? " is-hidden" : "")}
          style={{ transform: `translateX(${Math.max(activeIndex, 0) * 100}%)` }}
          aria-hidden="true"
        >
          <span key={activeIndex} className="glass-nav-lens" />
        </span>
        {ITEMS.map((item, index) => {
          const isActive = index === activeIndex;
          const Icon = item.Icon;
          return (
            <button
              key={item.page}
              type="button"
              className={"glass-nav-item" + (isActive ? " is-active" : "")}
              aria-label={item.label}
              aria-current={isActive ? "page" : undefined}
              title={item.label}
              onClick={() => go(item.page)}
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
