// ============================================================
// modules/configuracion/nuevoAnio.js
// Hoja «Empezar 2027 de cero» (v2.2.0): descarga un respaldo y deja
// de mostrar y sumar lo de años anteriores. No borra nada, así que
// se puede deshacer cuando quieras. Cálculos en domain/anio.js.
// ============================================================

import { html } from "../../core/dom.js";
import { formatMonto } from "../../core/money.js";
import { hoy } from "../../core/dates.js";
import { mensajeDeError, mensajeDeLectura } from "../../core/errors.js";
import { getState, catalogosListos, planListo } from "../../core/state.js";
import { estadoReinicio, nuevoAnio, pendientesDeCapturar } from "../../domain/anio.js";
import { guardarAnio } from "../../data/perfilRepo.js";
import { navegar } from "../../router.js";
import { abrirCapa } from "../../components/modal.js";
import { confirmar } from "../../components/confirmation.js";
import { toast, toastError } from "../../components/toast.js";
import { descargarRespaldo } from "./respaldo.js";

const onError = (err) => toastError(mensajeDeError(err, "No se pudo guardar el cambio de año. Todo sigue como estaba."));

export function abrirNuevoAnio() {
  const s = getState();
  const uid = s.user?.uid;
  if (!uid) return null;
  if (!catalogosListos() || !planListo()) { toastError("Tus datos aún se están cargando. Intenta en un momento."); return null; }
  const r = estadoReinicio({ agregados: s.agregados, perfil: s.perfil, hoy: hoy() });
  if (r.estado === "hecho") return hojaDeshacer(uid, r);
  if (r.estado === "esperar") return hojaEsperar(r);
  return hojaEmpezar(uid, s, r);
}

function hojaEsperar({ anio }) {
  return abrirCapa({
    titulo: `Empezar ${anio} de cero`,
    contenido: html`<div class="simplificar">
      <p>Este botón se activa el <strong>1 de enero de ${anio}</strong>. Todo lo que tienes registrado es de este año.</p>
      <p class="texto-sec">Ese día podrás empezar con la app limpia. Mientras tanto, conviene descargar un respaldo.</p>
      <button type="button" class="btn btn--secundario btn--bloque" data-accion="respaldo">Respaldo de mis datos</button>
    </div>`,
  });
}

function hojaEmpezar(uid, s, { anio, desde }) {
  const debes = pendientesDeCapturar({ ...s, hoy: hoy() });
  const TEXTO = `Descargar respaldo y empezar ${anio}`;
  const capa = abrirCapa({
    titulo: `Empezar ${anio} de cero`,
    contenido: html`<div class="simplificar">
      <p>La app deja de mostrar y de sumar todo lo anterior al <strong>1 de enero de ${anio}</strong>. No se borra: puedes volver a verlo cuando quieras.</p>
      <div class="card card--suave">
        <p class="campo__label">Se queda</p>
        <p class="texto-sec">Tus cuentas, tarjetas y categorías, y los movimientos que ya anotaste en ${anio}.</p>
        <p class="campo__label">Tendrás que escribir otra vez</p>
        <p class="texto-sec">Cuánto tienes en cada cuenta, cuánto debes en cada tarjeta, tus gastos e ingresos fijos, deudas, compras a meses, presupuestos y metas.</p>
      </div>
      ${debes.length ? html`<div class="card card--suave">
        <p class="campo__label">Lo que debes hoy: anótalo o toma captura</p>
        <ul class="sublista">${debes.map((x) => html`<li><span>${x.nombre}</span><span class="monto--negativo">${formatMonto(x.monto)}</span></li>`)}</ul>
        <p class="campo__ayuda">Estas deudas siguen existiendo aunque la app empiece de cero.</p>
      </div>` : ""}
      <p class="campo__ayuda">Si usas la app en otro teléfono, actualízala también ahí.</p>
      <p class="campo__error" data-estado role="alert"></p>
      <button type="button" class="btn btn--primario btn--bloque" data-empezar>${TEXTO}</button>
    </div>`,
  });
  const estado = capa.cuerpo.querySelector("[data-estado]");
  const boton = capa.cuerpo.querySelector("[data-empezar]");
  boton.addEventListener("click", async () => {
    if (!navigator.onLine) { estado.textContent = "Conéctate a internet: primero se descarga el respaldo."; return; }
    boton.disabled = true;
    estado.textContent = "";
    boton.textContent = "Descargando respaldo…";
    try {
      const { r } = await descargarRespaldo(uid);
      if (r === "cancelado") { estado.textContent = "Guarda el respaldo para continuar. No se cambió nada."; return; }
      const si = await confirmar({ titulo: `¿Empezar ${anio} de cero?`, botonConfirmar: `Empezar ${anio}`, peligro: true,
        mensaje: "Tus saldos quedarán en $0 y tus gastos fijos, deudas y metas dejarán de verse hasta que los escribas de nuevo." });
      if (!si) return;
      guardarAnio(uid, nuevoAnio(getState(), desde), { onError }); // con los datos de este momento
      capa.cerrar();
      irACuadrar();
      toast(`✓ ${anio} empieza de cero. Escribe cuánto tienes hoy en cada cuenta.`, {
        duracion: 10000, accion: { label: "Deshacer", onClick: () => deshacer(uid) },
      });
    } catch (err) {
      estado.textContent = `${mensajeDeLectura(err, "No se pudo descargar el respaldo.")} No se cambió nada.`;
    } finally {
      boton.disabled = false;
      boton.textContent = TEXTO;
    }
  });
  return capa;
}

/** Cada hoja que se cierra regresa el historial un instante después: se espera a que termine, o desharía el cambio de pantalla. */
function irACuadrar(intentos = 20) {
  if (history.state?.capa && intentos > 0) setTimeout(() => irACuadrar(intentos - 1), 50);
  else navegar("cuadrar");
}

const deshacer = (uid) => guardarAnio(uid, getState().perfil?.config?.anio?.previo || null, { onError });

function hojaDeshacer(uid, { anio }) {
  const s = getState();
  // Si después de empezar de cero simplificaste la app, lo anterior todavía está por cajas: mezclarlo daría saldos raros.
  const otroModo = (s.perfil.config.anio.modo || "") !== (s.perfil.config.modo || "");
  const capa = abrirCapa({
    titulo: `Empezaste ${anio} de cero`,
    contenido: html`<div class="simplificar">
      <p>La app cuenta desde el 1 de enero de ${anio}. Lo anterior está guardado.</p>
      ${otroModo ? html`<p class="aviso">Ya no se puede volver a mostrar aquí porque después simplificaste tu app. Lo tienes en el respaldo que descargaste.</p>` : html`
      <div class="card card--suave">
        <p class="campo__label">Si vuelves a ver lo anterior</p>
        <p class="texto-sec">Regresan tus movimientos, gastos fijos, deudas y metas de antes, junto con lo que hayas anotado en ${anio}. Los saldos se sumarán dos veces hasta que cuadres tus cuentas, y lo que hayas escrito de nuevo saldrá repetido.</p>
      </div>
      <button type="button" class="btn btn--secundario btn--bloque" data-volver>Volver a ver todo lo anterior</button>`}
    </div>`,
  });
  capa.cuerpo.querySelector("[data-volver]")?.addEventListener("click", async () => {
    const si = await confirmar({ titulo: "¿Volver a ver lo anterior?", botonConfirmar: "Volver",
      mensaje: "Después revisa tus saldos en Cuadrar con mis bancos y quita lo que salga repetido." });
    if (!si) return;
    deshacer(uid);
    capa.cerrar();
    irACuadrar();
    toast("✓ Lo anterior está de vuelta. Cuadra tus cuentas para corregir los saldos.", { duracion: 8000 });
  });
  return capa;
}
