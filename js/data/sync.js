// ============================================================
// data/sync.js
// Al iniciar sesión, escucha los catálogos pequeños y los deja
// en core/state. Al cerrar sesión, cancela todos los listeners.
// ============================================================

import { setState, marcarListo, resetState, getState } from "../core/state.js";
import { cajasRepo, cuentasRepo, categoriasRepo } from "./catalogosRepo.js";
import { perfilRepo, agregadosRepo } from "./perfilRepo.js";
import { agregadosEnCuentas } from "../domain/saldos.js";
import { asegurarCategorias } from "./seed.js";
import { obligacionesRepo, deudasRepo, recurrentesRepo, presupuestosRepo, metasRepo } from "./planRepo.js";
import { sincronizarDesdeNube } from "../core/theme.js";
import { mensajeDeError } from "../core/errors.js";

// Modo cuentas (v2.0.0): cada cuenta es su propia caja, así que los saldos por caja son los de cada cuenta.
const vistaAgregados = (crudos, perfil) => (perfil?.config?.modo === "cuentas" ? agregadosEnCuentas(crudos) : crudos);

let cancelaciones = [];
let asegurado = false;
const pendientes = {};

function marcarPendiente(clave, meta) {
  pendientes[clave] = !!meta?.hasPendingWrites;
  const hay = Object.values(pendientes).some(Boolean);
  if (hay !== getState().pendientesSync) setState({ pendientesSync: hay });
}

export function iniciarSync(user, { onError } = {}) {
  detenerSync();
  asegurado = false;
  setState({ user });
  const uid = user.uid;
  const error = (err) => onError?.(mensajeDeError(err, "No se pudieron cargar tus datos."));

  cancelaciones = [
    cajasRepo.escuchar(uid, (cajas, meta) => { setState({ cajas, cajasDesdeCache: meta.fromCache }); marcarListo("cajas"); marcarPendiente("cajas", meta); }, error),
    cuentasRepo.escuchar(uid, (cuentas, meta) => { setState({ cuentas }); marcarListo("cuentas"); marcarPendiente("cuentas", meta); }, error),
    categoriasRepo.escuchar(uid, (categorias, meta) => {
      setState({ categorias }); marcarListo("categorias"); marcarPendiente("categorias", meta);
      // Usuarios existentes: agregar categorías nuevas (solo si ya sembró y con datos del servidor).
      if (!meta.fromCache && categorias.length && !asegurado) { asegurado = true; asegurarCategorias(uid, categorias)?.catch((err) => console.warn("No se agregaron las categorías nuevas:", err)); }
    }, error),
    agregadosRepo.escuchar(uid, (agregados, meta) => {
      setState({ agregadosCrudos: agregados, agregados: vistaAgregados(agregados, getState().perfil) });
      marcarListo("agregados"); marcarPendiente("agregados", meta);
    }, error),
    obligacionesRepo.escuchar(uid, (obligaciones) => { setState({ obligaciones }); marcarListo("obligaciones"); }, error),
    deudasRepo.escuchar(uid, (deudas) => { setState({ deudas }); marcarListo("deudas"); }, error),
    recurrentesRepo.escuchar(uid, (recurrentes) => { setState({ recurrentes }); marcarListo("recurrentes"); }, error),
    presupuestosRepo.escuchar(uid, (presupuestos) => { setState({ presupuestos }); marcarListo("presupuestos"); }, error),
    // Metas (Fase 3): si falla (p. ej. reglas sin publicar), la app sigue funcionando sin ellas.
    metasRepo.escuchar(uid, (metas) => { setState({ metas, metasError: null }); marcarListo("metas"); },
      (err) => { setState({ metas: [], metasError: mensajeDeError(err) }); marcarListo("metas"); }),
    perfilRepo.escuchar(uid, (perfil) => {
      // Si cambió el modo (simplificar o deshacer), los saldos por caja se ven de otra forma.
      const cambioModo = (getState().perfil?.config?.modo || "") !== (perfil?.config?.modo || "");
      setState({ perfil, ...(cambioModo ? { agregados: vistaAgregados(getState().agregadosCrudos, perfil) } : {}) });
      marcarListo("perfil");
      sincronizarDesdeNube(perfil?.config?.tema);
    }, error),
  ];
}

export function detenerSync() {
  cancelaciones.forEach((fn) => fn());
  cancelaciones = [];
  Object.keys(pendientes).forEach((k) => delete pendientes[k]); // el siguiente usuario empieza sin «Sincronizando…»
  resetState();
}
