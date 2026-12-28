// ============================================================
// tests/e2e/anio.e2e.mjs — v2.2.0: «Empezar el año de cero».
// Dev: emuladores + servidor local (ver e2e.mjs). Datos ficticios.
//   Movimientos y plan del año pasado + un gasto de este año, en modo
//   cuentas. En Más se empieza de cero (con respaldo): saldos, listas,
//   plan y pantallas sin lo anterior; Cuadrar captura los saldos; no se
//   anota con fecha de antes; al recargar sigue igual; Deshacer regresa
//   todo y Firestore nunca perdió nada.
// ============================================================
import { chromium } from "playwright-core";
import { readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const URL_APP = process.env.E2E_URL || "http://localhost:5178/?emulador&nosw";
const SDK_DIR = process.env.FIREBASE_SDK_DIR;
const SHOTS = process.env.E2E_SHOTS || "e2e-shots";
mkdirSync(SHOTS, { recursive: true });
let ok = 0; const fallas = [];
async function paso(nombre, fn) {
  try { await fn(); ok++; console.log(`✓ ${nombre}`); }
  catch (e) { fallas.push(nombre); console.log(`✗ ${nombre}\n  ${e.message.split("\n")[0]}`); }
}
const esperar = (c, m) => { if (!c) throw new Error(m); };
const HOY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());
const ANIO = Number(HOY.slice(0, 4)); const ANTES = ANIO - 1;
const EMAIL = "anio@code-reset.mx";
await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: EMAIL, password: "secreto123", returnSecureToken: true }),
}).catch(() => {});
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/opt/pw-browsers/chromium" });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/Mexico_City", acceptDownloads: true });
ctx.setDefaultTimeout(10000);
if (SDK_DIR) await ctx.route(/www\.gstatic\.com\/firebasejs\/[\d.]+\/(.+\.js)$/, (r) => r.fulfill({ contentType: "text/javascript", body: readFileSync(join(SDK_DIR, r.request().url().split("/").pop())) }));
await ctx.route(/fonts\./, (r) => r.fulfill({ contentType: "text/css", body: "" }));
const page = await ctx.newPage();
const errores = [];
page.on("pageerror", (e) => errores.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errores.push(m.text()); });
const ir = async (ruta) => { await page.evaluate((r) => { location.hash = `#/${r}`; }, ruta); await page.waitForTimeout(400); };
const sinHojas = () => page.waitForFunction(() => !document.querySelector(".capa"));
const estado = () => page.evaluate(async () => {
  const { getState } = await import("/js/core/state.js");
  const { saldosPor } = await import("/js/domain/saldos.js");
  const s = getState();
  return { saldos: saldosPor(s.agregados, "porCuenta"), crudos: saldosPor(s.agregadosCrudos, "porCuenta"), desde: s.perfil?.config?.anio?.desde || "",
    plan: ["obligaciones", "deudas", "recurrentes", "presupuestos", "metas"].map((c) => s[c].length).join() };
});
const esperarEstado = async (f) => {
  let e; const fin = Date.now() + 8000;
  while (Date.now() < fin) { e = await estado(); if (f(e)) return e; await page.waitForTimeout(150); }
  throw new Error(JSON.stringify(e));
};
const lista = () => page.locator("[data-lista]").innerText();
const abrirHoja = async () => { await ir("mas"); await page.click('[data-accion="nuevo-anio"]'); await page.waitForSelector(".capa--visible"); await page.waitForTimeout(300); };

await page.goto(URL_APP);
await page.fill("#login-email", EMAIL); await page.fill("#login-password", "secreto123"); await page.click("#login-btn");
await page.click('[data-accion="sembrar"]', { timeout: 20000 });
await page.waitForSelector(".form-saldos");

await paso("sin nada de años anteriores: el botón explica desde cuándo se podrá usar", async () => {
  await abrirHoja();
  const t = await page.locator(".capa").innerText();
  esperar(t.includes(`1 de enero de ${ANIO + 1}`) && !(await page.locator("[data-empezar]").count()), t);
  await page.keyboard.press("Escape"); await sinHojas();
});

await page.evaluate(async ({ hoy, antes }) => {
  const { getState } = await import("/js/core/state.js");
  const { cajasRepo, cuentasRepo } = await import("/js/data/catalogosRepo.js");
  const { movimientosRepo } = await import("/js/data/movimientosRepo.js");
  const { obligacionesRepo, deudasRepo } = await import("/js/data/planRepo.js");
  const { perfilRepo } = await import("/js/data/perfilRepo.js");
  const uid = getState().user.uid;
  for (const c of getState().cuentas) cajasRepo.guardar(uid, { id: c.id, nombre: c.nombre, tipo: "operativa", disponibleParaGasto: true, cuentaPredeterminadaId: c.id, color: "#0A84FF", activa: true, orden: 30 });
  cuentasRepo.guardar(uid, { id: "tdc", nombre: "Tarjeta Uno", institucion: "Tarjeta Uno", tipo: "credito", credito: { diaCorte: 5, diaLimite: 25 }, cajaPredeterminadaId: "tdc", activa: true, orden: 9 });
  cajasRepo.guardar(uid, { id: "tdc", nombre: "Tarjeta Uno", tipo: "operativa", disponibleParaGasto: true, cuentaPredeterminadaId: "tdc", color: "#B42318", activa: true, orden: 31 });
  perfilRepo.guardarConfig(uid, { modo: "cuentas", saldosIniciales: "listo" });
  const m = (x) => ({ cajaId: x.cuentaId, categoriaId: "ga-otros", ...x });
  movimientosRepo.crearVarios(uid, [
    m({ tipo: "apertura", fecha: `${antes}-03-01`, montoCentavos: 1000000, cuentaId: "nu", nota: "Saldo inicial" }),
    m({ tipo: "gasto", fecha: `${antes}-12-20`, montoCentavos: 200000, cuentaId: "nu", nota: "Gasto viejo" }),
    m({ tipo: "gasto", fecha: `${antes}-12-21`, montoCentavos: 70000, cuentaId: "tdc", nota: "Compra vieja" }),
    m({ tipo: "gasto", fecha: hoy, montoCentavos: 5000, cuentaId: "nu", nota: "Gasto nuevo" }),
  ]);
  obligacionesRepo.guardar(uid, { nombre: "Internet viejo", montoCentavos: 50000, variable: false, regla: { frecuencia: "mensual", diaMes: 10, desde: `${antes}-01-01` }, cajaId: "nu", cuentaId: "nu", categoriaId: "ga-servicios", activa: true });
  deudasRepo.guardar(uid, { acreedor: "Tienda Norte", saldoInicialCentavos: 300000, pagoCentavos: 100000, regla: { frecuencia: "mensual", diaMes: 10, desde: hoy }, cajaId: "nu", cuentaId: "nu", categoriaId: "ga-deudas", activa: true });
}, { hoy: HOY, antes: ANTES });
const original = await esperarEstado((e) => e.saldos.nu === 795000 && e.saldos.tdc === -70000 && e.plan === "1,1,0,0,0");

await paso("la hoja lista lo que debes; si cancelas la confirmación no cambia nada", async () => {
  await abrirHoja();
  const t = await page.locator(".capa").innerText();
  esperar(t.includes("Tarjeta Uno") && t.includes("$700.00") && t.includes("Tienda Norte") && t.includes("$3,000.00"), t);
  await page.screenshot({ path: join(SHOTS, "anio-hoja.png") });
  const descarga = page.waitForEvent("download");
  await page.click("[data-empezar]");
  const datos = JSON.parse(readFileSync(await (await descarga).path(), "utf8"));
  esperar(datos.data.movimientos.length === 4 && datos.data.deudas.length === 1, "el respaldo no trae todo");
  await page.click(".capa--dialog [data-cancelar]");
  await page.waitForTimeout(500);
  esperar((await estado()).desde === "", "cambió sin confirmar");
});

const empezar = async () => {
  await page.click("[data-empezar]");
  await page.click('.capa--dialog button[type="submit"]');
  await page.waitForFunction(() => location.hash.startsWith("#/cuadrar"));
  await sinHojas();
};
await paso("empezar de cero: saldos solo de este año, plan vacío y Cuadrar abierto; lo guardado sigue completo", async () => {
  await empezar();
  const e = await esperarEstado((x) => x.desde === `${ANIO}-01`);
  esperar(e.saldos.nu === -5000 && !e.saldos.tdc && e.plan === "0,0,0,0,0", JSON.stringify(e));
  esperar(e.crudos.nu === 795000 && e.crudos.tdc === -70000, JSON.stringify(e));
});

await paso("«Deshacer» del aviso regresa todo tal como estaba", async () => {
  await page.click(".toast:has-text('empieza de cero') .toast__accion");
  const e = await esperarEstado((x) => x.desde === "");
  esperar(JSON.stringify(e) === JSON.stringify(original), JSON.stringify(e));
  await abrirHoja();
  await empezar();
  await esperarEstado((x) => x.desde === `${ANIO}-01`);
});

await paso("Cuadrar captura los saldos y la deuda de la tarjeta (que se pide en esta fecha límite)", async () => {
  await page.fill('[data-cuenta="nu"] [data-real]', "6000");
  await page.fill('[data-cuenta="tdc"] [data-real]', "900");
  await page.screenshot({ path: join(SHOTS, "anio-cuadrar.png") });
  await page.click('[data-accion="cuadrar"]');
  await page.click('.capa--dialog button[type="submit"]');
  await esperarEstado((x) => x.saldos.nu === 600000 && x.saldos.tdc === -90000);
  const r = await page.evaluate(async () => (await (await import("/js/services/tarjetas.js")).estadosTarjetas()).find((x) => x.cuenta.id === "tdc").estado.paraNoGenerarIntereses);
  esperar(r === 90000, `pide ${r}`);
});

await paso("listas, tarjetas y Mi mes sin lo anterior, también al recargar en Todos los movimientos", async () => {
  await ir("movimientos");
  await page.waitForFunction(() => document.querySelector("[data-lista]").innerText.includes("Gasto nuevo"));
  esperar(!/viejo|vieja/.test(await lista()), await lista());
  await page.reload();
  await page.waitForFunction(() => document.querySelector("[data-lista]")?.innerText.includes("Gasto nuevo"), null, { timeout: 20000 });
  await page.waitForTimeout(1200);
  esperar(!/viejo|vieja/.test(await lista()), `al recargar: ${await lista()}`);
  await ir(`dashboard?mes=${ANTES}-12`);
  await page.waitForFunction((a) => document.querySelector(".selector-mes__nombre")?.textContent.includes(`${a}`), ANIO);
  esperar(await page.locator('[data-mes-nav="-1"]').isDisabled(), "deja ir a un mes anterior");
  esperar(!/viejo|vieja/.test(await page.locator("#app-content").innerText()), "Mi mes muestra lo viejo");
});

await paso("no se anota un movimiento con fecha del año anterior", async () => {
  const r = await page.evaluate(async (fecha) => {
    const { abrirFormularioMovimiento } = await import("/js/components/movimientoForm.js");
    abrirFormularioMovimiento({ tipo: "gasto" });
    const f = document.querySelector(".capa form");
    f.monto.value = "10"; f.fecha.value = fecha; f.requestSubmit();
    await new Promise((x) => setTimeout(x, 300));
    return document.querySelector('.capa [data-error="fecha"]')?.textContent;
  }, `${ANTES}-12-30`);
  await page.keyboard.press("Escape"); await sinHojas();
  esperar(/fecha de este año/.test(r || ""), `error: ${r}`);
});

await paso("Revisar mis datos cuadra, y la cuenta con historial no se puede eliminar", async () => {
  await ir("mas");
  await page.click('[data-accion="revisar-datos"]');
  await page.waitForSelector(".capa :text('Los saldos cuadran')");
  await page.keyboard.press("Escape"); await sinHojas();
  const r = await page.evaluate(async () => { const { tieneHistorial } = await import("/js/domain/anio.js"); const { getState } = await import("/js/core/state.js"); return tieneHistorial(getState(), "porCuenta", "nu"); });
  esperar(r, "dejaría eliminarla");
});

await paso("volver a ver lo anterior desde Más: regresan movimientos y plan", async () => {
  await abrirHoja();
  await page.screenshot({ path: join(SHOTS, "anio-volver.png") });
  await page.click("[data-volver]");
  await page.click('.capa--dialog button[type="submit"]');
  const e = await esperarEstado((x) => x.desde === "");
  esperar(e.plan === "1,1,0,0,0" && e.saldos.nu === 1400000 && e.saldos.tdc === -160000, JSON.stringify(e));
  await page.waitForFunction(() => location.hash.startsWith("#/cuadrar"));
});

await paso("sin errores de JavaScript", async () => esperar(!errores.length, errores.join(" | ")));
await browser.close();
console.log(`\n${ok} de ${ok + fallas.length} pasos correctos`);
process.exit(fallas.length ? 1 : 0);
