// ============================================================
// tests/regresiones2.test.js — v2.1.2: errores encontrados en la
// tercera revisión. Cada prueba falla con el código de la v2.1.1.
// (Datos ficticios.)
// ============================================================

import { test, assert } from "./lib.js";
import * as compromisos from "../js/domain/compromisos.js";
import * as mes from "../js/domain/mes.js";
import * as respaldo from "../js/domain/respaldo.js";
import * as tarjetas from "../js/domain/tarjetas.js";
import { reporteMes } from "../js/domain/reporte.js";
import { porPagar } from "../js/domain/porPagar.js";
import { aportacionesDelMes } from "../js/domain/metas.js";
import { diferenciasAgregados } from "../js/domain/saldos.js";
import { construirMovimiento, agregadosDesdeMovimientos, deltasAgregados } from "../js/domain/movimientos.js";

const HOY = "2026-12-20";
const mensual = (diaMes, desde = "2026-10-01") => ({ frecuencia: "mensual", diaMes, desde });
const fijo = (extra) => ({ id: "o1", nombre: "Renta", montoCentavos: 10000, categoriaId: "ga-1", cajaId: "a", cuentaId: "b", activa: true, regla: mensual(5), ...extra });
const pago = (fecha, monto, extra = {}) => construirMovimiento({ tipo: "gasto", fecha, montoCentavos: monto, cajaId: "a", cuentaId: "b", categoriaId: "ga-1", nota: "Pago", ...extra });
const deRenta = (periodo, monto = 10000, fecha = periodo) => pago(fecha, monto, { obligacionId: "o1", obligacionPeriodo: periodo });
const suma = (lista, campo) => lista.reduce((a, x) => a + x[campo], 0);
const excel = (movimientos, datos = {}, m = "2026-12") =>
  reporteMes({ mes: m, hoy: HOY, categorias: [], agregados: agregadosDesdeMovimientos(movimientos), movimientos: movimientos.filter((x) => x.mes === m), ...datos });

// ---------- Lo que suma en el total se ve en la lista ----------
test("un pago de un gasto fijo eliminado, desactivado o de otro mes sigue en la lista (sumaba en el total y no se veía)", () => {
  const casos = {
    eliminado: [[deRenta("2026-12-05")], []],
    desactivado: [[deRenta("2026-12-05")], [fijo({ activa: false })]],
    "pagado este mes, tocaba en noviembre": [[deRenta("2026-11-05", 10000, "2026-12-10")], [fijo()]],
  };
  for (const [caso, [movs, obligaciones]] of Object.entries(casos)) {
    const r = excel(movs, { obligaciones });
    assert.eq(suma(r.gastos, "pagado"), r.balance.pagado, caso);
  }
});

test("lo mismo con ingresos, y un pago normal no sale dos veces", () => {
  const cobro = construirMovimiento({ tipo: "ingreso", fecha: "2026-12-05", montoCentavos: 5000, cajaId: "a", cuentaId: "b", categoriaId: "in-1", recurrenteId: "r1", recurrentePeriodo: "2026-12-05" });
  const nomina = { id: "r1", nombre: "Nómina", tipo: "ingreso", montoCentavos: 5000, categoriaId: "in-1", cajaId: "a", cuentaId: "b", activa: true, regla: mensual(5) };
  assert.eq(excel([cobro]).ingresos.map((i) => i.recibido), [5000], "eliminado");
  assert.eq(excel([cobro], { recurrentes: [nomina] }).ingresos.map((i) => i.recibido), [5000], "normal");
  assert.eq(excel([deRenta("2026-12-05")], { obligaciones: [fijo()] }).gastos.length, 1);
});

test("pagar de más un recibo: el renglón vale lo que pagaste, igual que el total", () => {
  const r = excel([deRenta("2026-12-05", 12500)], { obligaciones: [fijo()] });
  assert.eq([r.gastos[0].monto, r.gastos[0].pagado, r.balance.totalGastos], [12500, 12500, 12500]);
});

// ---------- Cambiar el día ----------
test("cambiar el día de un gasto ya pagado no lo vuelve a pedir ni lo cuenta dos veces", () => {
  const b = mes.balanceDelMes({ mes: "2026-12", obligaciones: [fijo({ regla: mensual(10) })], agregados: agregadosDesdeMovimientos([deRenta("2026-12-05")]), categorias: [], hoy: HOY });
  assert.eq([b.totalGastos, b.pendiente, b.fijos[0].estado], [10000, 0, "Pagado"]);
});

test("cambiar el día: también en deudas y en pagos semanales", () => {
  const dd = { id: "d1", acreedor: "Prestamista", saldoInicialCentavos: 30000, pagoCentavos: 10000, cajaId: "a", cuentaId: "b", activa: true, regla: mensual(28) };
  const ag = agregadosDesdeMovimientos([pago("2026-12-20", 10000, { deudaId: "d1", deudaPeriodo: "2026-12-20" })]);
  assert.eq(compromisos.resumenDeuda(dd, ag, HOY).proximaFecha, "2027-01-28");
  // Pagado el lunes 14; ahora toca los viernes: esa semana (viernes 18) ya está.
  const semanal = fijo({ regla: { frecuencia: "semanal", diaSemana: 5, desde: "2026-12-14" } });
  const filas = mes.gastosFijosDelMes({ mes: "2026-12", obligaciones: [semanal], agregados: agregadosDesdeMovimientos([deRenta("2026-12-14")]), hoy: HOY });
  assert.eq(filas.map((f) => [f.fecha, f.estado]), [["2026-12-18", "Pagado"], ["2026-12-25", "Pendiente"]]);
});

// ---------- Subir el monto ----------
const subir = (nuevo, anterior, campo) => (compromisos.conMontoAnterior || ((x) => x))(nuevo, anterior, campo, HOY);

test("subir la renta no deja vencidos los meses que ya se pagaron con el monto de antes", () => {
  const ag = agregadosDesdeMovimientos([deRenta("2026-10-05"), deRenta("2026-11-05")]);
  const nueva = subir(fijo({ montoCentavos: 12000 }), fijo(), "montoCentavos");
  const avisos = porPagar({ obligaciones: [nueva], agregados: ag, hoy: "2026-12-04" });
  assert.eq(avisos.map((x) => [x.fecha, x.monto]), [["2026-12-05", 12000]]);
  const nov = mes.balanceDelMes({ mes: "2026-11", obligaciones: [nueva], agregados: ag, categorias: [], hoy: HOY });
  assert.eq([nov.totalGastos, nov.pendiente], [10000, 0]);
});

test("subir el monto: un mes sin pagar o a medias pide el nuevo, y se recuerdan varias subidas", () => {
  const uno = subir(fijo({ montoCentavos: 12000 }), fijo(), "montoCentavos");
  // El formulario arma la regla de nuevo (sin `antes`): no se pierde lo anterior.
  const dos = compromisos.conMontoAnterior({ ...uno, montoCentavos: 15000, regla: mensual(5) }, uno, "montoCentavos", "2027-02-10");
  const ag = agregadosDesdeMovimientos([deRenta("2026-10-05"), deRenta("2026-11-05", 4000), deRenta("2027-01-05", 12000)]);
  const de = (m) => mes.balanceDelMes({ mes: m, obligaciones: [dos], agregados: ag, categorias: [], hoy: "2027-02-10" }).pendiente;
  assert.eq([de("2026-10"), de("2026-11"), de("2026-12"), de("2027-01"), de("2027-02")], [0, 11000, 15000, 0, 15000]);
});

test("subir el pago de una deuda, un ingreso o una meta: los meses anteriores siguen completos", () => {
  const dd = { id: "d1", acreedor: "Prestamista", saldoInicialCentavos: 100000, pagoCentavos: 10000, cajaId: "a", cuentaId: "b", activa: true, regla: mensual(5) };
  const ag = agregadosDesdeMovimientos([pago("2026-11-05", 10000, { deudaId: "d1", deudaPeriodo: "2026-11-05" })]);
  const f = mes.gastosFijosDelMes({ mes: "2026-11", deudas: [subir({ ...dd, pagoCentavos: 15000 }, dd, "pagoCentavos")], agregados: ag, hoy: HOY });
  assert.eq([f[0].estado, f[0].monto], ["Pagado", 10000]);
  const meta = { id: "g", nombre: "Viaje", objetivoCentavos: 900000, aportacionCentavos: 10000, cajaOrigenId: "a", cajaAhorroId: "h", activa: true, regla: mensual(5) };
  const agM = agregadosDesdeMovimientos([construirMovimiento({ tipo: "transferencia", fecha: "2026-11-05", montoCentavos: 10000, cajaId: "a", cuentaId: "b", cajaDestinoId: "h", cuentaDestinoId: "b", metaId: "g", metaPeriodo: "2026-11-05" })]);
  const m = aportacionesDelMes({ mes: "2026-11", metas: [subir({ ...meta, aportacionCentavos: 20000 }, meta, "aportacionCentavos")], agregados: agM, hoy: HOY });
  assert.eq(m[0].estado, "Aportado");
});

// ---------- Revisar mis datos ----------
test("Revisar mis datos detecta una categoría, una deuda o un pago desajustado aunque el saldo cuadre", () => {
  const original = pago("2026-12-05", 10000, { deudaId: "d1", deudaPeriodo: "2026-12-05" });
  const enTelefono1 = { ...original, categoriaId: "ga-2" };
  const enTelefono2 = { ...original, categoriaId: "ga-3" };
  // Los dos editan la misma copia: cada uno resta la categoría original.
  const guardados = agregadosDesdeMovimientos([original]);
  const sumar = (d, o) => { for (const [k, v] of Object.entries(o)) { if (typeof v === "number") d[k] = (d[k] || 0) + v; else sumar(d[k] ??= {}, v); } };
  sumar(guardados, deltasAgregados(original, enTelefono1));
  sumar(guardados, deltasAgregados(original, enTelefono2));
  const reales = agregadosDesdeMovimientos([enTelefono2]);
  assert.eq(diferenciasAgregados(guardados, reales).map((d) => [d.dimension, d.id, d.guardado, d.calculado]),
    [["porCategoria", "ga-1", -10000, 0], ["porCategoria", "ga-2", 10000, 0]]);
  const sinDeuda = structuredClone(reales);
  sinDeuda["2026-12"].porDeuda.d1 = 0;
  assert.eq(diferenciasAgregados(sinDeuda, reales).map((d) => d.dimension), ["porDeuda"]);
  assert.eq(diferenciasAgregados(reales, structuredClone(reales)), []);
});

// ---------- Restaurar ----------
test("restaurar un respaldo de «solo cuentas» no activa ese modo si hay bancos sin convertir", () => {
  const f = respaldo.configAlRestaurar || ((c, a) => ({ ...c, ...a }));
  const convertidos = { cajas: [{ id: "b1" }], cuentas: [{ id: "b1" }] };
  assert.eq(f({ modo: "cuentas", tema: "dark" }, {}, convertidos), { modo: "cuentas", tema: "dark" });
  assert.eq(f({ modo: "cuentas", tema: "dark" }, {}, { cajas: [{ id: "b1" }, { id: "casa" }], cuentas: [{ id: "b1" }, { id: "b2" }] }), { tema: "dark" });
  assert.eq(f({ modo: "cuentas" }, { modo: "cajas" }, convertidos), { modo: "cajas" });
});

// ---------- Tarjetas ----------
test("corregir los días de la tarjeta mueve sus compras a meses", () => {
  const f = tarjetas.reglaConNuevosDias || ((d) => d.regla);
  const viejo = { diaCorte: 15, diaLimite: 5 };
  const d = tarjetas.deudaDeMsi({ descripcion: "Bici", montoCentavos: 120000, meses: 12, fechaCompra: "2026-10-20", cajaId: "a", tarjetaId: "t" }, { id: "t", nombre: "T", credito: viejo }, { cuentaPagoId: "b" });
  assert.eq(d.regla, { frecuencia: "mensual", diaMes: 5, desde: "2026-12-05" });
  assert.eq(f(d, { diaCorte: 15, diaLimite: 25 }, false), { frecuencia: "mensual", diaMes: 25, desde: "2026-11-25" });
  assert.eq(f(d, { diaCorte: 15, diaLimite: 25 }, true), { frecuencia: "mensual", diaMes: 25, desde: "2026-12-25" }, "con pagos, cada mensualidad sigue en su mes");
});
