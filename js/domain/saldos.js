// ============================================================
// domain/saldos.js
// Saldo = aperturas + ingresos − gastos + transferencias
// entrantes − transferencias salientes ± ajustes.
// Se calcula sumando los agregados mensuales (derivados de los
// movimientos). Funciones puras, probadas en tests/.
// ============================================================

import { CAMPOS_TOTALES, clavePar } from "./movimientos.js";

/** Saldo de un nodo de totales { ing, gas, tin, tout, ape, ajE, ajS }. */
export function saldoDeTotales(t = {}) {
  return (t.ape || 0) + (t.ing || 0) - (t.gas || 0)
    + (t.tin || 0) - (t.tout || 0) + (t.ajE || 0) - (t.ajS || 0);
}

function sumarNodo(destino, origen) {
  for (const k of CAMPOS_TOTALES) {
    if (origen?.[k]) destino[k] = (destino[k] || 0) + origen[k];
  }
  return destino;
}

/**
 * Totales acumulados por dimensión ('porCaja' | 'porCuenta' | 'porCajaCuenta')
 * sumando los agregados de todos los meses (o solo hasta `hastaMes` inclusive).
 */
export function totalesPor(agregados, dimension, { hastaMes = null, soloMes = null } = {}) {
  const out = {};
  for (const [mes, doc] of Object.entries(agregados || {})) {
    if (hastaMes && mes > hastaMes) continue;
    if (soloMes && mes !== soloMes) continue;
    for (const [id, nodo] of Object.entries(doc?.[dimension] || {})) {
      sumarNodo(out[id] ??= {}, nodo);
    }
  }
  return out;
}

/** { id: saldoCentavos } por caja o por cuenta. */
export function saldosPor(agregados, dimension = "porCaja", opciones) {
  const totales = totalesPor(agregados, dimension, opciones);
  return Object.fromEntries(Object.entries(totales).map(([id, t]) => [id, saldoDeTotales(t)]));
}

/**
 * Modo cuentas (v2.0.0): los agregados vistos como si cada movimiento estuviera en la caja
 * de su cuenta (cada cuenta es su propia caja): porCaja = porCuenta. Así, lo que llegue a
 * quedar en una caja vieja (p. ej. al editar o anular un movimiento de antes de simplificar)
 * no descuadra nada: cuenta en su cuenta, igual que en el banco.
 */
export function agregadosEnCuentas(agregados = {}) {
  const out = {};
  for (const [mes, doc] of Object.entries(agregados || {})) {
    const porCuenta = doc?.porCuenta || {};
    const porCajaCuenta = {};
    for (const [id, nodo] of Object.entries(porCuenta)) {
      const t = sumarNodo({}, nodo);
      if (Object.keys(t).length) porCajaCuenta[clavePar(id, id)] = t;
    }
    out[mes] = { ...doc, porCaja: porCuenta, porCajaCuenta };
  }
  return out;
}

/** Patrimonio total: suma de todas las cajas. Las transferencias se anulan entre sí. */
export function patrimonio(agregados) {
  return Object.values(saldosPor(agregados, "porCaja")).reduce((a, b) => a + b, 0);
}

/** Desglose de una cuenta por caja (p. ej. BBVA como hub): [{ cajaId, saldo }]. */
export function desgloseCuenta(agregados, cuentaId) {
  const saldos = saldosPor(agregados, "porCajaCuenta");
  return Object.entries(saldos)
    .filter(([k, s]) => k.endsWith(`__${cuentaId}`) && s !== 0)
    .map(([k, saldo]) => ({ cajaId: k.slice(0, -(`__${cuentaId}`).length), saldo }));
}

/** Desglose de una caja por cuenta: [{ cuentaId, saldo }]. */
export function desgloseCaja(agregados, cajaId) {
  const saldos = saldosPor(agregados, "porCajaCuenta");
  return Object.entries(saldos)
    .filter(([k, s]) => k.startsWith(`${cajaId}__`) && s !== 0)
    .map(([k, saldo]) => ({ cuentaId: k.slice(`${cajaId}__`.length), saldo }));
}

/**
 * Banco del que sale el dinero de una caja al registrar un gasto: el que
 * tiene más dinero de esa caja; si no tiene dinero en ninguno, su banco
 * predeterminado; si tampoco, el primero activo. `cuentasActivas` = ids.
 * (Ej.: saldo inicial en BBVA pero predeterminado Mercado Pago → BBVA.)
 */
export function cuentaParaCaja(agregados, caja, cuentasActivas = []) {
  const conDinero = desgloseCaja(agregados, caja?.id)
    .filter((d) => d.saldo > 0 && cuentasActivas.includes(d.cuentaId))
    .sort((a, b) => b.saldo - a.saldo);
  if (conDinero.length) return conDinero[0].cuentaId;
  if (cuentasActivas.includes(caja?.cuentaPredeterminadaId)) return caja.cuentaPredeterminadaId;
  return cuentasActivas[0] || "";
}

/** ¿La caja o cuenta tiene movimientos activos? (para permitir o no borrarla) */
export function tieneMovimientos(agregados, dimension, id) {
  return (totalesPor(agregados, dimension)[id]?.n || 0) > 0;
}

/**
 * Total de movimientos activos para un filtro, usando solo agregados.
 * Soporta filtros { cajaId | cuentaId, mes }. Si el filtro incluye algo que
 * los agregados no cuentan (tipo, anulados), devuelve null.
 */
export function contarDesdeAgregados(agregados, filtros = {}) {
  if (filtros.tipo || (filtros.estado && filtros.estado !== "activo")) return null;
  if (filtros.cajaId && filtros.cuentaId) return null;
  let total = 0;
  for (const [mes, doc] of Object.entries(agregados || {})) {
    if (filtros.mes && mes !== filtros.mes) continue;
    if (filtros.cajaId) total += doc?.porCaja?.[filtros.cajaId]?.n || 0;
    else if (filtros.cuentaId) total += doc?.porCuenta?.[filtros.cuentaId]?.n || 0;
    else total += doc?.n || 0;
  }
  return total;
}

/**
 * Compara los agregados guardados contra los recalculados desde movimientos.
 * Devuelve [{ mes, dimension, id, guardado, calculado }] con cada saldo distinto. Revisa también lo que no
 * es un saldo (categorías, pagos de gastos fijos, deudas, entradas y salidas): dos ediciones a la vez pueden
 * dejar el saldo bien y la deuda mal, y «Revisar mis datos» decía que todo cuadraba.
 */
export function diferenciasAgregados(guardados, calculados) {
  const meses = new Set([...Object.keys(guardados || {}), ...Object.keys(calculados || {})]);
  const difs = [];
  for (const mes of meses) {
    for (const dim of ["porCaja", "porCuenta"]) {
      const g = guardados?.[mes]?.[dim] || {};
      const c = calculados?.[mes]?.[dim] || {};
      for (const id of new Set([...Object.keys(g), ...Object.keys(c)])) {
        const sg = saldoDeTotales(g[id]);
        const sc = saldoDeTotales(c[id]);
        if (sg !== sc || (g[id]?.n || 0) !== (c[id]?.n || 0)) {
          difs.push({ mes, dimension: dim, id, guardado: sg, calculado: sc });
        } else if (CAMPOS_TOTALES.some((k) => (g[id]?.[k] || 0) !== (c[id]?.[k] || 0))) {
          // Mismo saldo, pero con entradas o salidas de más: se muestra lo que salió.
          const salidas = (t) => (t?.gas || 0) + (t?.tout || 0) + (t?.ajS || 0);
          difs.push({ mes, dimension: `${dim}:salidas`, id, guardado: salidas(g[id]), calculado: salidas(c[id]) });
        }
      }
    }
    // El desglose caja × banco solo se reporta si lo demás de ese mes cuadra (si no, sería la misma diferencia repetida).
    const yaHay = difs.some((x) => x.mes === mes);
    for (const dim of ["porCategoria", "porDeuda", "porVinculo", ...(yaHay ? [] : ["porCajaCuenta"])]) {
      const valor = (doc, id) => (dim === "porCajaCuenta" ? saldoDeTotales(doc?.[dim]?.[id]) : doc?.[dim]?.[id] || 0);
      for (const id of new Set([...Object.keys(guardados?.[mes]?.[dim] || {}), ...Object.keys(calculados?.[mes]?.[dim] || {})])) {
        const sg = valor(guardados?.[mes], id);
        const sc = valor(calculados?.[mes], id);
        if (sg !== sc) difs.push({ mes, dimension: dim, id, guardado: sg, calculado: sc });
      }
    }
  }
  return difs;
}

export { clavePar };
