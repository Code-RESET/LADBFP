// ============================================================
// components/selectorMes.js
// ‹ septiembre 2026 ›  — cambia el mes que se muestra.
// Eventos: [data-mes-nav="-1" | "1"], [data-mes-nav="hoy"].
// ============================================================

import { html } from "../core/dom.js";
import { nombreMes, mesSiguiente, mesAnterior, mesDe, hoy } from "../core/dates.js";

/** `inicio`: primer mes que se puede ver (si empezaste el año de cero). */
export function selectorMes(mes, inicio = "") {
  const actual = mesDe(hoy());
  return html`<div class="selector-mes">
    <button type="button" class="btn-icono" data-mes-nav="-1" aria-label="Mes anterior" ${inicio && mes <= inicio ? "disabled" : ""}>‹</button>
    <span class="selector-mes__nombre">${nombreMes(mes)}</span>
    <button type="button" class="btn-icono" data-mes-nav="1" aria-label="Mes siguiente">›</button>
    ${mes !== actual ? html`<button type="button" class="btn-texto" data-mes-nav="hoy">Este mes</button>` : ""}
  </div>`;
}

export function moverMes(mes, accion) {
  if (accion === "hoy") return mesDe(hoy());
  return accion === "-1" ? mesAnterior(mes) : mesSiguiente(mes);
}
