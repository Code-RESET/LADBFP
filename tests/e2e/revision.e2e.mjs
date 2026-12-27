// ============================================================
// tests/e2e/revision.e2e.mjs — v2.1.0: errores encontrados en la
// revisión completa. Cada paso falla con el código de la v2.0.2
// (el de la imagen que no baja, con el primer arranque.js de la v2.1.0).
// Dev: emuladores + servidor local (ver e2e.mjs). Datos ficticios.
//   Errores silenciosos (aviso global, arranque, configuración),
//   doble toque al pagar, listas que no se actualizaban, carreras
//   entre filtros, respaldo con el servidor caído, meses con más de
//   300 gastos y la app abierta de un día para otro.
// ============================================================
import { chromium } from "playwright-core";
import { readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { sumarDias } from "../../js/core/dates.js";

const URL_APP = process.env.E2E_URL || "http://localhost:5178/?emulador&nosw";
const SDK_DIR = process.env.FIREBASE_SDK_DIR;
mkdirSync(process.env.E2E_SHOTS || "e2e-shots", { recursive: true });
const EMAIL = "revision@code-reset.mx";

let ok = 0; const fallas = [];
async function paso(nombre, fn) {
  try { await fn(); ok++; console.log(`✓ ${nombre}`); }
  catch (e) { fallas.push(nombre); console.log(`✗ ${nombre}\n  ${e.message.split("\n")[0]}`); }
}
const esperar = (c, m) => { if (!c) throw new Error(m); };
const HOY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());
const dia = (f) => Number(f.slice(8));
const PRIMERO = `${HOY.slice(0, 7)}-01`;
const CREDITO = { diaCorte: dia(sumarDias(HOY, -5)), diaLimite: dia(sumarDias(HOY, 15)) };

await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: EMAIL, password: "secreto123", returnSecureToken: true }),
}).catch(() => {});

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/opt/pw-browsers/chromium" });
async function contexto({ sinSdk = false } = {}) {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/Mexico_City" });
  c.setDefaultTimeout(8000);
  if (sinSdk) await c.route(/www\.gstatic\.com/, (r) => r.abort());
  else if (SDK_DIR) await c.route(/www\.gstatic\.com\/firebasejs\/[\d.]+\/(.+\.js)$/, (r) => r.fulfill({ contentType: "text/javascript", body: readFileSync(join(SDK_DIR, r.request().url().split("/").pop())) }));
  await c.route(/fonts\./, (r) => r.fulfill({ contentType: "text/css", body: "" }));
  return c;
}

await paso("si la app no puede arrancar lo dice y ofrece reintentar (antes: el logo para siempre)", async () => {
  const c = await contexto({ sinSdk: true });
  const p = await c.newPage();
  await p.goto(URL_APP);
  await p.waitForSelector("#splash button:has-text('Reintentar')");
  await c.close();
});

await paso("una imagen que no baja no se anuncia como «no se pudo abrir la app»", async () => {
  const c = await contexto();
  await c.route(/icon-192\.png/, (r) => r.abort());
  // La app tarda en llegar: mientras tanto ya falló el logo.
  await c.route(/js\/app\.js/, async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.continue(); });
  const p = await c.newPage();
  await p.addInitScript(() => { window.__avisos = 0; new MutationObserver(() => { if (document.querySelector(".splash__error")) window.__avisos++; }).observe(document, { childList: true, subtree: true }); });
  await p.goto(URL_APP);
  await p.waitForSelector("#login-form", { state: "visible" });
  const n = await p.evaluate(() => window.__avisos);
  await c.close();
  esperar(n === 0, "mostró un aviso falso antes de abrir");
});

const ctx = await contexto();
const page = await ctx.newPage();
const sinHojas = () => page.waitForFunction(() => !document.querySelector(".capa"));
const ir = async (ruta) => { await page.evaluate((r) => { location.hash = `#/${r}`; }, ruta); await page.waitForTimeout(300); };
const crear = (movs) => page.evaluate(async (lista) => {
  const { movimientosRepo } = await import("/js/data/movimientosRepo.js");
  const { getState } = await import("/js/core/state.js");
  return movimientosRepo.crearVarios(getState().user.uid, lista);
}, movs);
const activosCon = (campo, valor) => page.evaluate(async ([k, v]) => {
  const { movimientosRepo } = await import("/js/data/movimientosRepo.js");
  const { getState } = await import("/js/core/state.js");
  const out = [];
  await movimientosRepo.recorrerTodos(getState().user.uid, (l) => out.push(...l));
  return out.filter((m) => m.estado === "activo" && m[k] === v).length;
}, [campo, valor]);
const gasto = (nota, monto, extra = {}) => ({ tipo: "gasto", fecha: HOY, montoCentavos: monto, cajaId: "hd-credit", cuentaId: "bbva-hd", categoriaId: "ga-otros", nota, ...extra });

await page.goto(URL_APP);
await page.fill("#login-email", EMAIL); await page.fill("#login-password", "secreto123"); await page.click("#login-btn");
await page.waitForSelector('[data-accion="sembrar"]', { timeout: 20000 });

await paso("crear los datos iniciales falla: el botón se puede volver a tocar y no dice «✓ creadas»", async () => {
  await page.evaluate(async () => {
    const { getState } = await import("/js/core/state.js");
    window.__uid = getState().user.uid;
    getState().user = { ...getState().user, uid: "otro-usuario" }; // Firebase lo rechaza (permission-denied)
  });
  await page.click('[data-accion="sembrar"]');
  await page.waitForSelector(".toast--error");
  const estado = await page.evaluate(() => ({ off: document.querySelector('[data-accion="sembrar"]').disabled, toasts: [...document.querySelectorAll(".toast")].map((t) => t.textContent) }));
  await page.evaluate(async () => { const { getState } = await import("/js/core/state.js"); getState().user = { ...getState().user, uid: window.__uid }; document.querySelector('[data-accion="sembrar"]').disabled = false; });
  esperar(!estado.off, "el botón se quedó deshabilitado");
  esperar(!estado.toasts.some((t) => t.includes("✓")), `dijo ${estado.toasts}`);
});

await page.click('[data-accion="sembrar"]');
await page.waitForSelector(".form-saldos");
await page.waitForFunction(() => document.querySelectorAll(".form-saldos select option").length > 5);
await page.fill('input[name="monto-hd-credit"]', "50000");
await page.click('.form-saldos button[type="submit"]');
await page.waitForSelector(".hero");
await page.evaluate(async ({ credito, primero }) => {
  const { cuentasRepo } = await import("/js/data/catalogosRepo.js");
  const { obligacionesRepo, deudasRepo } = await import("/js/data/planRepo.js");
  const { getState } = await import("/js/core/state.js");
  const uid = getState().user.uid;
  cuentasRepo.guardar(uid, { id: "tdc", nombre: "Tarjeta Uno", institucion: "Tarjeta Uno", tipo: "credito", credito, cajaPredeterminadaId: "hd-credit", activa: true, orden: 9 });
  obligacionesRepo.guardar(uid, { id: "internet", nombre: "Internet", montoCentavos: 50000, variable: false, categoriaId: "ga-servicios", cajaId: "hd-credit", cuentaId: "bbva-hd", activa: true,
    regla: { frecuencia: "mensual", diaMes: 28, desde: primero } });
  deudasRepo.guardar(uid, { id: "msi10", acreedor: "Tarjeta Uno", descripcion: "Bicicleta", saldoInicialCentavos: 1000000, pagoCentavos: 100000, cajaId: "hd-credit", cuentaId: "bbva-hd", categoriaId: "ga-otros",
    regla: { frecuencia: "mensual", diaMes: 28, desde: sumar(primero, 62) }, tarjetaId: "tdc", meses: 10, fechaCompra: primero, tasaAnual: 0, activa: true });
  function sumar(f, n) { const d = new Date(`${f}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
}, { credito: CREDITO, primero: PRIMERO });

await paso("aviso global: un error que nadie atrapó se ve, y repetido no inunda la pantalla", async () => {
  await page.evaluate(() => {
    document.querySelectorAll(".toast").forEach((t) => t.remove());
    for (let i = 0; i < 5; i++) Promise.reject(new Error("prueba"));
    setTimeout(() => { throw new Error("prueba"); }, 0);
  });
  await page.waitForSelector(".toast--error");
  await page.waitForTimeout(300);
  esperar(await page.locator(".toast--error").count() === 1, `${await page.locator(".toast--error").count()} avisos`);
  esperar(!/prueba|Error/.test(await page.locator(".toast--error").innerText()), "muestra el error técnico");
});

await paso("si Firebase rechaza un cambio de configuración, se avisa (antes se perdía en silencio)", async () => {
  await page.evaluate(async () => {
    document.querySelectorAll(".toast").forEach((t) => t.remove());
    const { perfilRepo } = await import("/js/data/perfilRepo.js");
    perfilRepo.guardarConfig("otro-usuario", { tema: "dark" });
  });
  await page.waitForSelector(".toast--error:has-text('permiso')");
});

await paso("doble toque en ☐: el gasto fijo se paga una sola vez", async () => {
  await ir("dashboard");
  await page.waitForSelector('[data-marcar][aria-label^="Internet"]');
  await page.evaluate(() => { const b = document.querySelector('[data-marcar][aria-label^="Internet"]'); b.click(); b.click(); });
  await page.waitForTimeout(800);
  esperar(await activosCon("obligacionId", "internet") === 1, `se guardaron ${await activosCon("obligacionId", "internet")} pagos`);
});

await paso("doble toque en «Registrar pago» de la tarjeta: un solo pago", async () => {
  await crear([gasto("Compra vieja", 300000, { cuentaId: "tdc", fecha: sumarDias(HOY, -10) })]);
  await ir("tarjetas");
  await page.click('[data-pagar="tdc"]');
  await page.waitForSelector(".capa--visible");
  await page.waitForTimeout(300);
  await page.fill('.capa input[name="monto"]', "1000");
  await page.dblclick('.capa button[type="submit"]');
  await sinHojas();
  await page.waitForTimeout(500);
  const n = await activosCon("cuentaDestinoId", "tdc");
  esperar(n === 1, `se guardaron ${n} pagos`);
});

await paso("cambiar la fecha de una compra (mismo mes o anterior) recalcula qué pagar de la tarjeta", async () => {
  // Una compra de después del corte pasa a antes del corte: ahora sí entra en este pago.
  const [id] = await crear([gasto("Compra movida", 77700, { cuentaId: "tdc", fecha: HOY })]);
  await page.waitForFunction(() => document.querySelector('[data-tarjeta="tdc"]')?.innerText.includes("777.00"));
  const antes = await page.locator('[data-tarjeta="tdc"] .tarjeta-credito__estado').innerText();
  await page.evaluate(async ({ id, fecha, base }) => {
    const { movimientosRepo } = await import("/js/data/movimientosRepo.js");
    const { getState } = await import("/js/core/state.js");
    // Mismo mes contable: ningún total del mes cambia, solo el día.
    movimientosRepo.editar(getState().user.uid, { id, ...base, mes: base.fecha.slice(0, 7), estado: "activo", ts: 1 }, { ...base, fecha });
  }, { id, fecha: sumarDias(HOY, -6), base: gasto("Compra movida", 77700, { cuentaId: "tdc" }) });
  await page.waitForFunction((t) => document.querySelector('[data-tarjeta="tdc"] .tarjeta-credito__estado')?.innerText !== t, antes)
    .catch(() => { throw new Error(`sigue diciendo «${antes}»`); });
});

await paso("renombrar un gasto se ve al momento en Mi mes (antes seguía el nombre viejo)", async () => {
  await crear([gasto("Cafe viejo", 4500)]);
  await ir("dashboard");
  await page.click('#seccion-gastos [data-abrir]:has-text("Cafe viejo")');
  await page.waitForSelector(".capa--visible");
  await page.waitForTimeout(300);
  await page.fill('.capa input[name="nombre"]', "Otra cosa nueva");
  await page.click('.capa button[type="submit"]');
  await sinHojas();
  await page.waitForSelector('#seccion-gastos [data-abrir]:has-text("Otra cosa nueva")');
});

await paso("editar una compra a 10 meses no la cambia a 12 sin avisar", async () => {
  await ir("tarjetas");
  await page.click('[data-msi="msi10"]');
  await page.waitForSelector(".capa--visible");
  const meses = await page.evaluate(() => document.querySelector('.capa input[name="meses"]:checked')?.value);
  await page.keyboard.press("Escape");
  await sinHojas();
  esperar(meses === "10", `aparece elegido ${meses}`);
});

await paso("Todos los movimientos: la respuesta lenta de un filtro viejo no reemplaza a la del nuevo", async () => {
  await crear([{ tipo: "ingreso", fecha: HOY, montoCentavos: 12300, cajaId: "hd-credit", cuentaId: "bbva-hd", categoriaId: "in-otros", nota: "Venta unica" }]);
  await ir("movimientos");
  await page.waitForSelector("[data-mov]");
  await page.evaluate(async () => {
    const { movimientosRepo } = await import("/js/data/movimientosRepo.js");
    const original = movimientosRepo.paginador;
    let n = 0;
    movimientosRepo.paginador = function (...a) {
      const p = original.apply(this, a);
      if (n++ === 0) { const pagina = p.pagina.bind(p); p.pagina = async (x) => { const r = await pagina(x); await new Promise((ok) => setTimeout(ok, 1200)); return r; }; }
      return p;
    };
    window.__restaurar = () => { movimientosRepo.paginador = original; };
  });
  await page.selectOption('.filtros select[name="tipo"]', "gasto");
  await page.selectOption('.filtros select[name="tipo"]', "ingreso");
  await page.waitForSelector('[data-mov]:has-text("Venta unica")');
  await page.waitForTimeout(1600);
  const filas = await page.locator("[data-mov]").allInnerTexts();
  await page.evaluate(() => window.__restaurar());
  esperar(filas.length === 1 && filas[0].includes("Venta unica"), `con filtro «Ingreso» muestra: ${filas.join(" | ").replace(/\n/g, " ")}`);
});

await paso("Todos los movimientos: «Reintentar» después de un error sí vuelve a cargar", async () => {
  await page.evaluate(async () => {
    const { movimientosRepo } = await import("/js/data/movimientosRepo.js");
    const original = movimientosRepo.paginador;
    movimientosRepo.paginador = function (...a) {
      movimientosRepo.paginador = original;
      const p = original.apply(this, a);
      const pagina = p.pagina.bind(p);
      p.pagina = () => { p.pagina = pagina; return Promise.reject(Object.assign(new Error("x"), { code: "unavailable" })); };
      return p;
    };
  });
  await page.selectOption('.filtros select[name="tipo"]', "gasto");
  await page.click('[data-lista] [data-accion="reintentar"]');
  await page.waitForSelector("[data-lista] [data-mov]", { timeout: 4000 });
});

await paso("un mes con más de 300 gastos se lee completo (Mi mes y Excel)", async () => {
  await crear(Array.from({ length: 160 }, (_, i) => gasto(`Lote A ${i}`, 100, { fecha: "2026-03-10" })));
  await crear(Array.from({ length: 160 }, (_, i) => gasto(`Lote B ${i}`, 100, { fecha: "2026-03-11" })));
  const n = await page.evaluate(async () => {
    const { movimientosRepo } = await import("/js/data/movimientosRepo.js");
    const { getState } = await import("/js/core/state.js");
    return (await movimientosRepo.delMes(getState().user.uid, "2026-03", "gasto")).length;
  });
  esperar(n === 320, `leyó ${n} de 320`);
});

await paso("Categorías: lo que estás escribiendo no se borra si llega un cambio", async () => {
  await ir("configuracion");
  await page.click('[data-accion="categorias"]');
  await page.waitForSelector(".capa--visible");
  await page.fill('.capa input[name="nombre"]', "Mascot");
  await page.evaluate(async () => { const { setState } = await import("/js/core/state.js"); setState({}); });
  const v = await page.inputValue('.capa input[name="nombre"]');
  await page.keyboard.press("Escape");
  await sinHojas();
  esperar(v === "Mascot", `quedó «${v}»`);
});

await paso("Escape en una confirmación cierra solo la confirmación, no el formulario de abajo", async () => {
  await ir("tarjetas");
  await page.click('[data-msi="msi10"]');
  await page.waitForSelector(".capa--visible");
  await page.evaluate(async () => { const { confirmar } = await import("/js/components/confirmation.js"); confirmar({ titulo: "¿Seguro?" }); });
  await page.waitForFunction(() => document.querySelectorAll(".capa--visible").length === 2);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  const n = await page.locator(".capa").count();
  if (n) await page.keyboard.press("Escape");
  await sinHojas();
  esperar(n === 1, `quedaron ${n} hojas`);
});

await paso("quitar el ☑ sin encontrar el pago no dice que quedó pendiente", async () => {
  const r = await page.evaluate(async () => {
    document.querySelectorAll(".toast").forEach((t) => t.remove());
    const { desmarcarPagado } = await import("/js/components/marcarPagado.js");
    const p = desmarcarPagado({ clase: "obligacion", nombre: "Fantasma", ref: { id: "no-existe" }, periodo: "2026-01-01" });
    document.querySelector(".confirmacion").requestSubmit();
    await p;
    return [...document.querySelectorAll(".toast")].map((t) => [t.className.includes("error"), t.textContent]);
  });
  esperar(r.length === 1 && r[0][0], JSON.stringify(r));
  await sinHojas();
});

await paso("quitar el único movimiento de la última página lleva a la página anterior (antes: lista vacía)", async () => {
  await page.evaluate(() => localStorage.removeItem("fr.pageSize"));
  await crear(Array.from({ length: 10 }, (_, i) => ({ tipo: "ingreso", fecha: HOY, montoCentavos: 100 + i, cajaId: "hd-credit", cuentaId: "bbva-hd", categoriaId: "in-otros", nota: `Extra ${i}` })));
  await ir("movimientos");
  await page.selectOption('.filtros select[name="tipo"]', "ingreso");
  await page.waitForSelector('[data-mov]:has-text("Extra 3")');
  await page.selectOption("select[data-tamano]", "10");
  await page.waitForFunction(() => document.querySelectorAll("[data-mov]").length === 10);
  await page.click('.paginacion__movil [data-pag="next"]');
  await page.waitForFunction(() => document.querySelectorAll("[data-mov]").length === 1);
  await page.evaluate(async () => {
    const { movimientosRepo } = await import("/js/data/movimientosRepo.js");
    const { getState } = await import("/js/core/state.js");
    const id = document.querySelector("[data-mov]").dataset.mov;
    const uid = getState().user.uid;
    const todos = []; await movimientosRepo.recorrerTodos(uid, (l) => todos.push(...l));
    movimientosRepo.anular(uid, todos.find((m) => m.id === id), "Prueba");
  });
  await page.waitForFunction(() => document.querySelectorAll("[data-mov]").length === 10);
});

await paso("gasto fijo nuevo el último día del mes por la noche: empieza este mes, no el siguiente", async () => {
  const desde = await page.evaluate(async () => {
    const Real = Date;
    const fijo = Real.UTC(2026, 10, 1, 2); // 31 de octubre, 8 p. m. en Torreón
    window.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(fijo); } static now() { return fijo; } };
    const { abrirObligacion } = await import("/js/modules/plan/formularios.js");
    const { getState } = await import("/js/core/state.js");
    abrirObligacion({ nombre: "Gimnasio", montoCentavos: 40000, categoriaId: "ga-servicios", cajaId: "hd-credit", cuentaId: "bbva-hd" });
    document.querySelector(".capa form").requestSubmit();
    window.Date = Real;
    await new Promise((ok) => setTimeout(ok, 500));
    return getState().obligaciones.find((o) => o.nombre === "Gimnasio")?.regla.desde;
  });
  await sinHojas();
  esperar(desde === "2026-10-01", `empieza el ${desde}`);
});

await paso("modo cuentas: desactivar una tarjeta también desactiva su caja (antes seguía saliendo para elegir)", async () => {
  await page.evaluate(async (credito) => {
    const { cuentasRepo, cajasRepo } = await import("/js/data/catalogosRepo.js");
    const { perfilRepo } = await import("/js/data/perfilRepo.js");
    const { getState } = await import("/js/core/state.js");
    const uid = getState().user.uid;
    cuentasRepo.guardar(uid, { id: "tdc2", nombre: "Tarjeta Dos", institucion: "Tarjeta Dos", tipo: "credito", credito, cajaPredeterminadaId: "tdc2", activa: true, orden: 10 });
    cajasRepo.guardar(uid, { id: "tdc2", nombre: "Tarjeta Dos", tipo: "operativa", disponibleParaGasto: true, cuentaPredeterminadaId: "tdc2", color: "#B42318", activa: true, orden: 20 });
    perfilRepo.guardarConfig(uid, { modo: "cuentas" });
  }, CREDITO);
  await ir("tarjetas");
  await page.click('[data-editar="tdc2"]');
  await page.waitForSelector(".capa--visible");
  await page.waitForTimeout(300);
  await page.click('.capa [data-accion="activar"]');
  await page.click('.capa--dialog button[type="submit"]');
  await sinHojas();
  const activa = await page.evaluate(async () => {
    const { getState } = await import("/js/core/state.js");
    const { perfilRepo } = await import("/js/data/perfilRepo.js");
    const r = getState().cajas.find((c) => c.id === "tdc2").activa;
    perfilRepo.guardarConfig(getState().user.uid, { modo: "cajas" });
    return r;
  });
  esperar(activa === false, `su caja quedó activa: ${activa}`);
});

await paso("teléfono: «Puedes gastar» y las cifras de deudas se leen completas (antes salían cortadas)", async () => {
  const cortadas = [];
  for (const tab of ["resumen", "deudas"]) {
    await ir(`plan?tab=${tab}`);
    await page.waitForSelector(tab === "resumen" ? ".tabla-plan" : ".kpi__valor");
    cortadas.push(...await page.evaluate(() => [...document.querySelectorAll(".kpi__valor, .card--lista:has(.tabla-plan)")]
      .filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.className + ": " + e.textContent.trim().slice(0, 30))));
  }
  esperar(!cortadas.length, cortadas.join(" | ").replace(/\s+/g, " "));
});

await paso("la app abierta de un día para otro se actualiza al volver (un gasto que venció ayer sale vencido)", async () => {
  await page.evaluate(async (fecha) => {
    const { obligacionesRepo } = await import("/js/data/planRepo.js");
    const { getState } = await import("/js/core/state.js");
    obligacionesRepo.guardar(getState().user.uid, { nombre: "Recibo de luz", montoCentavos: 12000, variable: false, categoriaId: "ga-servicios", cajaId: "hd-credit", cuentaId: "bbva-hd", activa: true,
      regla: { frecuencia: "personalizada", cadaNDias: 300, desde: fecha } });
  }, HOY);
  await ir("dashboard");
  await page.waitForSelector(".por-pagar:has-text('Recibo de luz')");
  esperar(/vence hoy/i.test(await page.locator(".por-pagar").innerText()), "antes del cambio de día debía decir que vence hoy");
  await page.evaluate(() => {
    const Real = Date; const salto = 24 * 3600_000;
    window.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(Real.now() + salto); } static now() { return Real.now() + salto; } };
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForFunction(() => !/vence hoy/i.test(document.querySelector(".por-pagar")?.innerText || ""), null, { timeout: 4000 });
});

await paso("Configuración: la versión que llega tarde no se pinta encima de otra pantalla", async () => {
  // Con el service worker lento, versionInstalada() responde cuando ya se cambió de pantalla.
  const texto = await page.evaluate(async () => {
    const { render } = await import("/js/modules/configuracion/index.js");
    const { getState } = await import("/js/core/state.js");
    const caja = document.createElement("div"); document.body.append(caja);
    const salir = render(caja, { user: getState().user, params: new URLSearchParams(), segmentos: [], navegar() {} });
    salir(); caja.textContent = "OTRA PANTALLA";
    await new Promise((ok) => setTimeout(ok, 2500));
    const r = caja.textContent; caja.remove(); return r;
  });
  esperar(texto === "OTRA PANTALLA", "Configuración se pintó encima");
});

await paso("Tarjetas: un cálculo aproximado (falló la lectura) no se queda guardado", async () => {
  const r = await page.evaluate(async () => {
    const { estadosTarjetas, olvidarEstados } = await import("/js/services/tarjetas.js");
    const { movimientosRepo } = await import("/js/data/movimientosRepo.js");
    const original = movimientosRepo.deCuentaDespuesDe;
    olvidarEstados();
    movimientosRepo.deCuentaDespuesDe = async () => { throw new Error("falla de prueba"); };
    const uno = await estadosTarjetas();
    movimientosRepo.deCuentaDespuesDe = original;
    const dos = await estadosTarjetas();
    return [uno.some((x) => x.aproximado), dos.some((x) => x.aproximado)];
  });
  esperar(r[0] === true && r[1] === false, `aproximado: ${r}`);
});

await paso("modo cuentas: eliminar una tarjeta sin movimientos elimina también su caja", async () => {
  await page.evaluate(async (credito) => {
    const { cuentasRepo, cajasRepo } = await import("/js/data/catalogosRepo.js");
    const { perfilRepo } = await import("/js/data/perfilRepo.js");
    const { getState } = await import("/js/core/state.js");
    const uid = getState().user.uid;
    cuentasRepo.guardar(uid, { id: "tdc3", nombre: "Tarjeta Tres", institucion: "Tarjeta Tres", tipo: "credito", credito, cajaPredeterminadaId: "tdc3", activa: true, orden: 11 });
    cajasRepo.guardar(uid, { id: "tdc3", nombre: "Tarjeta Tres", tipo: "operativa", disponibleParaGasto: true, cuentaPredeterminadaId: "tdc3", color: "#B42318", activa: true, orden: 21 });
    perfilRepo.guardarConfig(uid, { modo: "cuentas" });
  }, CREDITO);
  await ir("tarjetas");
  await page.click('[data-editar="tdc3"]');
  await page.waitForSelector(".capa--visible");
  await page.waitForTimeout(300);
  await page.click('.capa [data-accion="eliminar"]');
  await page.click('.capa--dialog button[type="submit"]');
  await sinHojas();
  const queda = await page.evaluate(async () => {
    const { getState } = await import("/js/core/state.js");
    const { perfilRepo } = await import("/js/data/perfilRepo.js");
    const s = getState();
    perfilRepo.guardarConfig(s.user.uid, { modo: "cajas" });
    return { cuenta: s.cuentas.some((c) => c.id === "tdc3"), caja: s.cajas.some((c) => c.id === "tdc3") };
  });
  esperar(!queda.cuenta && !queda.caja, JSON.stringify(queda));
});

await paso("restaurar: un registro dañado se omite y se cuenta, lo demás sí entra", async () => {
  const r = await page.evaluate(async () => {
    const { respaldoRepo } = await import("/js/data/respaldoRepo.js");
    const { planImportacion } = await import("/js/domain/respaldo.js");
    const { getState } = await import("/js/core/state.js");
    const uid = getState().user.uid;
    const caja = (id, extra = {}) => ({ id, nombre: id, tipo: "operativa", activa: true, orden: 90, ...extra });
    // "con/diagonal" no puede ser id en Firestore: falla al armar el lote, no al enviarlo.
    const plan = planImportacion({ data: { cajas: [caja("buena-1"), caja("con/diagonal"), caja("buena-2")] } }, await respaldoRepo.idsExistentes(uid));
    try {
      const x = await respaldoRepo.importar(uid, plan);
      return { ...x, cajas: getState().cajas.filter((c) => c.id.startsWith("buena-")).length };
    } catch (e) { return { error: e.message }; }
  });
  esperar(r.creados === 2 && r.omitidos === 1 && r.cajas === 2, JSON.stringify(r));
});

await paso("restaurar: si Firebase rechaza la configuración, se cuenta como omitida (antes se perdía en silencio)", async () => {
  const r = await page.evaluate(async () => {
    const { respaldoRepo } = await import("/js/data/respaldoRepo.js");
    const { planImportacion } = await import("/js/domain/respaldo.js");
    const { getState } = await import("/js/core/state.js");
    return respaldoRepo.importar(getState().user.uid, planImportacion({ data: {} }, {}), { config: { ["x".repeat(50)]: "y".repeat(1100000) } }).catch((e) => ({ error: e.message }));
  });
  esperar(r.omitidos === 1, JSON.stringify(r).slice(0, 200));
});

// ---------- v2.1.2: cada paso falla con el código de la v2.1.1 ----------
const enApp = (fn, arg) => page.evaluate(fn, arg);
const MES_PASADO = sumarDias(PRIMERO, -1).slice(0, 7);
const aguaFija = (extra = {}) => ({ id: "agua", nombre: "Agua", montoCentavos: 10000, variable: false, categoriaId: "ga-servicios", cajaId: "hd-credit", cuentaId: "bbva-hd", activa: true,
  regla: { frecuencia: "mensual", diaMes: 3, desde: `${MES_PASADO}-01` }, ...extra });
const guardarFijo = (o) => enApp(async (x) => {
  const { obligacionesRepo } = await import("/js/data/planRepo.js");
  const { getState } = await import("/js/core/state.js");
  obligacionesRepo.guardar(getState().user.uid, x);
}, o);
const renglonAgua = '#seccion-gastos li:has([data-abrir]:has-text("Agua"))';

await paso("subir el monto de un gasto fijo no deja «vencido» el mes pasado, que ya se pagó", async () => {
  await guardarFijo(aguaFija());
  await crear([gasto("Agua", 10000, { fecha: `${MES_PASADO}-03`, obligacionId: "agua", obligacionPeriodo: `${MES_PASADO}-03` }),
    gasto("Agua", 10000, { obligacionId: "agua", obligacionPeriodo: `${HOY.slice(0, 7)}-03` })]);
  await ir(`dashboard?mes=${MES_PASADO}`);
  await page.click(`${renglonAgua} [data-abrir]`);
  await page.waitForSelector(".capa--visible");
  await page.waitForTimeout(300);
  await page.fill('.capa input[name="monto"]', "120");
  await page.click('.capa button[type="submit"]');
  await sinHojas();
  await page.waitForTimeout(800); // si las reglas lo rechazaran, aquí ya se habría revertido
  const monto = await enApp(async () => (await import("/js/core/state.js")).getState().obligaciones.find((o) => o.id === "agua").montoCentavos);
  esperar(monto === 12000, `el cambio no se guardó: ${monto}`);
  const texto = await page.locator(renglonAgua).innerText();
  esperar(!/vencido|faltan/i.test(texto), texto.replace(/\s+/g, " "));
});

await paso("cambiar el día de un gasto fijo ya pagado: sigue ☑, y se puede desmarcar", async () => {
  await guardarFijo(aguaFija());
  await ir("dashboard");
  await page.waitForSelector(`${renglonAgua} [aria-checked="true"]`);
  await page.click(`${renglonAgua} [data-abrir]`);
  await page.waitForSelector(".capa--visible");
  await page.waitForTimeout(300);
  await page.fill('.capa input[name="dia"]', "9");
  await page.click('.capa button[type="submit"]');
  await sinHojas();
  await page.waitForFunction((s) => document.querySelector(`${s} .dia`)?.textContent.trim() === "9", '#seccion-gastos li:has([aria-label^="Agua"])');
  esperar(await page.locator(renglonAgua).count() === 1, `${await page.locator(renglonAgua).count()} renglones`);
  esperar(await page.locator(`${renglonAgua} [aria-checked="true"]`).count() === 1, "volvió a salir pendiente");
  await page.click(`${renglonAgua} [data-marcar]`);
  await page.click('.capa--dialog button[type="submit"]');
  await sinHojas();
  await page.waitForSelector(`${renglonAgua} [aria-checked="false"]`, { timeout: 4000 });
});

await paso("eliminar un gasto fijo que ya se pagó: el pago sigue en la lista de Mi mes (sigue sumando en el total)", async () => {
  await crear([gasto("Agua", 10000, { obligacionId: "agua", obligacionPeriodo: `${HOY.slice(0, 7)}-09` })]);
  await page.waitForSelector(`${renglonAgua} [aria-checked="true"]`);
  await enApp(async () => {
    const { obligacionesRepo } = await import("/js/data/planRepo.js");
    obligacionesRepo.eliminar((await import("/js/core/state.js")).getState().user.uid, "agua");
  });
  await page.waitForFunction(() => !document.querySelector('[data-marcar][aria-label^="Agua"]'));
  await page.waitForSelector(renglonAgua, { timeout: 4000 }).catch(() => { throw new Error("el pago desapareció de la lista"); });
  esperar(await page.locator(renglonAgua).count() === 1, "salió más de una vez");
});

await paso("corregir los días de una tarjeta mueve sus compras a meses", async () => {
  const nuevoDia = CREDITO.diaLimite === 11 ? 12 : 11;
  await ir("tarjetas");
  await page.click('[data-editar="tdc"]');
  await page.waitForSelector(".capa--visible");
  await page.waitForTimeout(300);
  await page.fill('.capa input[name="diaLimite"]', String(nuevoDia));
  await page.click('.capa button[type="submit"]');
  await page.waitForTimeout(500);
  if (await page.locator(".capa--dialog").count()) await page.click(".capa--dialog [data-cancelar]"); // «¿pasar todo a la caja?»
  await sinHojas();
  const d = await enApp(async () => (await import("/js/core/state.js")).getState().deudas.find((x) => x.id === "msi10").regla.diaMes);
  esperar(d === nuevoDia, `la mensualidad sigue venciendo el ${d}`);
});

await paso("Revisar mis datos → Reparar: no pierde lo que se registró mientras la hoja estaba abierta", async () => {
  await enApp(async (mes) => {
    // Un total desajustado, como lo deja una edición a la vez en dos teléfonos.
    const { db, docRef, writeBatch, increment } = await import("/js/data/firestore.js");
    const uid = (await import("/js/core/state.js")).getState().user.uid;
    const b = writeBatch(db);
    b.set(docRef(uid, "agregados", mes), { mes, porCaja: { "hd-credit": { ing: increment(777) } }, porCuenta: { "bbva-hd": { ing: increment(777) } } }, { merge: true });
    await b.commit();
    const { revisarDatos } = await import("/js/modules/configuracion/verificar.js");
    revisarDatos(uid);
  }, HOY.slice(0, 7));
  await page.waitForSelector("[data-reparar]");
  await crear([gasto("Registrado con la hoja abierta", 33300)]);
  await page.waitForTimeout(500);
  await page.click("[data-reparar]");
  await page.click('.capa--dialog button[type="submit"]');
  await page.waitForSelector(".toast:has-text('Saldos reparados')");
  await sinHojas();
  await page.waitForTimeout(500);
  const difs = await enApp(async () => {
    const { getState } = await import("/js/core/state.js");
    const { movimientosRepo } = await import("/js/data/movimientosRepo.js");
    const { agregadosDesdeMovimientos } = await import("/js/domain/movimientos.js");
    const { saldosPor } = await import("/js/domain/saldos.js");
    const movs = []; await movimientosRepo.recorrerTodos(getState().user.uid, (l) => movs.push(...l));
    return saldosPor(getState().agregadosCrudos, "porCuenta")["bbva-hd"] - saldosPor(agregadosDesdeMovimientos(movs), "porCuenta")["bbva-hd"];
  });
  esperar(difs === 0, `el banco quedó mal por ${difs / 100}`);
});

await paso("restaurar un respaldo de «solo cuentas» en una app con cajas no la deja a medias", async () => {
  const modo = await enApp(async () => {
    const { respaldoRepo } = await import("/js/data/respaldoRepo.js");
    const { planImportacion } = await import("/js/domain/respaldo.js");
    const { getState } = await import("/js/core/state.js");
    const { db, doc, writeBatch, deleteField } = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js").then(async (f) => ({ ...f, db: (await import("/js/firebase-config.js")).db }));
    const uid = getState().user.uid;
    const b = writeBatch(db); b.set(doc(db, "users", uid), { config: { modo: deleteField() } }, { merge: true }); await b.commit();
    await respaldoRepo.importar(uid, planImportacion({ data: {} }, {}), { config: { modo: "cuentas" } });
    await new Promise((ok) => setTimeout(ok, 500));
    return getState().perfil.config.modo || "cajas";
  });
  esperar(modo === "cajas", "cambió de modo sin convertir las cajas");
});

await paso("respaldo con el servidor caído: avisa, no entrega un archivo con lo que haya en la memoria del teléfono", async () => {
  await ctx.route(/:8080\//, (r) => r.abort());
  const r = await page.evaluate(async () => {
    const { respaldoRepo } = await import("/js/data/respaldoRepo.js");
    const { getState } = await import("/js/core/state.js");
    const { disableNetwork } = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js");
    const { db } = await import("/js/data/firestore.js");
    await disableNetwork(db); // navigator.onLine sigue en true (señal débil, servidor caído)
    return Promise.race([
      respaldoRepo.leerTodo(getState().user.uid).then((x) => `entregó ${x.movimientos.length} movimientos de la caché`, (e) => `error ${e.code}`),
      new Promise((ok) => setTimeout(() => ok("se quedó esperando"), 15000)),
    ]);
  });
  esperar(r === "error unavailable", r);
  const mensaje = await page.evaluate(async () => (await import("/js/core/errors.js")).mensajeDeLectura({ code: "unavailable" }));
  esperar(!/se guardarán/.test(mensaje), `habla de guardar cuando solo se leía: ${mensaje}`);
});

await browser.close();
console.log(`\n${ok} de ${ok + fallas.length} pasos correctos`);
process.exit(fallas.length ? 1 : 0);
