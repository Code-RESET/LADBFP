# Finanzas Reset

Centro de control financiero personal y de negocios. PWA en HTML + CSS + JS puro (ES modules), sin build ni npm para correr, con Firebase Auth + Firestore. Basada en el boilerplate Code-Reset.

Desarrollado por: **Ing. Luis Ángel Díaz Bernal** · Compañía: **CODE-RESET**

- Arquitectura y decisiones: [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md)
- Publicar en Firebase + GitHub Pages: [`docs/PUBLICACION.md`](docs/PUBLICACION.md)

## Estado

| Fase | Contenido | Estado |
|---|---|---|
| 1 | Login, arquitectura modular, navegación, claro/oscuro/sistema, cajas, cuentas, movimientos, transferencias, saldos, Dashboard, paginación, PWA offline, reglas de seguridad | ✅ |
| 2 | Obligaciones, deudas, presupuesto, ingresos esperados y transferencias programadas, alertas, próximos pagos, flujo proyectado (7/30/90 días, 12 meses), disponible real | ✅ |
| 3 | **Hecho:** Excel del mes, Revisar mis datos, Metas de ahorro, Respaldo y restauración. **Falta:** reportes con filtros, CSV, PDF, escenarios | 🟡 En curso |
| Futura | **Hecho:** Tarjetas de crédito con meses sin intereses, aviso «Por pagar» y avisos en el calendario. **Falta:** compartir con otra persona | 🟡 En curso |

## Empezar el año de cero (v2.2)

En **Más → «Empezar 2027 de cero»**, desde el 1 de enero. La app deja de mostrar y de sumar lo de años anteriores; **no borra nada**.

- **Se queda:** cuentas, tarjetas, categorías y los movimientos que ya anotaste en el año nuevo.
- **Se escribe otra vez:** cuánto tienes en cada cuenta y debes en cada tarjeta (se abre Cuadrar), gastos e ingresos fijos, deudas, compras a meses, presupuestos y metas. La hoja lista lo que debes para que lo anotes antes.
- **Primero descarga un respaldo**; si lo cancelas, no cambia nada. Se deshace desde el aviso o después desde el mismo botón de Más.
- Los teléfonos con una versión anterior a la 2.2.0 siguen mostrando lo de antes hasta que se actualicen.

## Solo cuentas: «Simplificar mi app» (v2.0)

Para quien las cajas confunden: la app usa **solo cuentas**. Cada cuenta (banco, efectivo, monedero o inversión) dice lo mismo que tu banco y lo que debes se queda en cada tarjeta.

| Antes (cajas) | Ahora (solo cuentas) |
|---|---|
| Cada peso tenía caja **y** banco; una caja podía estar en varios bancos y quedar en negativo | Cada peso está en **una cuenta**, igual que en tu banco |
| Comprar con tarjeta restaba de la caja que la paga | Comprar con tarjeta **solo sube lo que debes** en esa tarjeta; ninguna cuenta baja hasta que la pagas |
| Anotar: qué, cuánto, caja y con qué pagaste | Anotar: **qué, cuánto y con qué pagaste** |
| Mi mes con pronóstico, consejo, tarjetas, cajas, gráfica y Excel | Mi mes con **4 cosas**: cómo vas, gastos, ingresos y **Mis cuentas** (para gastar · ahorro, inversión y negocio · tarjetas). Lo demás, plegado en «Más de este mes» |

- **Cómo se activa:** el aviso «Tu app puede ser más simple» en Mi mes, o Más → «Simplificar mi app». La hoja muestra cómo quedará cada cuenta; el botón **descarga primero un respaldo** y luego convierte todo de un toque (con «Deshacer»). Si cancelas el respaldo, no cambia nada.
- **Qué hace la conversión:** crea una caja por cuenta (mismo id y nombre), pasa lo de cada caja vieja a su cuenta con transferencias dentro del mismo banco (ningún banco ni tarjeta cambia, no es gasto ni ingreso), apunta gastos fijos, deudas, compras a meses, programados, metas y presupuestos a su cuenta y desactiva las cajas viejas (quedan en $0). Lo que ya no aplica (p. ej. un pase fijo entre cajas del mismo banco) se apaga y se avisa.
- **Mis cuentas** (Más): «+ Nueva cuenta» con «No es para gastar» (ahorro, inversión o negocio, p. ej. *Préstamos HD Crédit*) y «¿Cuánto tiene hoy?». Las que no son para gastar van aparte y no cuentan en lo que puedes gastar.
- Tarjetas, Cuadrar, Metas, gastos fijos, presupuesto, Revisar mis datos y los avisos hablan de cuentas; una tarjeta en negativo es lo que debes (no un error).

## Cómo se usa (v1.6 «Mi mes» estilo Clima)

Toda la app cabe en una pantalla, como la plantilla de Excel del usuario:

| Parte | Qué hace |
|---|---|
| **Por pagar** (aviso grande) | Hasta arriba de Mi mes, en rojo si algo **venció o vence hoy**, naranja si vence en 3 días o menos, amarillo para el resto de la semana: cada pago con su monto, cuándo vence y «Ya lo pagué» o «Pagar» (tarjetas). No se puede cerrar: se quita cuando pagas. En todas las pantallas, arriba, el globo «⚠ N por pagar». |
| **Avisos en el calendario** | «Que mi teléfono me avise» (en el aviso o en Más): un archivo para el calendario con cada gasto fijo, deuda y tarjeta, con alarmas un día antes y el mismo día a las 9 am. |
| **Te quedan** | Ingresos del mes − todos los gastos del mes (pagados y pendientes), en grande sobre un cielo que cambia de color según cómo vas (azul: bien · atardecer: justo · rojo: mes en rojo). Debajo: ↑ Entró / ↓ Gastos y cuánto falta por pagar. |
| **Próximos 7 días** | Como el pronóstico del clima: qué vence cada día y cómo queda tu dinero. Abajo, una tarjeta con el consejo más útil (vencidos, errores, si no alcanza, el pago grande que viene). |
| **Gastos** | Fijos (↻) y de una vez, ordenados por día y con su caja. Tocar ☐ = pagado (con «Deshacer»); tocar el renglón = editar. |
| **Ingresos** | Igual: ☐ = recibido. |
| **Ahorro** | Si tienes metas: las aportaciones del mes con ☐ (al marcarla, el dinero pasa a la caja de la meta). |
| **Tarjetas** | Si tienes tarjetas de crédito: cuánto pagar de cada una y antes de qué día, con botón **Pagar**. |
| **Mis cajas** | Cuánto tiene cada caja hoy; «Mover dinero» entre cajas. |
| **＋** | Registrar: ¿Qué es? + ¿Cuánto? (la caja ya viene elegida; opcional «Se repite cada mes el día __»). La categoría, la cuenta y la fecha se ponen solas. |
| **Más** | Cajas, todos los movimientos, **Descargar Excel**, **Revisar mis datos**, configuración y, como opcional: deudas, ¿cuánto puedo gastar?, presupuesto y bancos. |
| **Metas de ahorro** | Más → Metas: cuánto llevas, cuánto falta, cuándo terminas y si te alcanza. Aportar o sacar dinero. |
| **Respaldo** | Más → Respaldo de mis datos: descargar todo en un archivo o restaurarlo (solo agrega lo que falta). |
| **Cuadrar con mis bancos** | Más → Cuadrar: escribes lo que dice cada banco hoy (con apartados y cajitas) y el saldo de cada tarjeta; la app muestra la diferencia, a qué caja va, y la corrige con un toque (ajustes que no cuentan como ingreso ni gasto, con «Deshacer»). Arriba: lo que tienes, lo que debes y lo que te queda. |
| **Tarjetas de crédito** | Más → Tarjetas: lo que debes, disponible, **pago para no generar intereses** y fecha límite, compras a meses. Al registrar un gasto: «¿Con qué pagaste?» y «A meses sin intereses». |
| **Juntar con otra caja** | Si tienes dos cajas para lo mismo (p. ej. una vieja y otra nueva), Más → Cajas → la caja → «Juntar con otra caja»: todo su dinero, sus deudas de tarjeta y lo que la usa (gastos fijos, deudas, metas, tarjetas) pasa a la otra, que se sugiere sola por el nombre; antes ves cómo queda. No cambia el dinero de tus bancos. Con «Deshacer». Si desactivas una caja que no quedó en $0, la app te avisa en Cajas, Mis cajas y Revisar mis datos. |
| **La caja que paga la tarjeta** | Cada tarjeta dice con qué caja la pagas. Al elegir 💳 en un gasto, la caja cambia sola a esa (la compra no baja tu efectivo ni la caja que estabas usando). Si compras de antes quedaron en otra caja, Tarjetas lo avisa y «Pasar todo» las mueve de un toque (con «Deshacer»). En Mis cajas, cada caja dice cuánto debe de tarjetas. |
| **Excel** | Botón al final de Mi mes: balance del mes + dinero real (al empezar + entró − salió = al cerrar), gastos, ingresos, cajas, movimientos y 12 meses. |
| **Nueva caja** | Nombre + en qué banco está (o «＋ Otro» para crearlo) + cuánto tiene hoy. |

## Estructura

```
index.html            shell + login obligatorio
service-worker.js     precache de todo (incluido el SDK de Firebase) → abre sin conexión
firestore.rules       seguridad y validación en el servidor
firestore.indexes.json
css/                  themes (tokens claro/oscuro) · base · components · responsive
js/
  app.js              arranque
  firebase-config.js  ← pegar aquí la config del proyecto Firebase
  router.js           ← registro MODULES (rutas + menús)
  core/               dinero (centavos), fechas, DOM seguro, tema, estado, errores, paginación
  domain/             LÓGICA FINANCIERA PURA (sin Firebase ni DOM) — probada en tests/
  data/               ÚNICO acceso a Firestore (repositorios, paginador, siembra inicial)
  components/         hoja inferior, confirmación, toast, paginación, formulario de movimiento…
  modules/            una carpeta por pantalla: dashboard (Mi mes), movimientos, cajas, cuentas, tarjetas, metas, plan, mas, configuracion
tests/
  index.html          pruebas de lógica en el navegador (sin instalar nada)
  run.mjs             las mismas pruebas en Node + chequeo del service worker
  rules/              (dev) pruebas de firestore.rules con el emulador
  e2e/                (dev) prueba de punta a punta con Chromium + emuladores
```

## Cómo agregar un módulo

1. Crear `js/modules/<nombre>/index.js` con `export function render(container, ctx)` que devuelva una función de limpieza (cancelar listeners). Usar `js/modules/plan/index.js` como plantilla mínima.
2. Lógica financiera → `js/domain/` (funciones puras + prueba en `tests/`). Acceso a Firestore → un repositorio en `js/data/`.
3. Registrarlo en `MODULES` de `js/router.js` (`nav.movil: 'tab' | 'mas'`, `nav.desktop`).
4. Agregar sus archivos a `CORE_ASSETS` en `service-worker.js` y subir `CACHE_VERSION` (`node tests/run.mjs` avisa si falta alguno).
5. Si crea una colección nueva, agregar su `match` en `firestore.rules` (todo lo no declarado está cerrado) y su prueba en `tests/rules/`.

## Publicar una mejora

1. Hacer los cambios y subir `CACHE_VERSION` en `service-worker.js` (p. ej. `finanzas-reset-v1.0.3` → `v1.0.4`). **Sin este paso los teléfonos siguen usando la versión guardada.**
2. Fusionar a `main`: GitHub Pages publica en 1–2 minutos.
3. En el teléfono la versión nueva llega sola (aviso "Hay una versión nueva → Actualizar"), o al momento con **Configuración → Aplicación → Buscar actualizaciones**.
4. Si algo se ve raro: **Reinstalar archivos de la app** (borra solo la caché de archivos; los datos están en Firestore).

## Pruebas

| Qué | Cómo | Resultado actual |
|---|---|---|
| Lógica financiera, fechas, dinero, paginación, plan, balance del mes (plantilla), categoría automática, revisión de datos, Excel del mes, metas, respaldo, tarjetas, cuadre, calendario, juntar cajas, **convertir a solo cuentas** | Abrir `tests/index.html` con un servidor local, o `node tests/run.mjs` | 158/158 |
| Reglas de Firestore (incluye "otro usuario no ve nada", metas, tarjetas) | `cd tests/rules && npm install && npm test` (requiere Java) | 80/80 |
| Punta a punta (login, asistente, saldos, transferencias, anular, editar, paginación 10/25/50/100 con 320+ movimientos, offline, modo oscuro, desktop) | ver encabezado de `tests/e2e/e2e.mjs` | 34/34 |
| Punta a punta Fase 2 (presupuesto −$402, deuda 5 pagos, pagar, disponible real, cobertura, proyección) | `tests/e2e/plan.e2e.mjs` | 12/12 |
| Punta a punta Fase 3 (meta $450,000 a $30,000/mes, ¿te alcanza?, aportar con ☐, aportar/sacar, respaldo y restauración en cuenta vacía con los mismos saldos, sin duplicar) | `tests/e2e/fase3.e2e.mjs` | 11/11 |
| Punta a punta «Mi mes» (registro nombre + monto, casillas ☐/☑ con deshacer, editar, «ya no se repite», cambiar de mes, Más, revisar datos, nueva caja con banco, Excel con números verificados) | `tests/e2e/simple.e2e.mjs` (con `EXCELJS_FILE`) | 23/23 |
| Punta a punta **solo cuentas** (v2.0: aviso y hoja, respaldo antes de convertir, cada cuenta = su banco, Deshacer y volver a convertir, anotar con tarjeta, pagarla, mover dinero, «Préstamos HD Crédit» no es para gastar, metas con cuenta nueva, cuadrar sin cajas, editar un movimiento de antes) | `tests/e2e/cuentas.e2e.mjs` | 16/16 |
| Actualizar la app (service worker: versión nueva instalada sola → «Actualizar» recarga y usa los archivos nuevos; no borra cachés de otras apps; Excel sin conexión; abre con el servidor sin responder) | `tests/e2e/actualizar.e2e.mjs` (sin emuladores) | 6/6 |
| Punta a punta empezar el año de cero (respaldo, saldos, listas, plan, tarjeta, fechas anteriores, deshacer) | `tests/e2e/anio.e2e.mjs` | 10/10 |
| Punta a punta revisión v2.1.0 (avisos de error, doble toque, listas que se actualizan, filtros rápidos, mes con 320 gastos, respaldo con el servidor caído, cambio de día, restaurar con un registro dañado, eliminar tarjeta) y v2.1.2 (subir el monto o cambiar el día de un gasto pagado, eliminarlo, días de la tarjeta, reparar saldos) | `tests/e2e/revision.e2e.mjs` | 33/33 |
| Punta a punta tarjetas, cuadrar, avisos, caja que paga la tarjeta y juntar cajas | `tests/e2e/tarjetas`, `cuadre`, `avisos`, `cajaTarjeta`, `juntar` `.e2e.mjs` | 14/14 · 10/10 · 9/9 · 13/13 · 8/8 |

Pendiente de prueba manual en dispositivos reales: Safari iOS, Samsung Internet e instalación PWA en Android e iOS (checklist en `docs/PUBLICACION.md`).

## Desarrollo local

```bash
python3 -m http.server 5173        # desde la raíz
# http://localhost:5173/            → Firebase real (requiere config)
# http://localhost:5173/?emulador   → emuladores locales de Firebase
# agrega &nosw para desactivar el service worker mientras desarrollas
```
