// ============================================================
// core/fallos.js
// Red de seguridad contra errores silenciosos: cualquier error que
// nadie atrapó (window "error" y promesas sin catch) se avisa con
// un mensaje entendible. El detalle técnico queda en la consola.
// No se repite en bucle: el mismo aviso, máximo una vez por minuto;
// y no más de 3 avisos distintos por minuto.
// ============================================================

import { mensajeDeError } from "./errors.js";

const VENTANA_MS = 60_000;
const MAX_AVISOS = 3;

const DE_CARGA = /dynamically imported module|importing a module|module script|failed to fetch|load failed|networkerror/i;
// Ruido del navegador o de extensiones: no afecta a la app ni a tus datos.
const RUIDO = /^ResizeObserver loop|^Script error\.?$/i;

export function mensajeDeFallo(err) {
  if (DE_CARGA.test(String(err?.message || ""))) {
    console.error(err);
    return "No se pudo cargar una parte de la app. Revisa tu conexión e intenta de nuevo.";
  }
  return mensajeDeError(err, "Algo falló y quizá no se guardó lo último que hiciste. Revísalo; si se repite, cierra y vuelve a abrir la app.");
}

/** ¿Se avisa? Recuerda en `memoria` (Map clave → hora) lo avisado en el último minuto. */
export function debeAvisar(clave, ahora, memoria) {
  for (const [k, t] of memoria) if (ahora - t >= VENTANA_MS) memoria.delete(k);
  if (memoria.has(clave) || memoria.size >= MAX_AVISOS) return false;
  memoria.set(clave, ahora);
  return true;
}

/** Escucha los errores que nadie atrapó y los muestra con `avisar(mensaje)`. */
export function vigilarFallos(avisar) {
  const memoria = new Map();
  const reportar = (err) => {
    if (RUIDO.test(String(err?.message || ""))) return;
    const mensaje = mensajeDeFallo(err);
    if (!debeAvisar(mensaje, Date.now(), memoria)) return;
    try { avisar(mensaje); } catch (otro) { console.error(otro); } // avisar nunca debe provocar otro error
  };
  window.addEventListener("error", (e) => reportar(e.error || { message: e.message }));
  window.addEventListener("unhandledrejection", (e) => reportar(e.reason));
}
