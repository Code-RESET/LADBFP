// ============================================================
// data/planRepo.js
// Obligaciones, deudas, ingresos/transferencias programados,
// presupuestos y metas de ahorro. Colecciones pequeñas: se escuchan completas al
// iniciar sesión (como los catálogos).
// Se guardan con reemplazo completo (no merge) para que al
// cambiar la frecuencia no queden campos viejos en la regla.
// ============================================================

import {
  col, docRef, nuevoId, conMarcas, writeBatch, db, escucharColeccion, confirmarSinEsperar,
} from "./firestore.js";
import { enCuentas } from "../domain/movimientos.js";
import { conMontoAnterior } from "../domain/compromisos.js";
import { hoy } from "../core/dates.js";
import { modoCuentas } from "../core/state.js";

/** `campoMonto`: lo que se paga cada vez; si sube, los meses ya pagados con el monto de antes siguen pagados.
 * `cajaEsCuenta`: en modo cuentas (v2.0) su caja es su cuenta (gastos fijos, deudas e ingresos programados). */
function crearRepo(coleccion, campoOrden = "nombre", { cajaEsCuenta = false, campoMonto = null } = {}) {
  return {
    escuchar(uid, onDatos, onError) {
      return escucharColeccion(col(uid, coleccion), (items, meta) => {
        items.sort((a, b) => String(a[campoOrden] || "").localeCompare(String(b[campoOrden] || ""), "es"));
        onDatos(items, meta);
      }, onError);
    },

    /** Crea o reemplaza el documento completo. `anterior` conserva createdAt. */
    guardar(uid, datos, { anterior = null, onError } = {}) {
      const { id: idExistente, createdAt, updatedAt, schemaVersion, ...datosNuevos } = cajaEsCuenta && modoCuentas() ? enCuentas(datos) : datos;
      const resto = campoMonto ? conMontoAnterior(datosNuevos, anterior, campoMonto, hoy()) : datosNuevos;
      const id = idExistente || nuevoId(uid, coleccion);
      const batch = writeBatch(db);
      batch.set(docRef(uid, coleccion, id), {
        ...conMarcas(resto, { nuevo: !anterior }),
        ...(anterior?.createdAt ? { createdAt: anterior.createdAt } : {}),
      });
      confirmarSinEsperar(batch, onError);
      return id;
    },

    activar(uid, id, activa, { onError } = {}) {
      const batch = writeBatch(db);
      batch.set(docRef(uid, coleccion, id), conMarcas({ activa }), { merge: true });
      confirmarSinEsperar(batch, onError);
    },

    eliminar(uid, id, { onError } = {}) {
      const batch = writeBatch(db);
      batch.delete(docRef(uid, coleccion, id));
      confirmarSinEsperar(batch, onError);
    },
  };
}

export const obligacionesRepo = crearRepo("obligaciones", "nombre", { cajaEsCuenta: true, campoMonto: "montoCentavos" });
export const deudasRepo = crearRepo("deudas", "acreedor", { cajaEsCuenta: true, campoMonto: "pagoCentavos" });
export const recurrentesRepo = crearRepo("recurrentes", "nombre", { cajaEsCuenta: true, campoMonto: "montoCentavos" });
export const presupuestosRepo = crearRepo("presupuestos");
export const metasRepo = crearRepo("metas", "nombre", { campoMonto: "aportacionCentavos" }); // Fase 3: metas de ahorro
