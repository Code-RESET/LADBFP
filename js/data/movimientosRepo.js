// ============================================================
// data/movimientosRepo.js
// Crear, editar y anular movimientos. Cada operación escribe en
// UN SOLO writeBatch:  el movimiento + su historial + los deltas
// del agregado mensual. Así los saldos nunca quedan a medias, y
// el batch funciona sin conexión (las transacciones no).
// Los movimientos nunca se borran: se anulan con motivo.
// ============================================================

import {
  db, col, doc, docRef, nuevoId, conMarcas, writeBatch, serverTimestamp, increment,
  query, where, orderBy, limit, getDocs, getDocsFromServer, onSnapshot, startAfter, documentId,
  getCountFromServer, confirmarSinEsperar, conTimeout, Paginador,
} from "./firestore.js";
import {
  construirMovimiento, deltasAgregados, cambiosRelevantes, enCuentas,
} from "../domain/movimientos.js";
import { contarDesdeAgregados } from "../domain/saldos.js";
import { mesSiguiente } from "../core/dates.js";
import { modoCuentas, inicioAnio, getState, setState } from "../core/state.js";

const MOV = "movimientos";
const AGG = "agregados";
const LOTE_MES = 300;

const historialRef = (uid, movId) =>
  doc(col(uid, MOV), movId, "historial", nuevoId(uid, MOV));

/**
 * Avisa a las pantallas que cambió algún movimiento. Hace falta porque renombrar un gasto o moverlo
 * de día dentro del mes no cambia ningún total, y las listas solo se recargaban con los totales.
 */
const avisarCambio = () => setState({ revisionMovimientos: getState().revisionMovimientos + 1 });

function guardarLote(batch, onError) {
  confirmarSinEsperar(batch, (err) => {
    avisarCambio(); // Firestore ya lo revirtió en este dispositivo
    if (!onError) throw err;
    onError(err);
  });
  avisarCambio();
}

/** Convierte { porCaja: { x: { ing: 500 } } } en increment() anidados. */
function aIncrementos(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    out[k] = typeof v === "number" ? increment(v) : aIncrementos(v);
  }
  return out;
}

function aplicarDeltas(batch, uid, deltasPorMes) {
  for (const [mes, deltas] of Object.entries(deltasPorMes)) {
    batch.set(docRef(uid, AGG, mes), { ...aIncrementos(deltas), mes, updatedAt: serverTimestamp() }, { merge: true });
  }
}

/** Suma deltas anidados de `origen` en `destino` (varios movimientos en un solo batch). */
function sumarDeltas(destino, origen) {
  for (const [k, v] of Object.entries(origen)) {
    if (typeof v === "number") destino[k] = (destino[k] || 0) + v;
    else sumarDeltas(destino[k] ??= {}, v);
  }
  return destino;
}

/** Modo cuentas (v2.0): la caja de todo lo que se guarda es su cuenta (domain/movimientos.js → enCuentas). */
const preparar = (entrada) => (modoCuentas() ? enCuentas(entrada) : entrada);

/**
 * Agrega varios movimientos nuevos a un batch (con su historial y los deltas del agregado). Devuelve sus ids.
 * `tal = true` los guarda tal cual (la conversión a cuentas mueve dinero entre cajas de la misma cuenta).
 */
export function escribirMovimientos(batch, uid, entradas, { origen = "manual", tal = false } = {}) {
  const ts = Date.now();
  const deltas = {};
  const ids = entradas.map((entrada) => {
    const id = nuevoId(uid, MOV);
    const datos = construirMovimiento(tal ? entrada : preparar(entrada));
    batch.set(docRef(uid, MOV, id), conMarcas({ ...datos, ts, origen }, { nuevo: true }));
    batch.set(historialRef(uid, id), { accion: "crear", cambios: cambiosRelevantes(null, datos), ts, en: serverTimestamp() });
    sumarDeltas(deltas, deltasAgregados(null, datos));
    return id;
  });
  aplicarDeltas(batch, uid, deltas);
  return ids;
}

/** Agrega a un batch la anulación de varios movimientos (con su historial y los deltas del agregado). */
export function anularEnBatch(batch, uid, movimientos, motivo) {
  const vivos = movimientos.filter((m) => m.estado !== "anulado");
  const deltas = {};
  const ts = Date.now();
  for (const anterior of vivos) {
    const previo = datosDe(anterior);
    batch.update(docRef(uid, MOV, anterior.id), { estado: "anulado", anulacion: { motivo: motivo.trim(), ts }, updatedAt: serverTimestamp() });
    batch.set(historialRef(uid, anterior.id), {
      accion: "anular", cambios: { estado: { antes: "activo", despues: "anulado" } },
      motivo: motivo.trim(), ts, en: serverTimestamp(),
    });
    sumarDeltas(deltas, deltasAgregados(previo, { ...previo, estado: "anulado" }));
  }
  aplicarDeltas(batch, uid, deltas);
  return vivos.length;
}

/** Quita campos de UI (_pendiente, id) antes de comparar o recalcular. */
function datosDe(mov) {
  const { id, _pendiente, ...resto } = mov;
  return resto;
}

export const movimientosRepo = {
  /** Crea un movimiento. Devuelve su id de inmediato (no espera al servidor). */
  crear(uid, entrada, { onError, origen = "manual" } = {}) {
    const id = nuevoId(uid, MOV);
    const datos = construirMovimiento(preparar(entrada));
    const ts = Date.now();
    const batch = writeBatch(db);
    batch.set(docRef(uid, MOV, id), conMarcas({ ...datos, ts, origen }, { nuevo: true }));
    batch.set(historialRef(uid, id), { accion: "crear", cambios: cambiosRelevantes(null, datos), ts, en: serverTimestamp() });
    aplicarDeltas(batch, uid, deltasAgregados(null, datos));
    guardarLote(batch, onError);
    return id;
  },

  /**
   * Varios movimientos en UN solo batch (p. ej. el pago de una tarjeta,
   * que toca varias cajas): se guardan todos o ninguno. Devuelve sus ids.
   */
  crearVarios(uid, entradas, { onError, origen = "manual" } = {}) {
    const batch = writeBatch(db);
    const ids = escribirMovimientos(batch, uid, entradas, { origen });
    guardarLote(batch, onError);
    return ids;
  },

  editar(uid, anterior, entrada, { onError } = {}) {
    if (anterior.estado === "anulado") throw new Error("No se puede editar un movimiento anulado.");
    const previo = datosDe(anterior);
    const datos = construirMovimiento(preparar({ ...entrada, estado: "activo" }));
    const cambios = cambiosRelevantes(previo, datos);
    if (Object.keys(cambios).length === 0) return false;
    const batch = writeBatch(db);
    batch.set(docRef(uid, MOV, anterior.id), conMarcas({
      ...datos,
      ts: previo.ts,
      origen: previo.origen || "manual",
      ...(previo.createdAt ? { createdAt: previo.createdAt } : {}),
    }));
    batch.set(historialRef(uid, anterior.id), { accion: "editar", cambios, ts: Date.now(), en: serverTimestamp() });
    aplicarDeltas(batch, uid, deltasAgregados(previo, datos));
    guardarLote(batch, onError);
    return true;
  },

  anular(uid, anterior, motivo, { onError } = {}) {
    if (anterior.estado === "anulado") return;
    const previo = datosDe(anterior);
    const batch = writeBatch(db);
    batch.update(docRef(uid, MOV, anterior.id), {
      estado: "anulado",
      anulacion: { motivo: motivo.trim(), ts: Date.now() },
      updatedAt: serverTimestamp(),
    });
    batch.set(historialRef(uid, anterior.id), {
      accion: "anular", cambios: { estado: { antes: "activo", despues: "anulado" } },
      motivo: motivo.trim(), ts: Date.now(), en: serverTimestamp(),
    });
    aplicarDeltas(batch, uid, deltasAgregados(previo, { ...previo, estado: "anulado" }));
    guardarLote(batch, onError);
  },

  /** Anula varios en UN solo batch ("Deshacer" de un pago de tarjeta). */
  anularVarios(uid, movimientos, motivo, { onError } = {}) {
    const batch = writeBatch(db);
    if (anularEnBatch(batch, uid, movimientos, motivo)) guardarLote(batch, onError);
  },

  /** Restricciones de consulta para un filtro. Una sola dimensión array-contains a la vez. */
  restricciones(filtros = {}) {
    const r = [where("estado", "==", filtros.estado || "activo")];
    if (filtros.cajaId) r.push(where("cajaIds", "array-contains", filtros.cajaId));
    else if (filtros.cuentaId) r.push(where("cuentaIds", "array-contains", filtros.cuentaId));
    if (filtros.tipo) r.push(where("tipo", "==", filtros.tipo));
    if (filtros.mes) {
      r.push(where("fecha", ">=", `${filtros.mes}-01`));
      r.push(where("fecha", "<", `${mesSiguiente(filtros.mes)}-01`));
    }
    // Si empezaste el año de cero, las listas no muestran lo anterior.
    const inicio = inicioAnio();
    if (inicio && !(filtros.mes >= inicio)) r.push(where("fecha", ">=", `${inicio}-01`));
    r.push(orderBy("fecha", "desc"), orderBy("ts", "desc"));
    return r;
  },

  paginador(uid, filtros, tamano) {
    return new Paginador(col(uid, MOV), this.restricciones(filtros), tamano);
  },

  /**
   * Total para "Mostrando 1–25 de N". Primero con agregados (gratis y
   * offline); si el filtro no lo permite, conteo del servidor; sin red, null.
   */
  async contar(uid, filtros, agregados) {
    const local = contarDesdeAgregados(agregados, filtros);
    if (local != null) return local;
    try {
      // Mismas restricciones que la lista (incluye orderBy) para usar los mismos índices.
      const q = query(col(uid, MOV), ...this.restricciones(filtros));
      const snap = await conTimeout(getCountFromServer(q), 5000);
      return snap ? snap.data().count : null;
    } catch {
      return null;
    }
  },

  /** Últimos N movimientos en vivo (Dashboard). */
  escucharUltimos(uid, n, onDatos, onError) {
    const q = query(col(uid, MOV), where("estado", "==", "activo"),
      orderBy("fecha", "desc"), orderBy("ts", "desc"), limit(n));
    return onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
      onDatos(snap.docs.map((d) => ({ id: d.id, ...d.data(), _pendiente: d.metadata.hasPendingWrites })));
    }, onError);
  },

  /** Candidatos a duplicado (misma fecha y monto). No bloquea si la red es lenta. */
  async similares(uid, mov) {
    try {
      const q = query(col(uid, MOV), where("fecha", "==", mov.fecha),
        where("montoCentavos", "==", mov.montoCentavos), limit(10));
      const snap = await conTimeout(getDocs(q), 2000);
      return snap ? snap.docs.map((d) => ({ id: d.id, ...d.data() })) : [];
    } catch {
      return [];
    }
  },

  /** TODOS los gastos o ingresos activos de un mes, en lotes (usa el índice estado + tipo + fecha). */
  async delMes(uid, mes, tipo) {
    const items = [];
    let cursor = null;
    for (;;) {
      const snap = await getDocs(query(col(uid, MOV), ...this.restricciones({ mes, tipo }), ...(cursor ? [startAfter(cursor)] : []), limit(LOTE_MES)));
      items.push(...snap.docs.map((d) => ({ id: d.id, ...d.data(), _pendiente: d.metadata.hasPendingWrites })));
      if (snap.size < LOTE_MES) return items;
      cursor = snap.docs[snap.docs.length - 1];
    }
  },

  /**
   * Movimientos activos de una cuenta con fecha posterior a `fecha` (estado
   * de cuenta de una tarjeta: lo de después del corte). Índice cuentaIds + estado + fecha + ts.
   */
  async deCuentaDespuesDe(uid, cuentaId, fecha) {
    const inicio = inicioAnio() ? `${inicioAnio()}-00` : ""; // '2027-01-00' < '2027-01-01'
    const q = query(col(uid, MOV), where("estado", "==", "activo"), where("cuentaIds", "array-contains", cuentaId),
      where("fecha", ">", fecha > inicio ? fecha : inicio), orderBy("fecha", "desc"), orderBy("ts", "desc"), limit(500));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  },

  /** Pagos vinculados a una deuda u obligación (sin índice compuesto: un solo filtro de igualdad). */
  async pagosDe(uid, campo, id) {
    const snap = await getDocs(query(col(uid, MOV), where(campo, "==", id), limit(300)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .filter((m) => m.estado !== "anulado" && m.fecha >= inicioAnio())
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.ts || 0) - (a.ts || 0));
  },

  /** `delServidor`: para el respaldo (sin conexión falla en lugar de dar lo que haya en caché). */
  async historial(uid, movId, { delServidor = false } = {}) {
    const snap = await (delServidor ? getDocsFromServer : getDocs)(query(collectionHistorial(uid, movId), orderBy("ts", "asc")));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  },

  /**
   * Recorre TODOS los movimientos en lotes (verificar saldos, respaldo). Siempre del servidor: con señal
   * débil, getDocs respondía con lo que hubiera en caché, y con una lista incompleta los saldos
   * "reparados" o el respaldo saldrían mal sin avisar.
   */
  async recorrerTodos(uid, onLote) {
    let cursor = null;
    for (;;) {
      const q = query(col(uid, MOV), orderBy(documentId()), ...(cursor ? [startAfter(cursor)] : []), limit(500));
      const snap = await getDocsFromServer(q);
      if (snap.empty) break;
      onLote(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      cursor = snap.docs[snap.docs.length - 1];
      if (snap.size < 500) break;
    }
  },
};

function collectionHistorial(uid, movId) {
  return col(uid, `${MOV}/${movId}/historial`);
}
