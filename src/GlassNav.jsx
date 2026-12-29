import React from "react";
import { Home, GraduationCap, CalendarCheck, Search } from "lucide-react";
import "./glass-nav.css";

// Barra inferior flutuante (liquid glass), no estilo da referência enviada:
// pill escura translúcida, ícones brancos outline, ativo com fundo pill claro
// deslizando com fluidez e ícone preenchido. Mapeia só telas que já existem.
const ITEMS = [
  { page: "Início", label: "Visão geral", Icon: Home },
  { page: "Notas", label: "Matérias", Icon: GraduationCap },
  { page: "Planejamento", label: "Planejamento geral", Icon: CalendarCheck },
  { page: "Busca", label: "Buscar", Icon: Search },
  { page: "Configurações", label: "Configurações", avatar: true },
];

export default function GlassNav({ active, subjects = [], onNavigate }) {
  const activeIndex = ITEMS.findIndex(
    (item) => item.page === active || (item.page === "Notas" && subjects.includes(active))
  );
  const go = (page) => {
    onNavigate(page);
    window.scrollTo({ top: 0, behavior: "auto" });
  };
  return (
    <nav className="glass-nav" aria-label="Navegação principal">
      <span
        className={"glass-nav-indicator" + (activeIndex < 0 ? " is-hidden" : "")}
        style={{ transform: `translateX(${Math.max(activeIndex, 0) * 100}%)` }}
        aria-hidden="true"
      />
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
                strokeWidth={isActive ? 2.4 : 2.1}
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
