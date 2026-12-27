// ============================================================
// modules/plan/sugerencias.js
// Ejemplos comunes que abren el formulario PRELLENADO para que
// los completes con tus datos antes de guardar. Nada se crea solo.
// OJO: este archivo es público (GitHub Pages). Aquí no van montos
// reales ni nombres de personas o acreedores.
// ============================================================

import { hoy } from "../../core/dates.js";
import { nombreRepetido } from "../../core/validation.js";

const desde = () => hoy();
const mensual = (diaMes) => ({ frecuencia: "mensual", diaMes, desde: desde() });

export const SUGERENCIAS = {
  recurrente: [
    { etiqueta: "Ingresos del negocio (cada mes)", confirmar: "Escribe el monto y el día en que suele entrar.",
      datos: { tipo: "ingreso", nombre: "Ingresos del negocio", regla: mensual(30), cajaId: "reset-alarmas", cuentaId: "mercado-pago", categoriaId: "in-instalaciones" } },
    { etiqueta: "Cobranza (cada quincena)", confirmar: "Escribe cuánto entra cada quincena.",
      datos: { tipo: "ingreso", nombre: "Cobranza", regla: { frecuencia: "quincenal", desde: desde() }, cajaId: "hd-credit", cuentaId: "bbva-hd", categoriaId: "in-cobranza" } },
    { etiqueta: "Nómina", confirmar: "Escribe el monto y confirma si es mensual o quincenal.",
      datos: { tipo: "ingreso", nombre: "Nómina", regla: mensual(30), cajaId: "personal-imss", cuentaId: "hsbc", categoriaId: "in-sueldo" } },
    { etiqueta: "Pasar mi sueldo a mi cuenta personal (cada semana)", confirmar: "Escribe el monto y confirma el día y las cuentas.",
      datos: { tipo: "transferencia", nombre: "Sueldo personal", regla: { frecuencia: "semanal", diaSemana: 5, desde: desde() },
        cajaId: "hd-credit", cuentaId: "bbva-hd", cajaDestinoId: "sueldo-personal", cuentaDestinoId: "nu" } },
  ],
  obligacion: [
    { etiqueta: "Renta o hipoteca", confirmar: "Escribe el monto y el día.",
      datos: { nombre: "Renta o hipoteca", regla: mensual(1), cajaId: "personal-imss", cuentaId: "hsbc", categoriaId: "ga-vivienda" } },
    { etiqueta: "Celular", confirmar: "Escribe el monto y el día.",
      datos: { nombre: "Celular", regla: mensual(10), cajaId: "personal-imss", cuentaId: "hsbc", categoriaId: "ga-servicios" } },
    { etiqueta: "Internet", confirmar: "Escribe el monto y el día.",
      datos: { nombre: "Internet", regla: mensual(15), cajaId: "personal-imss", cuentaId: "hsbc", categoriaId: "ga-servicios" } },
    { etiqueta: "Luz (el monto cambia)", confirmar: "Escribe el máximo que sueles pagar y el día.",
      datos: { nombre: "Luz", variable: true, regla: mensual(20), cajaId: "personal-imss", cuentaId: "hsbc", categoriaId: "ga-servicios" } },
  ],
  deuda: [
    { etiqueta: "Préstamo", confirmar: "Escribe a quién le debes, cuánto falta, el pago y cada cuándo.",
      datos: { acreedor: "Préstamo", regla: mensual(15), cajaId: "reset-alarmas", cuentaId: "mercado-pago" } },
    { etiqueta: "Compra a plazos", confirmar: "Escribe cuánto falta, el pago y cada cuándo.",
      datos: { acreedor: "Compra a plazos", categoriaId: "ga-electrodomesticos", regla: mensual(15), cajaId: "reset-alarmas", cuentaId: "mercado-pago" } },
  ],
  presupuesto: [
    { etiqueta: "Ejemplo: presupuesto semanal de $3,000", confirmar: "Los montos son de ejemplo: cámbialos por los tuyos.",
      datos: { nombre: "Presupuesto semanal", periodo: "semanal", cajaId: "sueldo-personal", ingresoCentavos: 300000,
        lineas: [{ categoriaId: "ga-casa", montoCentavos: 200000 }, { categoriaId: "ga-entretenimiento", montoCentavos: 80500 }, { categoriaId: "ga-comida", montoCentavos: 59700 }],
        coberturas: [] } },
  ],
};

/** Sugerencias de un tipo que todavía no existen (por nombre / acreedor). */
export function sugerenciasPendientes(tipo, existentes) {
  const campo = tipo === "deuda" ? "acreedor" : "nombre";
  const lista = existentes.map((x) => ({ id: x.id, nombre: x[campo] }));
  return SUGERENCIAS[tipo]
    .map((s, i) => ({ ...s, i }))
    .filter((s) => !nombreRepetido(s.datos[campo], lista));
}
