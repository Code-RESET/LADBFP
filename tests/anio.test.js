// Pruebas de «Empezar el año de cero» (v2.2.0). Datos ficticios.
import { test, assert } from "./lib.js";
import { inicioDe, agregadosDesde, sinOcultos, estadoReinicio, nuevoAnio, pendientesDeCapturar, tieneHistorial } from "../js/domain/anio.js";
import { agregadosDesdeMovimientos, construirMovimiento, validarMovimiento } from "../js/domain/movimientos.js";
import { saldosPor } from "../js/domain/saldos.js";
import { cuadreDe } from "../js/domain/cuadre.js";
import { estadoTarjeta, conDeudaInicialEnSuCorte } from "../js/domain/tarjetas.js";
import { configAlRestaurar } from "../js/domain/respaldo.js";

const mov = (x) => construirMovimiento({ cajaId: "banco", cuentaId: "banco", ...x });
const MOVS = [
  mov({ tipo: "apertura", fecha: "2026-05-01", montoCentavos: 100000 }),
  mov({ tipo: "gasto", fecha: "2026-12-31", montoCentavos: 30000, categoriaId: "ga-otros" }),
  mov({ tipo: "gasto", fecha: "2027-01-02", montoCentavos: 5000, categoriaId: "ga-otros" }),
];
const AGG = agregadosDesdeMovimientos(MOVS);
const PERFIL = { config: { anio: { desde: "2027-01", ocultos: { deudas: ["d1"] }, modo: "", previo: null } } };

test("año nuevo: solo cuenta lo del año; lo guardado no cambia", () => {
  const copia = JSON.stringify(AGG);
  assert.eq(saldosPor(agregadosDesde(AGG, "2027-01")).banco, -5000);
  assert.eq(saldosPor(agregadosDesde(AGG, "")).banco, 65000);
  assert.eq(JSON.stringify(AGG), copia);
  assert.eq(sinOcultos([{ id: "d1" }, { id: "d2" }], "deudas", PERFIL), [{ id: "d2" }]);
  assert.eq(sinOcultos([{ id: "d1" }], "deudas", { config: { anio: null } }), [{ id: "d1" }]);
  assert.eq(inicioDe({ config: { anio: { desde: "2027-13" } } }), "");
});

test("año nuevo: en diciembre espera, en enero está listo y después queda hecho", () => {
  const solo2026 = agregadosDesdeMovimientos(MOVS.slice(0, 2));
  assert.eq(estadoReinicio({ agregados: solo2026, perfil: {}, hoy: "2026-12-31" }), { estado: "esperar", anio: 2027, desde: "2027-01" });
  assert.eq(estadoReinicio({ agregados: solo2026, perfil: {}, hoy: "2027-01-01" }), { estado: "listo", anio: 2027, desde: "2027-01" });
  assert.eq(estadoReinicio({ agregados: agregadosDesde(AGG, "2027-01"), perfil: PERFIL, hoy: "2027-06-01" }).estado, "hecho");
  assert.eq(estadoReinicio({ agregados: agregadosDesde(AGG, "2027-01"), perfil: PERFIL, hoy: "2028-01-01" }), { estado: "listo", anio: 2028, desde: "2028-01" });
});

test("año nuevo: el segundo año suma lo oculto y Deshacer regresa al anterior", () => {
  const uno = nuevoAnio({ perfil: {}, deudas: [{ id: "d1" }], metas: [{ id: "m1" }] }, "2027-01");
  assert.eq(uno.previo, null);
  assert.eq(uno.ocultos.deudas, ["d1"]);
  const dos = nuevoAnio({ perfil: { config: { anio: uno, modo: "cuentas" } }, deudas: [{ id: "d2" }], metas: [] }, "2028-01");
  assert.eq(dos.ocultos.deudas, ["d1", "d2"]);
  assert.eq(dos.ocultos.metas, ["m1"]);
  assert.eq(dos.previo.desde, "2027-01");
  assert.eq(dos.previo.ocultos.deudas, ["d1"]);
  assert.no("previo" in dos.previo);
});

test("año nuevo: no se puede anotar con fecha de antes ni eliminar una cuenta con historial", () => {
  const m = { tipo: "gasto", fecha: "2026-12-31", montoCentavos: 100, cajaId: "a", cuentaId: "a", categoriaId: "c" };
  assert.ok(validarMovimiento(m).ok);
  assert.ok(validarMovimiento(m, { inicio: "2027-01" }).errores.fecha);
  assert.ok(validarMovimiento({ ...m, fecha: "2027-01-01" }, { inicio: "2027-01" }).ok);
  assert.ok(tieneHistorial({ agregados: {}, agregadosCrudos: AGG }, "porCuenta", "banco"));
  assert.no(tieneHistorial({ agregados: {}, agregadosCrudos: AGG }, "porCuenta", "otro"));
});

test("año nuevo: la deuda de la tarjeta se pide en esta fecha límite, no hasta el mes siguiente, ni sale vencida", () => {
  const cuenta = { id: "tdc", nombre: "Tarjeta Uno", tipo: "credito" };
  for (const [diaCorte, diaLimite, hoy, limite] of [[28, 15, "2027-01-05", "2027-01-15"], [3, 23, "2027-01-05", "2027-01-23"], [20, 10, "2027-01-02", "2027-01-10"], [1, 20, "2027-01-01", "2027-01-20"]]) {
    const t = { ...cuenta, credito: { diaCorte, diaLimite } };
    const { movimiento } = cuadreDe({ cuenta: t, real: 80000, cajaId: "tdc", hoy, inicio: "2027-01" });
    assert.ok(movimiento.fecha >= "2027-01-01", movimiento.fecha);
    const m = construirMovimiento(movimiento);
    const e = estadoTarjeta({ cuenta: t, agregados: agregadosDesdeMovimientos([m]), movimientos: conDeudaInicialEnSuCorte([m], t.credito, "2027-01"), hoy });
    assert.eq([e.paraNoGenerarIntereses, e.fechaLimite, e.estado], [80000, limite, "por-pagar"]);
  }
});

test("año nuevo: lo que debes se lista para anotarlo", () => {
  const agregados = agregadosDesdeMovimientos([mov({ tipo: "gasto", fecha: "2026-12-01", montoCentavos: 7000, cajaId: "tdc", cuentaId: "tdc", categoriaId: "x" })]);
  assert.eq(pendientesDeCapturar({ cuentas: [{ id: "tdc", nombre: "Uno", tipo: "credito" }], agregados, hoy: "2027-01-01",
    deudas: [{ id: "d", acreedor: "Tienda", saldoInicialCentavos: 9000, pagoCentavos: 3000, regla: { frecuencia: "mensual", diaMes: 5, desde: "2026-12-01" } }] }),
  [{ nombre: "💳 Uno", monto: 7000 }, { nombre: "Tienda", monto: 9000 }]);
});

test("año nuevo: restaurar un respaldo no esconde los movimientos de una cuenta que ya tenía", () => {
  const anio = PERFIL.config.anio;
  assert.eq(configAlRestaurar({ anio }, {}, {}).anio, anio);
  assert.no("anio" in configAlRestaurar({ anio }, {}, { teniaMovimientos: true }));
  assert.eq(configAlRestaurar({ anio }, { anio: null }, { teniaMovimientos: true }).anio, null);
});
