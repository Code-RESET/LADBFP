// ============================================================
// domain/mes.js
// El mes como en la plantilla de Excel del usuario:
//   Hoja "Gastos del Mes": cada gasto fijo con su día de
//     vencimiento, forma de pago y estado (Pagado / Pendiente /
//     Vencido).
//   Hoja "Ingresos": lo que entra en el mes.
//   Hoja "Balance": Ingresos − Gastos (TODOS: pagados y
//     pendientes), más total pagado y total pendiente.
// Funciones puras, probadas en tests/.
// ============================================================

import { mesSiguiente, sumarDias } from "../core/dates.js";
import { ocurrencias, claveOcurrencia } from "./periodos.js";
import { pagosPorOcurrencia, montoDeOcurrencia, cuotasDeuda } from "./compromisos.js";
import { flujoDelMes } from "./metricas.js";
import { etiquetaMsi } from "./tarjetas.js";

export const FORMAS_PAGO = ["Efectivo", "Transferencia", "Tarjeta", "Domiciliado", "Depósito"];

const rangoMes = (mes) => ({ inicio: `${mes}-01`, fin: sumarDias(`${mesSiguiente(mes)}-01`, -1) });

/** Estado como en la plantilla. */
export function estadoGasto({ monto, pagado, fecha, hoy }) {
  if (pagado >= monto) return "Pagado";
  return fecha < hoy ? "Vencido" : "Pendiente";
}

/**
 * Gastos fijos que vencen en `mes` (pagos fijos y cuotas de deuda),
 * ordenados por fecha de vencimiento, con su estado. Las mensualidades
 * de compras a meses llevan el nombre de lo que compraste y `msi`
 * ("3 de 12").
 * [{ clase, ref, nombre, categoriaId, formaPago, nota, fecha, dia, monto, pagado, pendiente, estado, periodo, msi? }]
 */
export function gastosFijosDelMes({ mes, obligaciones = [], deudas = [], agregados, hoy }) {
  const { inicio, fin } = rangoMes(mes);
  const out = [];
  const atrasoDesde = sumarDias(hoy, -60);
  for (const o of obligaciones.filter((x) => x.activa !== false)) {
    const pagadoEn = pagosPorOcurrencia(agregados, "obligacion", o);
    for (const f of ocurrencias(o.regla, inicio, fin)) {
      const pagado = pagadoEn(f);
      // Si pagaste de más (el recibo llegó más alto), el renglón vale lo que pagaste: es lo que suma el total.
      const monto = Math.max(pagado, montoDeOcurrencia(o.regla, f, o.montoCentavos, pagado));
      out.push({ clase: "obligacion", ref: o, nombre: o.nombre, categoriaId: o.categoriaId, formaPago: o.formaPago || "", nota: o.nota || "",
        fecha: f, dia: Number(f.slice(8)), monto, pagado, pendiente: monto - pagado,
        estado: estadoGasto({ monto, pagado, fecha: f, hoy }), periodo: f });
    }
  }
  for (const dd of deudas.filter((x) => x.activa !== false)) {
    // Lo que se debe se reparte desde lo vencido (igual que `eventos`): así un mes futuro, o la última
    // semana de una deuda, no pide cuotas de más. Una deuda liquidada solo muestra lo ya pagado.
    for (const { fecha: f, cuota: monto, pagado } of cuotasDeuda(dd, agregados, inicio < atrasoDesde ? inicio : atrasoDesde, fin)) {
      if (f < inicio) continue;
      const msi = dd.tarjetaId ? etiquetaMsi(dd, f) : "";
      out.push({ clase: "deuda", ref: dd, nombre: msi ? dd.descripcion || dd.acreedor : dd.acreedor, categoriaId: dd.categoriaId || "ga-deudas",
        formaPago: dd.formaPago || "", nota: msi ? dd.acreedor : dd.descripcion || "",
        fecha: f, dia: Number(f.slice(8)), monto, pagado, pendiente: Math.max(0, monto - pagado),
        estado: estadoGasto({ monto, pagado, fecha: f, hoy }), periodo: f, ...(msi ? { msi } : {}) });
    }
  }
  return out.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.nombre.localeCompare(b.nombre, "es"));
}

/**
 * Ingresos fijos (nómina, honorarios…) que tocan en `mes`, recibidos o no.
 * [{ clase:'ingreso', ref, nombre, categoriaId, cajaId, cuentaId, fecha, dia, monto, pagado, pendiente, estado, periodo }]
 */
export function ingresosFijosDelMes({ mes, recurrentes = [], agregados }) {
  const { inicio, fin } = rangoMes(mes);
  const out = [];
  for (const r of recurrentes.filter((x) => x.activa !== false && x.tipo === "ingreso")) {
    const recibidoEn = pagosPorOcurrencia(agregados, "recurrente", r);
    for (const f of ocurrencias(r.regla, inicio, fin)) {
      const recibido = recibidoEn(f);
      const monto = Math.max(recibido, montoDeOcurrencia(r.regla, f, r.montoCentavos, recibido));
      out.push({ clase: "ingreso", ref: r, nombre: r.nombre, categoriaId: r.categoriaId, cajaId: r.cajaId, cuentaId: r.cuentaId,
        fecha: f, dia: Number(f.slice(8)), monto, pagado: recibido, pendiente: monto - recibido,
        estado: recibido >= monto ? "Recibido" : "Pendiente", periodo: f });
    }
  }
  return out.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.nombre.localeCompare(b.nombre, "es"));
}

const VINCULOS = [["obligacion", "obligacionId", "obligacionPeriodo"], ["deuda", "deudaId", "deudaPeriodo"], ["ingreso", "recurrenteId", "recurrentePeriodo"]];

/**
 * Movimientos que no están representados por ningún renglón fijo de `filas` (gastosFijosDelMes o
 * ingresosFijosDelMes): los de una vez, y los pagos de algo que ya eliminaste o desactivaste, o que
 * tocaba en otro mes. Todos suman en el total, así que todos deben verse.
 */
export function sinRenglon(movimientos, filas) {
  const reglas = new Map(filas.map((f) => [`${f.clase}:${f.ref.id}`, f.ref.regla]));
  const conRenglon = new Set(filas.map((f) => `${f.clase}:${f.ref.id}:${claveOcurrencia(f.ref.regla, f.periodo)}`));
  return movimientos.filter((m) => {
    const v = VINCULOS.find(([, id, periodo]) => m[id] && m[periodo]);
    if (!v) return true;
    const item = `${v[0]}:${m[v[1]]}`;
    return !conRenglon.has(`${item}:${claveOcurrencia(reglas.get(item), m[v[2]])}`);
  });
}

/** Ingresos fijos esperados en `mes` que aún no se registran ("por cobrar"); monto = lo que falta. */
export function ingresosPorCobrar({ mes, recurrentes = [], agregados }) {
  return ingresosFijosDelMes({ mes, recurrentes, agregados })
    .filter((i) => i.pendiente > 0)
    .map((i) => ({ ...i, monto: i.pendiente, estado: "pendiente" }));
}

/** Fecha con que se registra algo "en" un mes: hoy si es el mes actual; si no, el día 1 de ese mes. */
export function fechaParaMes(mes, hoyF) {
  return hoyF.slice(0, 7) === mes ? hoyF : `${mes}-01`;
}

// Palabras clave → categoría (registro rápido "nombre + monto": la categoría se elige sola).
const PALABRAS_CATEGORIA = {
  gasto: [
    ["vivienda", ["hipoteca", "renta", "infonavit", "fovissste", "cuota de casa", "predial", "mantenimiento"]],
    ["servicios", ["internet", "luz", "cfe", "agua ", "telefono", "celular", "telcel", "izzi", "totalplay", "netflix", "spotify", "streaming", "gas natural"]],
    ["combustible", ["gasolina", "gas ", "diesel", "magna", "premium", "combustible"]],
    ["educacion", ["colegiatura", "escuela", "inscripcion", "curso", "libros", "uniforme"]],
    ["deudas", ["tarjeta", "prestamo", "credito", "abono", "deuda", "mensualidad"]],
    ["comida", ["super", "despensa", "comida", "restaurante", "tacos", "cafe", "mercado", "walmart", "soriana", "oxxo"]],
    ["transporte", ["uber", "didi", "taxi", "camion", "metro", "caseta", "estacionamiento", "transporte"]],
    ["entretenimiento", ["salida", "cine", "fiesta", "bar ", "antro", "viaje", "vacaciones"]],
    ["electrodomesticos", ["refri", "lavadora", "estufa", "microondas", "electrodomestico", "television", "pantalla"]],
    ["negocio", ["material", "equipo", "proveedor", "herramienta", "camara", "alarma", "gps", "sueldo de", "nomina de"]],
    ["casa", ["casa", "limpieza", "muebles", "ferreteria"]],
  ],
  ingreso: [
    ["prestamo-recibido", ["me prestaron", "prestamo recibido"]],
    ["sueldo", ["sueldo", "nomina", "quincena", "imss", "aguinaldo"]],
    ["honorarios", ["honorarios", "asesoria", "consultoria"]],
    ["cobranza", ["cobranza", "cobro", "abono de"]],
    ["instalaciones", ["instalacion"]],
    ["venta-equipo", ["venta", "vendi"]],
    ["software", ["app ", "software", "aplicacion", "licencia", "code-reset", "code reset"]],
  ],
};

const normalizar = (t) => ` ${String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")} `;

/**
 * Elige la categoría según el nombre ("Gasolina" → Combustible).
 * Si ninguna palabra coincide: "Otros gastos" / "Otros ingresos".
 * Solo devuelve categorías activas del tipo pedido.
 */
export function categoriaSugerida(nombre, tipo, categorias = []) {
  const activas = categorias.filter((c) => c.tipo === tipo && c.activa !== false);
  const existe = (id) => activas.some((c) => c.id === id);
  const prefijo = tipo === "ingreso" ? "in" : "ga";
  const texto = normalizar(nombre);
  for (const [sufijo, palabras] of PALABRAS_CATEGORIA[tipo] || []) {
    if (palabras.some((p) => texto.includes(p.endsWith(" ") ? ` ${p}` : p)) && existe(`${prefijo}-${sufijo}`)) return `${prefijo}-${sufijo}`;
  }
  // Una categoría propia con el mismo nombre ("Veterinario") también cuenta.
  const propia = activas.find((c) => normalizar(c.nombre).trim() && texto.includes(normalizar(c.nombre).trim()));
  if (propia && !propia.esFinanciamiento) return propia.id;
  if (existe(`${prefijo}-otros`)) return `${prefijo}-otros`;
  return activas.find((c) => !c.esFinanciamiento)?.id || "";
}

/**
 * Balance del mes (hoja "Balance"):
 *  ingresos       = ingresos registrados (sin préstamos recibidos)
 *  pagado         = gastos registrados en el mes (fijos pagados + gastos de una vez)
 *  pendiente      = lo que falta pagar de los gastos fijos del mes (pendientes + vencidos)
 *  totalGastos    = pagado + pendiente
 *  balance        = ingresos − totalGastos
 *  porCobrar      = ingresos fijos esperados que aún no llegan (informativo, no se suma)
 */
export function balanceDelMes({ mes, obligaciones, deudas, recurrentes, agregados, categorias, hoy }) {
  const flujo = flujoDelMes(agregados?.[mes], categorias);
  const fijos = gastosFijosDelMes({ mes, obligaciones, deudas, agregados, hoy });
  const pendiente = fijos.reduce((a, g) => a + g.pendiente, 0);
  const vencido = fijos.filter((g) => g.estado === "Vencido").reduce((a, g) => a + g.pendiente, 0);
  const porCobrar = ingresosPorCobrar({ mes, recurrentes, agregados }).reduce((a, i) => a + i.monto, 0);
  const totalGastos = flujo.gastos + pendiente;
  return {
    mes,
    ingresos: flujo.ingresos,
    pagado: flujo.gastos,
    pendiente,
    vencido,
    totalGastos,
    balance: flujo.ingresos - totalGastos,
    porCobrar,
    fijos,
    cuentasPagadas: fijos.filter((g) => g.estado === "Pagado").length,
  };
}
