// ============================================================
// modules/mas/index.js
// Menú "Más": lo que no está en "Mi mes". Lo de todos los días
// arriba; las herramientas avanzadas abajo y marcadas como
// opcionales (la app funciona completa sin usarlas).
// ============================================================

import { html, render as renderHtml } from "../../core/dom.js";
import { subscribe, getState, modoCuentas } from "../../core/state.js";
import { hoy } from "../../core/dates.js";
import { estadoReinicio } from "../../domain/anio.js";
import { icon } from "../../components/icons.js";

/** En modo cuentas (v2.0) no hay cajas: «Mis cuentas» va arriba. Si aún hay cajas, se ofrece simplificar. */
function grupos() {
  const cuentas = modoCuentas();
  const s = getState();
  const reinicio = estadoReinicio({ agregados: s.agregados, perfil: s.perfil, hoy: hoy() });
  return [
    { titulo: "Mi dinero", items: [
      cuentas
        ? { label: "Mis cuentas", sub: "Bancos, efectivo e inversiones: lo que hay en cada una", icon: "cuentas", ruta: "cuentas" }
        : { label: "Simplificar mi app", sub: "Solo cuentas, sin cajas: cada una igual que tu banco", icon: "ajuste", accion: "simplificar" },
      { label: "Tarjetas de crédito", sub: "Cuánto debes, cuánto pagar y tus compras a meses", icon: "tarjeta", ruta: "tarjetas" },
      { label: "Metas de ahorro", sub: "Junta para algo: cuánto llevas y cuándo terminas", icon: "metas", ruta: "metas" },
      { label: "Cuadrar con mis bancos", sub: "Escribe lo que dice cada banco y la app se ajusta", icon: "ajuste", ruta: "cuadrar" },
      { label: "Avisos de pago en mi calendario", sub: "Tu teléfono te avisa un día antes y el día que vence", icon: "plan", accion: "recordatorios" },
      cuentas ? null : { label: "Cajas", sub: "Crear, renombrar o quitar cajas", icon: "cajas", ruta: "cajas" },
      { label: "Todos los movimientos", sub: "Buscar y revisar todo lo registrado", icon: "movimientos", ruta: "movimientos" },
      { label: "Descargar Excel", sub: `Balance real del mes: gastos, ingresos, ${cuentas ? "cuentas" : "cajas"} y movimientos`, icon: "reportes", accion: "descargar-excel" },
      { label: "Revisar mis datos", sub: "¿Está todo bien? Busca errores y cuadra saldos", icon: "escudo", accion: "revisar-datos" },
    ].filter(Boolean) },
    { titulo: "Avanzado (opcional)", items: [
      { label: "Deudas", sub: "Cuánto debes y cuándo terminas", icon: "deudas", ruta: "plan?tab=deudas" },
      { label: "¿Cuánto puedo gastar?", sub: "Proyección de los próximos días", icon: "plan", ruta: "plan" },
      { label: "Presupuesto", sub: "Límite por semana o mes", icon: "reportes", ruta: "plan?tab=presupuesto" },
      cuentas ? null : { label: "Bancos", sub: "Dónde está el dinero de cada caja", icon: "cuentas", ruta: "cuentas" },
    ].filter(Boolean) },
    { titulo: "Ajustes", items: [
      { label: "Respaldo de mis datos", sub: "Descarga todo en un archivo o restáuralo", icon: "nube", accion: "respaldo" },
      { label: "Actualizar la app", sub: "Busca e instala la versión más reciente", icon: "nube", accion: "actualizar-app" },
      { label: reinicio.estado === "hecho" ? `Empezaste ${reinicio.anio} de cero` : `Empezar ${reinicio.anio} de cero`,
        sub: { listo: "Nuevo año: vuelve a escribir tus saldos, gastos fijos y deudas", hecho: "Ver lo anterior otra vez", esperar: `Disponible el 1 de enero de ${reinicio.anio}` }[reinicio.estado],
        icon: "plan", accion: "nuevo-anio" },
      { label: "Configuración", sub: "Apariencia, categorías, actualizar la app", icon: "config", ruta: "configuracion" },
    ] },
  ];
}

const contenido = (it) => html`<span class="fila__icono">${icon(it.icon, { size: 18 })}</span>
  <span class="fila__texto"><span class="fila__titulo">${it.label}</span>${it.sub ? html`<span class="fila__sub">${it.sub}</span>` : ""}</span>
  ${icon("chevron", { size: 16, clase: "fila__chevron" })}`;

export function render(container) {
  const pintar = () => renderHtml(container, html`
    ${grupos().map((g) => html`<h2 class="seccion__titulo">${g.titulo}</h2>
      <ul class="lista card card--lista">${g.items.map((it) => html`<li>
        ${it.accion
          ? html`<button type="button" class="fila" data-accion="${it.accion}">${contenido(it)}</button>`
          : html`<a class="fila" href="#/${it.ruta}">${contenido(it)}</a>`}</li>`)}</ul>`)}

    <ul class="lista card card--lista">
      <li><button type="button" class="fila fila--peligro" data-accion="cerrar-sesion">
        <span class="fila__icono">${icon("salir", { size: 18 })}</span>
        <span class="fila__texto"><span class="fila__titulo">Cerrar sesión</span></span>
      </button></li>
    </ul>`);
  // Al simplificar la app o empezar el año de cero cambia el menú.
  const firmar = () => JSON.stringify([modoCuentas(), estadoReinicio({ agregados: getState().agregados, perfil: getState().perfil, hoy: hoy() })]);
  let firma = firmar();
  const cancelar = subscribe(() => { if (firmar() !== firma) { firma = firmar(); pintar(); } });
  pintar();
  return cancelar;
}
