// ============================================================
// tests/regresiones.test.js — v2.1.0: errores encontrados en la
// revisión completa de la app. Cada prueba falla con el código
// de la v2.0.2. (Datos ficticios.)
// ============================================================

import { test, assert } from "./lib.js";
import { parseMonto } from "../js/core/money.js";
import { eventos, resumenDeuda, claveVinculo } from "../js/domain/compromisos.js";
import { gastosFijosDelMes, balanceDelMes } from "../js/domain/mes.js";
import { estadoTarjeta } from "../js/domain/tarjetas.js";
import { mensajeDeFallo, debeAvisar } from "../js/core/fallos.js";

const HOY = "2026-10-07"; // miércoles
const pago = (deudaId, periodo, monto) => ({
  [periodo.slice(0, 7)]: { porDeuda: { [deudaId]: monto }, porVinculo: { [claveVinculo("deuda", deudaId, periodo)]: monto } },
});
const mensual = (diaMes, desde = "2026-10-01") => ({ frecuencia: "mensual", diaMes, desde });
const deuda = (extra) => ({ id: "d1", acreedor: "Acreedor de prueba", cajaId: "a", cuentaId: "b", activa: true, ...extra });

// ---------- Dinero ----------
test("parseMonto: la coma solo separa miles («3500,50» no son $350,050)", () => {
  assert.eq(parseMonto("3500,50"), null);
  assert.eq(parseMonto("12,50"), null);
  assert.eq(parseMonto("1,2,3"), null);
  assert.eq(parseMonto("1234,567"), null);
  assert.eq(parseMonto("1,234,567.89"), 123456789);
  assert.eq(parseMonto("$ 12,500"), 1250000);
});

// ---------- Pago parcial de una deuda ----------
test("deuda con pago parcial: falta el resto de ESA cuota (debía $1,000, pagó $400 → faltan $600)", () => {
  const dd = deuda({ saldoInicialCentavos: 100000, pagoCentavos: 100000, regla: mensual(20) });
  const ag = pago("d1", "2026-10-20", 40000);
  const evs = eventos({ deudas: [dd], agregados: ag, hoy: HOY, hasta: "2026-12-31" });
  assert.eq(evs.map((e) => [e.periodo, e.monto, e.estado]), [["2026-10-20", 60000, "parcial"]]);
});

test("deuda: pagar más de la mitad de la última cuota no la da por pagada", () => {
  const dd = deuda({ saldoInicialCentavos: 100000, pagoCentavos: 100000, regla: mensual(20) });
  const evs = eventos({ deudas: [dd], agregados: pago("d1", "2026-10-20", 70000), hoy: HOY, hasta: "2026-11-30" });
  assert.eq(evs.map((e) => [e.periodo, e.monto]), [["2026-10-20", 30000]]);
});

test("resumen de deuda: el siguiente pago es la cuota a medias, no la de después", () => {
  const dd = deuda({ saldoInicialCentavos: 300000, pagoCentavos: 100000, regla: mensual(20) });
  const r = resumenDeuda(dd, pago("d1", "2026-10-20", 40000), HOY);
  assert.eq([r.proximaFecha, r.proximoMonto, r.pagosRestantes, r.fechaLiquidacion], ["2026-10-20", 60000, 3, "2026-12-20"]);
});

// ---------- Cuotas de más ----------
test("Mi mes: una deuda semanal a punto de terminar no pide más de lo que se debe", () => {
  // Debe $1,500 y paga $1,000 cada viernes: en octubre faltan $1,000 + $500, no cuatro pagos.
  const dd = deuda({ saldoInicialCentavos: 150000, pagoCentavos: 100000, regla: { frecuencia: "semanal", diaSemana: 5, desde: "2026-10-09" } });
  const filas = gastosFijosDelMes({ mes: "2026-10", deudas: [dd], agregados: {}, hoy: HOY });
  assert.eq(filas.map((f) => [f.periodo, f.monto]), [["2026-10-09", 100000], ["2026-10-16", 50000]]);
});

test("Mi mes: ver un mes futuro no muestra cuotas de una deuda que ya habrá terminado", () => {
  const dd = deuda({ saldoInicialCentavos: 200000, pagoCentavos: 100000, regla: mensual(20) }); // oct y nov
  const de = (mes) => balanceDelMes({ mes, deudas: [dd], agregados: {}, hoy: HOY }).pendiente;
  assert.eq([de("2026-10"), de("2026-11"), de("2026-12"), de("2027-05")], [100000, 100000, 0, 0]);
});

test("Mi mes: lo pagado se conserva y la última cuota ajusta los centavos", () => {
  const dd = deuda({ saldoInicialCentavos: 100000, pagoCentavos: 33334, regla: mensual(20) });
  const ag = pago("d1", "2026-10-20", 33334);
  const de = (mes) => gastosFijosDelMes({ mes, deudas: [dd], agregados: ag, hoy: "2026-10-21" }).map((f) => [f.monto, f.pagado, f.estado]);
  assert.eq([de("2026-10"), de("2026-11"), de("2026-12"), de("2027-01")],
    [[[33334, 33334, "Pagado"]], [[33334, 0, "Pendiente"]], [[33332, 0, "Pendiente"]], []]);
});

test("tarjeta: una mensualidad pagada a medias pide el resto para no generar intereses", () => {
  const cuenta = { id: "t", nombre: "Tarjeta", tipo: "credito", credito: { diaCorte: 1, diaLimite: 20 } };
  const msi = deuda({ tarjetaId: "t", meses: 3, saldoInicialCentavos: 100000, pagoCentavos: 100000, regla: mensual(20) });
  const e = estadoTarjeta({ cuenta, deudas: [msi], agregados: pago("d1", "2026-10-20", 40000), hoy: HOY });
  assert.eq(e.pendienteMsi, 60000);
});

// ---------- Errores silenciosos ----------
test("fallos: mensaje entendible, sin conexión distinto, y no se repite en bucle", () => {
  assert.ok(/conexión/i.test(mensajeDeFallo(new TypeError("Failed to fetch dynamically imported module: x"))));
  assert.ok(/no tienes permiso/i.test(mensajeDeFallo({ code: "permission-denied" })));
  assert.ok(!/undefined|TypeError/.test(mensajeDeFallo(new TypeError("x is undefined"))));
  const memoria = new Map();
  assert.ok(debeAvisar("a", 0, memoria));
  assert.no(debeAvisar("a", 5000, memoria), "el mismo error seguido no se repite");
  assert.ok(debeAvisar("b", 5000, memoria), "otro error sí se avisa");
  assert.ok(debeAvisar("a", 61000, memoria), "pasado un minuto se vuelve a avisar");
  for (let i = 0; i < 20; i++) debeAvisar(`x${i}`, 61000, memoria);
  assert.no(debeAvisar("otro distinto", 61000, memoria), "muchos errores distintos a la vez tampoco inundan la pantalla");
});
