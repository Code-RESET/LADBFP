// ============================================================
// domain/anio.js
// «Empezar el año de cero» (v2.2.0). No se borra nada: el perfil
// guarda desde qué mes cuenta la app y qué quedó atrás, y todo lo
// anterior deja de verse y de sumar. Por eso se puede deshacer.
//   config.anio = {
//     desde: '2027-01',              primer mes que cuenta
//     ocultos: { deudas: [ids], … }, plan del año anterior
//     modo: '' | 'cuentas',          cómo estaba la app al empezar
//     previo: { … } | null           lo que había (para deshacer)
//   }
// Funciones puras, probadas en tests/anio.test.js.
// ============================================================

import { mesDe } from "../core/dates.js";
import { tieneMovimientos, saldosPor } from "./saldos.js";
import { resumenDeuda } from "./compromisos.js";

export const COLECCIONES_PLAN = ["obligaciones", "deudas", "recurrentes", "presupuestos", "metas"];

/** Primer mes que cuenta ('2027-01'), o '' si nunca se ha empezado de cero. */
export function inicioDe(perfil) {
  const desde = perfil?.config?.anio?.desde;
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(desde || "") ? desde : "";
}

/** Los agregados sin los meses anteriores al inicio. */
export function agregadosDesde(agregados = {}, inicio = "") {
  if (!inicio) return agregados;
  return Object.fromEntries(Object.entries(agregados).filter(([mes]) => mes >= inicio));
}

/** Gastos fijos, deudas, metas… sin los que se quedaron en el año anterior. */
export function sinOcultos(items = [], coleccion, perfil) {
  const ids = inicioDe(perfil) ? perfil.config.anio.ocultos?.[coleccion] : null;
  if (!ids?.length) return items;
  const fuera = new Set(ids);
  return items.filter((x) => !fuera.has(x.id));
}

/**
 * Qué se puede hacer hoy:
 *  'listo'   → hay movimientos de años anteriores: se puede empezar de cero `anio`
 *  'hecho'   → este año ya se empezó de cero (se puede deshacer)
 *  'esperar' → todo lo registrado es de este año: estará disponible el 1 de enero de `anio`
 */
export function estadoReinicio({ agregados = {}, perfil, hoy }) {
  const anio = Number(hoy.slice(0, 4));
  const desde = `${anio}-01`;
  if (inicioDe(perfil) === desde) return { estado: "hecho", anio, desde };
  const hayAntes = Object.entries(agregados).some(([mes, a]) => mes < desde && a?.n > 0);
  return hayAntes ? { estado: "listo", anio, desde } : { estado: "esperar", anio: anio + 1, desde: `${anio + 1}-01` };
}

/** Lo que se guarda en config.anio. `s` = estado de la app (el plan que se ve hoy es el que se queda atrás). */
export function nuevoAnio(s, desde) {
  const actual = inicioDe(s.perfil) ? s.perfil.config.anio : null;
  const ocultos = Object.fromEntries(COLECCIONES_PLAN.map((c) =>
    [c, [...new Set([...(actual?.ocultos?.[c] || []), ...(s[c] || []).map((x) => x.id)])]]));
  const { previo, ...sinPrevio } = actual || {};
  return { desde, ocultos, modo: s.perfil?.config?.modo || "", previo: actual ? sinPrevio : null };
}

/** Lo que debes hoy, para que lo anotes antes de empezar de cero: [{ nombre, monto }]. */
export function pendientesDeCapturar({ cuentas = [], deudas = [], agregados = {}, hoy }) {
  const saldos = saldosPor(agregados, "porCuenta");
  return [
    ...cuentas.filter((c) => c.tipo === "credito" && (saldos[c.id] || 0) < 0).map((c) => ({ nombre: `💳 ${c.nombre}`, monto: -saldos[c.id] })),
    ...deudas.filter((d) => d.activa !== false)
      .map((d) => ({ nombre: d.tarjetaId && d.descripcion ? `${d.descripcion} (${d.acreedor})` : d.acreedor, monto: resumenDeuda(d, agregados, hoy).saldoActual }))
      .filter((x) => x.monto > 0),
  ];
}

/** ¿La caja o cuenta tiene movimientos, aunque sean de un año que ya no se ve? (entonces no se puede eliminar) */
export function tieneHistorial(s, dimension, id) {
  return tieneMovimientos(s.agregados, dimension, id) || tieneMovimientos(s.agregadosCrudos, dimension, id);
}

/** `fecha`, o el primer día del año nuevo si es anterior (lo de antes no sumaría). */
export const dentroDelAnio = (fecha, inicio) => (inicio && mesDe(fecha) < inicio ? `${inicio}-01` : fecha);
