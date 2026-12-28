# FINANZAS RESET — Arquitectura (v1.0, aprobada)

> Aprobada por Angel el 2026-10-01 con todas las propuestas por defecto del anexo
> (decisiones 1–6). **Fase 1 implementada** — ver estado y pruebas en el README.
> Pendiente: datos de la decisión 7 (montos de deudas y gastos fijos) para la Fase 2.

**Ajustes durante la implementación de la Fase 1** (no cambian la arquitectura):
- Paginación de movimientos con filtro por mes: se usa rango sobre `fecha` en vez del campo `mes`, así bastan 6 índices compuestos en lugar de 12.
- Agregados mensuales incluyen `porCajaCuenta` (desglose "BBVA como hub") y conteos `n`, que dan el total de la paginación sin consultar al servidor.
- `historial` de cada movimiento guarda solo los campos que cambiaron, con `ts` del cliente (funciona offline).
- "Verificar saldos" se adelantó a la Fase 1 (recalcula desde movimientos y repara).

Fecha: 2026-10-01 · Repo: `Code-RESET/LADBFP` (parte del boilerplate Code-Reset)

---

## Empezar el año de cero (v2.2.0)

`config.anio = { desde, ocultos, modo, previo }` en el perfil (lógica en `domain/anio.js`). Es un **corte de lectura**, no un borrado:

- `data/sync.js` quita de la vista los agregados anteriores a `desde` y los documentos del plan cuyo id está en `ocultos`; lo completo queda en `agregadosCrudos` y `planCrudo`.
- `data/movimientosRepo.js` filtra las listas por fecha. Respaldo y Revisar mis datos leen todo, sin corte.
- Se guardan ids y no la fecha de creación porque al restaurar un respaldo todos los documentos tendrían la misma.
- No cambió `firestore.rules`: los movimientos siguen sin poderse borrar y `config` ya estaba permitido.
- La deuda inicial de la tarjeta se guarda con fecha 1 de enero si su corte fue en diciembre; `conDeudaInicialEnSuCorte` la regresa a su corte al calcular qué toca pagar.
- `previo` guarda el corte anterior para poder deshacer también el segundo año.

## Tercera revisión (v2.1.2)

Cada error se reprodujo con una prueba que falla en la v2.1.1 (`tests/regresiones2.test.js` y los pasos nuevos de `tests/e2e/revision.e2e.mjs`). Sin cambios en `firestore.rules`.
- **Lo que suma se ve** (`domain/mes.js → sinRenglon`): Mi mes y el Excel escondían todo pago vinculado, suponiendo que tenía renglón fijo. Si el gasto se eliminó, se desactivó o tocaba en otro mes, el pago sumaba en el total y no salía en la lista. Pagar de más un recibo también cuadra: el renglón vale lo pagado.
- **Cambiar el día de algo ya pagado** (`periodos.js → claveOcurrencia`, `compromisos.js → pagosPorOcurrencia`): lo pagado se busca por periodo (mes, semana, quincena, año) y no por fecha exacta. Antes el mes volvía a salir pendiente y el gasto contaba dos veces. Los datos guardados no cambian. «Cada N días» sigue usando la fecha exacta.
- **Subir el monto** (`conMontoAnterior`, `montoDeOcurrencia`): los meses anteriores pagados completos con el monto de antes siguen pagados. El monto anterior se guarda en `regla.antes: [{ hasta, montoCentavos }]`, dentro de `regla` porque las reglas ya lo aceptan ahí. El mes en curso sí pide la diferencia. Las subidas hechas antes de esta versión no tienen ese dato.
- **Días de la tarjeta** (`tarjetas.js → reglaConNuevosDias`): al corregirlos, sus compras a meses se mueven (seguían venciendo el día viejo). Con mensualidades ya pagadas, cada una se queda en su mes y solo cambia el día.
- **Revisar mis datos**: compara también categorías, deudas, pagos vinculados y entradas/salidas (decía «cuadran» con una deuda mal). «Reparar» vuelve a leer los movimientos en ese momento: antes perdía lo registrado con la hoja abierta.
- **Restaurar** (`respaldo.js → configAlRestaurar`): un respaldo de «solo cuentas» ya no activa ese modo en una app con bancos sin convertir.
- **Límite conocido**: si dos teléfonos editan el mismo movimiento a la vez, los totales pueden desajustarse (sin conexión no hay transacciones). «Revisar mis datos» ahora lo detecta completo y lo repara.

## Segunda revisión (v2.1.1)

- **`js/arranque.js`**: solo un `<script>` que no baja cuenta como «no se pudo abrir la app». En la v2.1.0 también lo disparaba una imagen, y salía un aviso falso mientras la app abría.
- **`core/errors.js → mensajeDeLectura`**: sin servidor, Respaldo, Restaurar, Simplificar y Revisar mis datos dicen que no se pudo leer (decían «los cambios se guardarán al reconectar», pero no había nada que guardar).
- Pruebas nuevas en `tests/e2e/revision.e2e.mjs` para arreglos de la v2.1.0 que no la tenían: restaurar con un registro dañado, configuración rechazada al restaurar, Configuración pintándose tarde, cálculo aproximado de tarjetas y eliminar una tarjeta con su caja.

## Revisión completa (v2.1.0)

Cada error se reprodujo con una prueba que falla en la v2.0.2 (`tests/regresiones.test.js`, `tests/e2e/revision.e2e.mjs` y los pasos nuevos de `tests/e2e/actualizar.e2e.mjs`). Sin cambios en `firestore.rules` ni en el modelo de datos.
- **Dinero** (`domain/compromisos.js → cuotasDeuda`): un solo lugar reparte lo que se debe entre las cuotas, en orden de fecha. Antes un pago parcial se descontaba dos veces y Mi mes pedía cuotas de más al final de una deuda. `parseMonto` ya no lee «3500,50» como $350,050: la coma solo separa miles.
- **Doble toque**: una hoja cerrándose ya no responde (`components/modal.js`) y ☐ no paga dos veces (`components/marcarPagado.js`).
- **Errores silenciosos**: `core/fallos.js` avisa de todo error que nadie atrapó (máximo una vez por minuto el mismo). `js/arranque.js` (script normal, sin dependencias) muestra «Reintentar» si la app no logra abrir. `confirmarSinEsperar` sin `onError` deja pasar el error al aviso global.
- **Listas al día**: `state.revisionMovimientos` sube con cada movimiento guardado en este dispositivo; renombrar o cambiar de día no mueve ningún total y las pantallas no se enteraban. Al cambiar el día con la app abierta se vuelve a pintar.
- **Respaldo y Verificar saldos** leen siempre del servidor (`getDocsFromServer`): con señal débil podían usar una caché incompleta sin decirlo.
- **PWA**: `index.html` sale de la caché como los demás archivos (con señal débil la app se quedaba en blanco) y al activarse solo borra cachés `finanzas-reset-*`, porque en GitHub Pages todas las apps del mismo usuario comparten origen.
- **Teléfono**: en Plan, la columna «Puedes gastar» y las cifras de deudas y proyección se leen completas (salían cortadas).
- **Datos personales**: el repositorio es público. Sugerencias, pruebas y documentos usan montos y nombres ficticios.

## «Actualizar la app» que sí actualiza (v2.0.2)

En la computadora de Angel, Configuración decía «Versión instalada: v2.0.1» pero la pantalla seguía con los archivos de la v2.0.0: la versión nueva se había instalado sola (el service worker hace `skipWaiting` y toma el control) y la pantalla no se recargó; «Actualizar la app» no encontraba nada nuevo que instalar y decía «Ya tienes la versión más reciente».
- **`services/actualizacion.js`**: si una versión nueva ya tomó el control después de abrir la pantalla (`controllerchange`), `buscarActualizacion` recarga en lugar de decir «al día». Configuración lo indica («toca para empezar a usarla»).
- **`service-worker.js`**: el precache baja cada archivo con `cache: "reload"` (del servidor, no de la caché HTTP del navegador), para que la caché de una versión nunca guarde copias viejas. Es preventivo: la prueba no lo reprodujo.
- `tests/e2e/actualizar.e2e.mjs` (con su propio servidor; sin emuladores): instala la app, publica una «versión nueva», comprueba que su caché tenga el archivo nuevo y que «Actualizar» recargue. Con el código de la v2.0.1 falla con «al-dia».
- Para salir del paso en un equipo ya afectado: Configuración → «Reinstalar archivos de la app» (no toca los datos).

## Reglas sin publicar: decirlo claro (v2.0.1)

Angel no pudo simplificar: «No tienes permiso para esta operación o los datos no son válidos». En su Firebase seguían las reglas de antes de la v1.8 (sin `metas`): la app y las reglas se publican por separado. El respaldo (que «Simplificar» descarga primero) lee todo, metas incluidas, y Firebase lo rechazaba; no se cambiaba nada. Reproducido en el emulador con las reglas de `627ff83`.
- **`data/respaldoRepo.js`**: si Firebase rechaza una lectura, el error lleva `lectura` (qué colección se leía).
- **`core/errors.js → mensajeDeLectura`**: con `permission-denied` dice qué no se pudo leer y qué hacer (metas → publicar `firestore.rules`; lo demás → cerrar sesión y volver a entrar, o publicar las reglas). Lo usan Simplificar y Respaldo.
- **`domain/diagnostico.js`**: si el listener de metas falló (`metasError`), «Revisar mis datos» y el consejo de Mi mes dicen «Firebase tiene reglas de una versión anterior» con los pasos.
- `docs/PUBLICACION.md`: aviso de que las reglas se publican aparte, cada vez que cambian.

## Solo cuentas: «Simplificar mi app» (v2.0.0)

Angel: «la aplicación aún me confunde mucho». Lo que confundía eran las **dos dimensiones** (caja × banco): una caja podía tener dinero en varios bancos, los saldos por caja dentro de cada banco no se veían, la deuda de la tarjeta vivía dentro de una caja (cajas en negativo) y había cajas repetidas o desactivadas con dinero. v1.12 y v1.13 lo parcharon; v2.0 quita las cajas de la vista: **cada cuenta es su propia caja**.
- **Invariante del modo cuentas** (`users/{uid}.config.modo === "cuentas"`, que las reglas ya permitían: `config` es un mapa): cada cuenta (banco o tarjeta) tiene una caja con el **mismo id** y nombre; todo movimiento lleva `cajaId = cuentaId` (y en transferencias `cajaDestinoId = cuentaDestinoId`). Compra con tarjeta = gasto en (tarjeta, tarjeta); pago = transferencia (banco, banco) → (tarjeta, tarjeta). Sin cambios en reglas ni en el modelo de datos: si se regresa al modo cajas, todo sigue siendo válido.
- **Un solo lugar normaliza** (`domain/movimientos.js → enCuentas`): `movimientosRepo.crear / crearVarios / editar` (vía `preparar`) y `planRepo.guardar` de gastos fijos, deudas y programados (`cajaEsCuenta`). Así los formularios no necesitan saber de cajas.
- **Saldos por cuenta** (`domain/saldos.js → agregadosEnCuentas`): en modo cuentas, `state.agregados` es una vista donde `porCaja = porCuenta` (y `porCajaCuenta` = cada cuenta consigo misma); lo guardado queda en `state.agregadosCrudos` (lo usan «Verificar saldos» y la conversión). Si al editar o anular un movimiento de antes de simplificar queda un resto en una caja vieja, no descuadra nada: todo lo que se ve (Mi mes, disponible, metas, pronóstico, Excel, tarjetas) sale de cada cuenta, como en el banco.
- **Conversión** (`domain/convertir.js → planConversion`, pura y probada): una caja por cuenta (tipo ahorro/crecimiento si su dinero era de una caja «No es para gastar»; «Antes: …» con el nombre de la caja vieja), una transferencia **dentro de la misma cuenta** por cada saldo de caja vieja (las viejas quedan en $0 y ningún banco ni tarjeta cambia), gastos fijos, deudas, programados, metas, presupuestos (y coberturas) y la caja sugerida de cada cuenta apuntan a su cuenta; lo que ya no aplica (un pase fijo entre cajas del mismo banco, una meta cuyo dinero y ahorro quedarían en la misma cuenta) se apaga y se avisa. Si ya se convirtió, no hace nada; después de Deshacer, vuelve a activar las cajas de las cuentas.
- **`data/conversionRepo.js`**: todo en **un solo `writeBatch`** (también sin conexión) y Deshacer arma el batch contrario. **`modules/configuracion/simplificar.js`**: la hoja muestra cómo quedan las cuentas (para gastar · ahorro e inversión · tarjetas); el botón exige conexión, **descarga primero el respaldo** (`respaldo.js → descargarRespaldo`) y, si se cancela, no cambia nada.
- **Pantallas**: Mi mes (cómo vas, gastos, ingresos y Mis cuentas; pronóstico, consejo, gráfica y Excel plegados), registro rápido («¿Con qué pagaste?» con cuentas y 💳; con tarjeta «no baja ninguna de tus cuentas»), Mover dinero y editar (cuentas, no cajas), Mis cuentas (`modules/cuentas`: para gastar / ahorro, inversión y negocio; «No es para gastar» y «¿Cuánto tiene hoy?» al crear), Tarjetas (sin «La pagas con» ni «Pasar todo»; a meses: «¿De qué cuenta sale cada mes?»), gastos fijos, deudas, programados y presupuesto (campo «Cuenta»), Metas («¿De qué cuenta sale?», «＋ Cuenta nueva»), Cuadrar (la diferencia va en la misma cuenta), Todos los movimientos (sin filtro por caja), Más (Mis cuentas en lugar de Cajas y Bancos) y `#/cajas` (aviso que lleva a Mis cuentas).
- **Revisar mis datos y avisos** (`diagnostico.js`, `alertas.js`, `services/planCalculado.js`): sin hallazgos de cajas; una cuenta de débito en negativo es error (se arregla en Cuadrar); una tarjeta en negativo es lo que debes, no un «déficit» ni «quedará en negativo» (sí resta en lo que puedes gastar).
- Pruebas: `tests/convertir.test.js` (conversión, plan, idempotencia, Deshacer y volver a convertir, tarjeta en modo cuentas, vista por cuenta con restos, diagnóstico y avisos) y `tests/e2e/cuentas.e2e.mjs`.

## Juntar con otra caja (v1.13.0)

Angel: una caja mostraba dinero que no era suyo. Tenía dos cajas para lo mismo: «Alarmas RST» (la suya, ya desactivada) y «Alarmas REST» (la de la siembra). La deuda de la tarjeta estaba en la vieja, así que al pagar la tarjeta desde Mercado Pago el pago salió de la vieja (montos de ejemplo: −$8,000.30 en Mercado Pago) y «Alarmas REST» se quedó con sus $10,120.40: el banco sumaba bien ($2,120.10) pero cada caja no. Lo mismo, más chico, con «HD Crédit viejo» / «HD Crédit» en Banco Uno. Una caja desactivada que no quedó en $0 desaparece de las listas pero sigue contando.
- **`domain/juntar.js`**: `movimientosParaJuntar` crea una transferencia dentro de cada banco o tarjeta donde la caja vieja no está en $0 (de la vieja a la otra si tiene dinero; al revés si está en negativo o debe): la vieja queda en $0 y ningún banco ni tarjeta cambia (`efectoEnCuenta` = 0, no es pago). `cambiosParaJuntar` pasa a la otra caja lo que usa la vieja: gastos fijos, deudas y compras a meses, ingresos y transferencias programadas (su caja y, si pagaban desde un banco, el banco de la otra caja; con tarjeta se queda la tarjeta), metas, presupuestos (y sus coberturas) y la caja sugerida de bancos y tarjetas. Lo que quedaría de una caja a la misma no se cambia y se avisa. `cajaParecida` sugiere la caja de nombre parecido.
- **`modules/cajas/juntar.js`**: la hoja muestra lo que tiene la caja, lo que la usa y cómo quedará la otra (por banco y tarjeta, y el total) antes de juntar. Movimientos en un batch, cambios de plan, desactivar la vieja y Deshacer. Se abre desde el aviso rojo en Cajas o desde la hoja de la caja (encima de ella, que se cierra al juntar).
- **Avisos**: Cajas (aviso con botón por cada desactivada que no quedó en $0), Mis cajas («· desactivada»), Revisar mis datos (error con lo que tiene en cada banco) y el diálogo de Desactivar (advierte si tiene dinero y sugiere juntarla).
- Sin cambios en reglas (transferencias dentro de la misma cuenta ya se permitían).

## La caja que paga la tarjeta (v1.12.0)

Angel: «cuando compro algo con la tarjeta de crédito también se suma a efectivo». La compra con tarjeta se anotaba en la caja elegida en «Sale de» (la de siempre, p. ej. EFECTIVO), así que esa caja bajaba aunque el dinero de la cartera no se moviera, y al pagar la tarjeta desde el banco esa caja quedaba con saldo negativo en ese banco.
- **Cada tarjeta tiene su caja** (`cajaPredeterminadaId` de la cuenta, campo que las reglas ya permitían: sin cambios en reglas). Se pide al crear o editar la tarjeta («¿Con qué caja la pagas?»; la deuda inicial va ahí). `domain/tarjetas.js → cajaDeTarjeta`.
- **Registro rápido**: «¿Con qué pagaste?» va antes de la caja. Con 💳 la etiqueta cambia a «¿Con qué caja vas a pagar la tarjeta?», la caja se elige sola (y regresa la anterior con «Débito / efectivo», salvo que la hayas cambiado a mano). Si la tarjeta aún no tiene caja, no se elige ninguna: la que elijas se guarda en la tarjeta. Las compras con tarjeta ya no cambian la caja que se recuerda para el siguiente gasto.
- **Pasar todo** (`modules/tarjetas/cajaQuePaga.js`): `enOtrasCajas` junta lo de la tarjeta que quedó en otras cajas (saldo por caja en la tarjeta, compras a meses con saldo, gastos fijos cargados a la tarjeta) y `movimientosParaPasar` crea una **transferencia dentro de la misma tarjeta** por caja (de la que paga a la que debía; si tenía a favor, al revés). No mueve dinero de ningún banco, no cambia lo que debes y no cuenta como pago (`efectoEnCuenta` = 0). Las compras a meses y los gastos fijos cambian de caja (las mensualidades salen del banco de la nueva caja). Un batch + Deshacer. Se ofrece en Tarjetas (aviso con botón) y al cambiar la caja de una tarjeta (se pregunta encima de la hoja: abrir otra justo al cerrar una descuadra el historial de «atrás»).
- **Mis cajas**: cada caja muestra en otro renglón «💳 debes $X» (lo que debe de tarjetas), para que se entienda por qué tiene menos que su banco.
- **Pagar la tarjeta** sugiere el banco de la caja que la paga; liquidar una compra a meses, el de su caja. Alerta nueva «tarjeta sin la caja que la paga» (Tarjetas), separada de «cuenta sin caja» (Bancos).

## Aviso grande «Por pagar» y avisos en el calendario (v1.11.0)

Angel: se le pasó una fecha de pago de una tarjeta. Antes los pagos vencidos solo salían como consejo (que se podía cerrar) y las tarjetas no avisaban:
- **`domain/porPagar.js`**: junta lo vencido (hasta un mes atrás) y lo que vence en 7 días: gastos fijos, deudas, mensualidades a meses y **tarjetas** (pago para no generar intereses). Lo cargado a una tarjeta no se repite (va dentro del pago de la tarjeta). Urgencia: vencido · hoy · pronto (≤ 3 días) · semana.
- **Mi mes**: el aviso va **hasta arriba**, antes del cielo, en rojo/naranja/amarillo, con cada pago, su monto, «Se venció hace 2 días» / «Vence HOY» y un botón: «Ya lo pagué» (lo marca ☑, con Deshacer) o «Pagar» (abre el pago de la tarjeta). No se puede cerrar. El consejo ya no repite pagos (`consejo({ omitirPagos })`).
- **En todas las pantallas** (`services/avisos.js`): globo «⚠ N por pagar» en la barra de arriba (rojo con latido si algo venció o vence hoy; naranja si vence en 3 días) que lleva a Mi mes, y el número en el ícono de la app donde el sistema lo permite (Badging API).
- **Tarjetas vencidas de verdad** (`domain/tarjetas.js`): ahora se revisa también el estado de cuenta **anterior** (se leen los movimientos de los dos últimos cortes). Si no se pagó a tiempo, la tarjeta queda **vencida** aunque ya haya pasado el corte siguiente (antes mostraba la nueva fecha límite). Y en tarjetas cuya fecha límite cae el mismo día del corte siguiente (Tienda Sur: corte 3, paga el 3), ese día se pide el estado anterior («Vence HOY») y al día siguiente queda vencida. `vencidaDesde` dice desde cuándo.
- **Calendario** (`domain/calendario.js`, `services/recordatorios.js`): «Que mi teléfono me avise» descarga `Finanzas_Reset_pagos.ics` (RFC 5545): un evento de todo el día que se repite por cada gasto fijo (RRULE con día 31 = último día del mes, quincena 15 y último, semana, año, cada N días), deuda (COUNT = pagos que faltan) y tarjeta (su fecha límite cada mes), con **dos alarmas**: 9 am del día anterior y 9 am del mismo día. UID fijo por cosa (para que, si se vuelve a importar, el calendario pueda reconocerlo como el mismo evento; depende de cada app), texto escapado y renglones de máximo 75 bytes.
- Sin cambios en reglas ni en el modelo de datos.

## Cuadrar con mis bancos (v1.10.0)

Angel: «las cuentas no me cuadran nada en la app». La app solo sabe lo que se registra; la realidad trae dinero que nunca pasa por ella: apartados y cajitas, rendimientos de inversiones, descuentos automáticos de nómina a una caja de ahorro, bancos y tarjetas que no se habían capturado. En lugar de pedir que se registre todo eso a mano (`domain/cuadre.js`, `modules/cuadrar/`):
- **Más → Cuadrar con mis bancos**: una tarjeta por banco y por tarjeta con lo que dice la app. Escribes lo que dice tu banco hoy (sumando apartados y cajitas) o el saldo actual de la tarjeta, y la app muestra «Faltan / Sobran $X» o «Debes $X más / menos».
- La diferencia va a **la caja con más dinero en ese banco** (en una tarjeta, la que más debe ahí; si no hay, la caja sugerida del banco o la primera operativa); se puede cambiar, y avisa si esa caja quedaría en negativo.
- **Cuadrar** guarda todos los cambios en un solo batch con «Deshacer»: un **saldo inicial** (`apertura`) si el banco no tenía movimientos, o un **ajuste** de entrada/salida con nota «Cuadre con BBVA del 27 oct 2026». Los ajustes no cuentan como ingreso ni gasto (Mi mes no cambia), quedan en Todos los movimientos y se pueden anular. En tarjetas se compara con lo que debes incluyendo las compras a meses, y se ajusta solo la deuda normal.
- Arriba: **lo que tienes** (bancos), **lo que debes** (tarjetas + compras a meses + deudas) y **lo que te queda**.
- Se llega desde Más, desde Bancos («Cuadrar con mi banco») y desde Revisar mis datos. Desde ahí mismo se agregan el banco o la caja que falten.
- Sin cambios en reglas ni en el modelo de datos.

## Tarjetas de crédito y meses sin intereses (v1.9.0)

Lo que la sección "Fase futura" dejó diseñado, ahora implementado (`domain/tarjetas.js`, `services/tarjetas.js`, `modules/tarjetas/`):
- **La tarjeta es una cuenta tipo `credito`** con `credito: { limiteCentavos?, diaCorte, diaLimite }`. No aparece en Bancos (no guarda dinero): tiene su pantalla **Más → Tarjetas de crédito**. Al darla de alta se puede capturar lo que ya se debe: un **ajuste** de salida en (caja que la paga, tarjeta) con fecha del último corte.
- **Comprar con tarjeta = gasto con la cuenta de la tarjeta.** El registro rápido pregunta «¿Con qué pagaste?» (Débito / efectivo · 💳 cada tarjeta). La caja baja en ese momento (ese dinero ya está gastado) y la tarjeta queda en negativo (lo que debes); el banco no se mueve. Gastos fijos cargados a la tarjeta (Netflix) funcionan igual.
- **Pagar la tarjeta = transferencia (caja, banco) → (caja, tarjeta)** por cada caja que debe, proporcional a su deuda (al centavo, `repartirPago`). **No es gasto** (ya se contó al comprar). Todo el pago va en un solo `writeBatch` (`movimientosRepo.crearVarios`) y «Deshacer» lo anula completo (`anularVarios`).
- **Pago para no generar intereses** = lo que debías al último corte − lo que pagaste después + las mensualidades a meses que vencen hasta el próximo corte. El saldo total sale de los agregados; solo se leen los movimientos de la tarjeta **posteriores al corte** (consulta `cuentaIds` + `fecha >` con el índice que ya existía). Sin conexión, se pide todo lo que debes (pedir de más nunca genera intereses). Estados: *por pagar* (fecha límite), *vencida*, *al corriente*, *sin deuda*.
- **Compra a meses sin intereses = una deuda de la tarjeta** (`deudas` con `tarjetaId`, `meses` y `fechaCompra`): mensualidad = total ÷ meses redondeada hacia arriba (la última ajusta los centavos); la primera vence en la fecha límite del primer corte en o después de la compra. Así reutiliza todo lo de deudas: cada mensualidad aparece en **Mi mes** con ☐ ("Pantalla 1 de 12 · 💳 Tienda Norte"), entra al pronóstico, a lo comprometido y al Excel. La caja baja mes a mes, no todo el día de la compra. La mensualidad se paga desde el banco donde la caja tiene su dinero (o con «Pagar tarjeta», que la incluye primero). Se pueden registrar compras que ya traías (mensualidades ya pagadas) y **liquidar** lo que falta.
- **Deuda total** = deuda normal + lo que falta de compras a meses; **disponible** = límite − deuda total.
- Mi mes muestra la sección **Tarjetas** (qué pagar y antes de qué día, botón Pagar) y la tarjeta de consejo avisa si una tarjeta venció o vence en 3 días o menos. «Revisar mis datos» avisa de tarjetas sin día de corte y compras a meses de tarjetas desactivadas, y explica cuando una caja gastó con tarjeta más de lo que tiene.

**Reglas:** `credito` validado (días 1–31, límite opcional, sin campos extra) y deudas con `tarjetaId`, `meses` (2–48) y `fechaCompra`. **Hay que publicar `firestore.rules`** en la consola de Firebase.

## Fase 3 · entrega 1: Metas de ahorro y Respaldo (v1.8.0)

**Metas** (`domain/metas.js`, `modules/metas/`, colección `metas`):
- Una meta = para qué, cuánto necesitas, cuánto apartas y cada cuándo (mes / quincena / semana), de qué caja sale y **en qué caja se guarda** (se puede crear la caja ahí mismo, tipo *ahorro*, con su banco).
- **Cambio respecto a E8:** el acumulado es el **saldo de la caja de ahorro** (no la suma de transferencias con `metaId`). Es más simple de entender ("lo que hay en esa caja es lo que llevas"), cuenta lo que ya tenías ahorrado y nunca se descuadra con Mis cajas. Por eso una caja guarda **una sola meta activa** (se valida).
- Aportar = transferencia origen → caja de ahorro con `metaId` + `metaPeriodo`; los agregados la suman en `porVinculo["m:<id>__<periodo>"]`, así **Mi mes** muestra la sección **Ahorro** con ☐/☑ como los pagos fijos (no cuenta como gasto). Sacar dinero = transferencia de vuelta con `metaId` sin periodo.
- Fecha estimada = última de las aportaciones que faltan (se saltan las ya hechas). *Prueba E8: $450,000 a $30,000/mes desde nov-2026 → 15 aportaciones → enero 2028.*
- **¿Te alcanza?** La aportación mensual se compara con lo que en promedio le sobra a la caja de origen en los últimos 3 meses completos (ingresos − gastos ± transferencias, sumando de vuelta lo ya aportado a metas y restando lo que piden otras metas de esa caja). Si no alcanza, dice en qué mes terminarías con lo que sí sobra.
- Las aportaciones pendientes entran a lo comprometido y a la proyección por caja ("¿Cuánto puedo gastar?"), al Excel (hoja Metas) y a "Revisar mis datos" (meta con caja desactivada).

**Respaldo** (`domain/respaldo.js`, `data/respaldoRepo.js`, `modules/configuracion/respaldo.js`):
- Más → Respaldo de mis datos → **Descargar**: `Finanzas_Reset_respaldo_AAAA-MM-DD.json` con todas las colecciones, todos los movimientos (con su historial y los anulados) y la configuración. Timestamps como milisegundos.
- **Restaurar**: valida el archivo (app, versión, movimientos dañados), muestra qué se va a agregar, y solo **agrega lo que falta** (mismo id = ya existe → no se toca). Los movimientos se crean activos y los que eran anulados se anulan después con su motivo (así lo exigen las reglas). Al final los saldos se recalculan desde todos los movimientos. Restaurar dos veces no duplica. Si un lote no pasa las reglas, se reintenta documento por documento. *Prueba: restaurar en una cuenta vacía da exactamente los mismos saldos.*
- "Revisar mis datos" recuerda descargar un respaldo si nunca se ha hecho o pasó más de un mes. El asistente de primera vez ofrece "¿Tienes un respaldo? Restáuralo".
- `services/descarga.js` entrega cualquier archivo (Excel y respaldo): hoja de compartir en la app instalada, descarga normal en el navegador.

**Reglas:** nueva colección `metas` (sin caja de origen o de ahorro ✗, misma caja ✗, aportación > meta ✗) y movimientos con `metaId` solo como transferencia (`metaPeriodo` opcional, fecha válida). **Hay que publicar `firestore.rules`** en la consola de Firebase; mientras no se publiquen, la app sigue funcionando y Metas avisa del paso que falta.

## Bancos claros y "cada semana" (v1.7.0)

- **El gasto sale del banco donde la caja tiene su dinero** (`domain/saldos.js → cuentaParaCaja`): el banco con más dinero de esa caja; si no tiene, su predeterminado. Antes se usaba siempre el predeterminado, y si el saldo inicial estaba en otro banco (p. ej. BBVA) los gastos bajaban otro banco (Mercado Pago). Al editar desde Mi mes se vuelve a calcular, así se corrigen gastos viejos con solo tocarlos y guardar.
- El banco se ve junto a cada caja al registrar ("Alarmas RST · BBVA") y debajo de cada caja en Mis cajas.
- **Se repite cada semana**: el registro rápido ofrece "Cada mes (día)" o "Cada semana (lunes…domingo)"; un gasto semanal aparece una vez por semana en la lista del mes, cada uno con su casilla.
- Al anotar un gasto fijo nuevo, el aviso recuerda marcarlo ☑ cuando se pague (antes de eso no mueve dinero).

## Mi mes estilo Clima de Samsung (v1.6.0)

La propuesta completa sobre el fondo de cielo de v1.5.0:
- **El cielo cambia según cómo vas** (`domain/pronostico.js → estadoDelMes`): *bien* (te queda dinero), *justo* (te queda menos del 10 % de lo que entró) o *mal* (gastos > ingresos). Mi mes pone `data-estado` en `<html>` y `themes.css` cambia el degradado: azul, atardecer o rojo; de día o de noche (con estrellas). Al salir de Mi mes vuelve el cielo normal. La barra de estado del teléfono toma el color de arriba del cielo (`core/theme.js → sincronizarBarraEstado`).
- **Encabezado** (`modules/dashboard/cielo.js`): mes, "Te quedan" en número gigante, el "clima" ("Vas bien", "Vas justo", "Mes en rojo"), ↑ Entró / ↓ Gastos y lo que falta por pagar sobre un **paisaje** vectorial (`components/paisaje.js`): montañas, lago y una alcancía con su moneda. Las siluetas son sombras del color del cielo, así combinan con cualquier estado.
- **Próximos 7 días** (como el pronóstico por hora): qué vence cada día, cuánto entra y una línea de cómo queda el dinero de todas tus cajas (`pronosticoDias`, reutiliza `eventos` y `proyectar` de la Fase 2, sin presupuestos; lo vencido de este mes se cuenta hoy). Tocar un día lo explica.
- **Tarjeta de consejo** (como "¿Desea añadir el widget?"): vencidos → un error de "Revisar mis datos" → el dinero no alcanza esta semana → el pago grande que se viene. «No, gracias» lo oculta ese día (solo en ese dispositivo).
- En Mi mes todo lo que va sobre el cielo es claro sobre oscuro, también de día (tokens solo dentro de `#app-content`, barras y menú lateral); las hojas y avisos no cambian. Todos los cielos dejan el texto blanco con contraste ≥ 4.5:1.

## Fondo de cielo y tarjetas de vidrio (v1.5.0)

Inspirado en el Clima de Samsung: detrás de toda la app hay un cielo degradado fijo (`--fondo-app` en `themes.css`, pintado en `body::before` porque iOS no soporta `background-attachment: fixed`). De día es azul claro; de noche, azul profundo con estrellas. Las tarjetas son de "vidrio" (`--vidrio`, borde claro y `backdrop-filter: blur`), igual que la barra superior, la inferior y la lateral. Las hojas que se abren desde abajo siguen sólidas para leerse bien. El login conserva su fondo de marca. Respeta claro / oscuro / sistema.

## Excel, revisar datos y cajas simples (v1.4.0)

- **Descargar Excel** (Mi mes → botón al final, o Más): `Finanzas_Reset_AAAA-MM.xlsx` con hojas Balance · Gastos · Ingresos · Cajas · Movimientos · 12 meses. La hoja Balance trae el balance como la plantilla (Ingresos − Gastos pagados y pendientes = Te quedan) y el **dinero real**: al empezar + entró − salió ± saldos iniciales/ajustes = al cerrar (cuadra con Mis cajas). Datos: `domain/reporte.js` (puro, probado); archivo: `services/exportExcel.js` con ExcelJS 4.4.0 de jsDelivr, cargado solo al exportar y guardado por el service worker. Montos numéricos con formato de moneda, fechas reales, filtros, encabezado fijo, totales `SUBTOTAL` con su resultado. En la app instalada se usa la hoja de compartir del teléfono (iOS no descarga con `<a download>`).
- **Revisar mis datos** (Más o Configuración): `domain/diagnostico.js` busca saldos negativos (caja y banco), gastos/ingresos fijos con caja, banco o categoría desactivada, cajas sin banco, falta de saldos iniciales, vencidos sin marcar y cajas sin usar; cada hallazgo dice cómo arreglarlo. Después recalcula los saldos con todos los movimientos (lo que antes era "Verificar saldos").
- **Crear caja** = nombre + «¿En qué banco está?» (chips; «＋ Otro» crea el banco ahí mismo) + «¿Cuánto tiene hoy?» (saldo inicial) + casilla «no es para gastar». Color automático; color y descripción en «Más opciones». En una caja existente: «＋ Agregar dinero que ya tenía». Las cuentas se llaman **Bancos** en la interfaz y solo piden el nombre.
- Colores: acento **verde esmeralda** (#047857 claro / #34D399 oscuro).
- **Actualizar la app**: el service worker se revisa solo cada 30 min y al volver a la app; si hay versión nueva aparece arriba el botón **⟳ Actualizar app** (se queda hasta tocarlo). También en Más → Ajustes → Actualizar la app.

## Mi mes (v1.3.0)

Angel: «la app aún es muy complicada». Eligió «igual a mi Excel + mis cajas» y registrar solo «nombre + monto»:
- **Una sola pantalla, "Mi mes"** (`modules/dashboard`): Te quedan (Ingresos − Gastos del mes) · lista de **Gastos** · lista de **Ingresos** · **Mis cajas**. Selector de mes arriba. Barra inferior: Mi mes · ＋ · Más.
- Cada gasto/ingreso fijo tiene una **casilla ☐/☑** (`components/marcarPagado.js`): marcarla crea el movimiento vinculado (obligación/deuda/ingreso programado + periodo) con su caja y cuenta; trae «Deshacer». Desmarcarla anula ese pago (queda en el historial). Los registros de una vez aparecen en la misma lista, por día, ya con ✓.
- **Registro rápido** (`components/registroSimple.js`): ¿Qué es? · ¿Cuánto? · caja (chips, ya elegida) · ☐ «Se repite cada mes el día __». La categoría se elige sola por el nombre (`categoriaSugerida` en `domain/mes.js`, probada), la cuenta es la predeterminada de la caja y la fecha es hoy (o el día 1 si se ve otro mes). Si se repite, se guarda como obligación (gasto) o ingreso programado mensual.
- Tocar un renglón lo edita con el mismo formulario; «Ya no se repite» pone `regla.hasta` (lo pagado se conserva) o lo elimina si nunca llegó a aparecer. Deudas, quincenales y montos variables abren su formulario completo.
- Las pantallas Gastos e Ingresos de v1.2 se quitaron (sus rutas viejas llevan a Mi mes). Deudas, proyección, presupuesto y cuentas siguen en **Más → Avanzado (opcional)**; «Mover dinero» está en Mis cajas. No cambia el modelo de datos ni las reglas de Firestore.

## Modo simple (v1.2.0)

A pedido de Angel («la app es muy complicada»; lo que más confundía eran los números del Inicio) y tomando como base su plantilla de Excel:
- **Inicio = Balance del mes** (hoja "Balance"): Ingresos − todos los gastos del mes (pagados + pendientes). Un solo número grande, tres cifras y «¿Cómo se calcula?».
- **Gastos** (hoja "Gastos del Mes") e **Ingresos** (hoja "Ingresos") por mes, con selector de mes. Los gastos fijos son las obligaciones/deudas de la Fase 2 vistas mes por mes (`domain/mes.js`).
- Campo **forma de pago** (Efectivo, Transferencia, Tarjeta, Domiciliado, Depósito) en movimientos y gastos fijos; categorías Vivienda y Honorarios (se agregan solas a usuarios existentes).
- La cuenta se elige sola según la caja; cuenta, fecha, nota, saldo inicial y ajuste quedan en «Más detalles».
- «Puedes gastar» (disponible real), deudas y presupuesto siguen existiendo en Más → Planeación. No se perdió ninguna función ni dato.

## Fase 2 — implementada (v1.1.0)

- **Datos:** colecciones `obligaciones`, `deudas`, `recurrentes` (ingresos esperados y transferencias programadas) y `presupuestos`, con reglas de validación en servidor (sin caja → rechazado).
- **Pagos vinculados:** "Pagar" abre el formulario prellenado y guarda en el movimiento `obligacionId + obligacionPeriodo`, `deudaId + deudaPeriodo` o `recurrenteId + recurrentePeriodo`. Los agregados mensuales suman lo pagado en `porVinculo` y `porDeuda`: el estado de cada ocurrencia, el saldo de cada deuda y el comprometido se calculan **sin leer movimientos**, también sin conexión.
- **Dominio puro:** `periodos.js` (frecuencias/calendario), `compromisos.js` (estados, deudas, eventos), `presupuesto.js` (déficit y sostenibilidad, decisión A4), `proyeccion.js` (comprometido, disponible real, simulación diaria), `alertas.js`. Reunidos en `services/planCalculado.js` para que Inicio y Plan muestren los mismos números.
- **Datos pendientes (sección 42):** no se asumen. Los datos conocidos se ofrecen como *sugerencias* que abren el formulario prellenado para confirmar día, frecuencia y montos.
- **Presupuesto en la proyección:** cuenta el gasto (prorrateado por día) solo si es sostenible; el campo "ingreso" sirve para evaluar el déficit y el dinero que entra viene de los ingresos/transferencias programados (evita doble conteo).

## Índice

- [A. Problemas detectados](#a-problemas-detectados)
- [B. Arquitectura propuesta](#b-arquitectura-propuesta)
- [C. Estructura de carpetas y módulos](#c-estructura-de-carpetas-y-módulos)
- [D. Modelo Firestore](#d-modelo-firestore)
- [E. Reglas financieras](#e-reglas-financieras)
- [F. Navegación](#f-sistema-de-navegación)
- [G. Paginación](#g-sistema-de-paginación)
- [H. Temas claro / oscuro / sistema](#h-sistema-de-temas)
- [I. Exportación Excel (y CSV / PDF)](#i-sistema-de-exportación)
- [J. Plan de implementación](#j-plan-de-implementación)
- [Anexo: decisiones pendientes](#anexo-decisiones-pendientes)

---

## A. Problemas detectados

Formato: **problema → impacto → solución propuesta**. Ordenados por la prioridad de la sección 45 (precisión financiera primero).

### A1. "No almacenar saldos" vs. "no cargar todos los movimientos" (contradicción)
- **Problema:** la sección 17 pide calcular saldos a partir de movimientos; las secciones 5 y 7 prohíben leer todos los movimientos. Con miles de movimientos, calcular el saldo leyendo todo es lento, caro (lecturas Firestore) e imposible offline.
- **Impacto:** o el Dashboard tarda y consume miles de lecturas, o los saldos se vuelven un número tecleado a mano (lo que la regla quiere evitar).
- **Solución:** la **fuente de verdad son los movimientos**. Además se mantiene un **agregado mensual derivado** (`agregados/{YYYY-MM}`) con totales en centavos por caja, cuenta y categoría. Se actualiza **en el mismo `writeBatch`** que crea/edita/anula el movimiento (con `increment()`), así que nunca queda desincronizado ni se edita a mano. El saldo de una caja = suma de sus agregados (≈12 documentos por año). Se incluye una herramienta **"Verificar saldos"** que recalcula desde los movimientos (paginando) y compara. Interpretación: lo que se prohíbe es el saldo *manual*, no un caché derivado y verificable.

### A2. Saldos iniciales: la app arranca con dinero que ya existe
- **Problema:** si no hay saldos manuales, ¿cómo se registra que hoy Mercado Pago ya tiene $X? Registrarlo como "ingreso" inflaría los reportes de ingresos del mes.
- **Impacto:** reportes falsos o imposibilidad de empezar.
- **Solución:** dos tipos de movimiento adicionales, excluidos de reportes de ingreso/gasto:
  - `apertura` — saldo inicial de una caja+cuenta (uno por par, al configurar).
  - `ajuste` — conciliación contra el banco (entrada o salida), siempre con nota obligatoria y visible en auditoría.

### A3. Caja ≠ cuenta, y "transferencia a la misma caja" (contradicción)
- **Problema:** la sección 37 prohíbe transferir a la misma caja, pero hay movimientos legítimos dentro de una caja: mover dinero de Reset Alarmas de Mercado Pago a BBVA, o pagar una tarjeta de crédito desde débito (sección 35). Además la sección 15 dice que BBVA es un *hub* con dinero de varias cajas, pero la 36 habla de "cuentas sin caja", como si cada cuenta perteneciera a una caja.
- **Impacto:** si se aplica la regla literal, no se puede reflejar el dinero real por cuenta ni pagar tarjetas sin registrar un gasto doble.
- **Solución:** el modelo es de **dos dimensiones**: cada peso está en una *caja* (para qué es) **y** en una *cuenta* (dónde está físicamente). La regla se redefine como: **una transferencia no puede tener el mismo par (caja, cuenta) en origen y destino**. Se puede cambiar de caja, de cuenta o de ambas. Una cuenta tiene una `cajaPredeterminada` *opcional* (para prellenar formularios); la alerta "cuenta sin caja" pasa a ser "cuenta sin caja predeterminada" (informativa).

### A4. Presupuesto real deficitario: prohibido y a la vez dato inicial (contradicción)
- **Problema:** la sección 37 prohíbe un presupuesto real deficitario, pero los datos iniciales (secciones 21 y 41) son exactamente un presupuesto con déficit que la app debe mostrar.
- **Impacto:** o no se pueden cargar los datos iniciales, o se viola la regla de integridad.
- **Solución propuesta:** el presupuesto real puede guardarse en estado **`deficitario`** (🔴 en Dashboard), pero **no se marca como `sostenible` (activo para proyecciones y "disponible real") hasta que el déficit esté cubierto** con una línea explícita de *cobertura* (p. ej. "Transferencia desde otra caja, $402/sem") o se reduzcan gastos. Los datos iniciales se cargan así: presupuesto real deficitario + alerta. **❓ DECISIÓN 1.**

### A5. Meta sin caja vs. caja del ahorro desconocida (contradicción)
- **Problema:** la sección 20/37 prohíbe metas sin caja de origen; la sección 42 dice que la caja del ahorro aún no está definida.
- **Solución:** la meta "Enganche de casa" se crea en estado **`borrador`**: visible, con objetivo y aportación, pero **no participa en proyecciones ni compromete dinero** hasta que se le asigne caja de origen. No se puede pasar a `activa` sin caja (la regla se mantiene).

### A6. Riesgo financiero: una meta mayor que el dinero que sobra
- **Problema:** con los ingresos y compromisos capturados, la aportación mensual de la meta puede ser mayor que el flujo libre de su caja de origen. *(Ejemplo ficticio: meta de $450,000 a $30,000/mes = 15 aportaciones; si a la caja le sobran $12,000/mes serían 38.)*
- **Solución:** el módulo de inteligencia compara la aportación con el flujo libre proyectado de la caja de origen y la marca como **meta inviable** (sección 36), sin esconderla.

### A7. Riesgo financiero: caja con déficit leve
- Un sueldo semanal parece cubierto por el ingreso mensual de una caja hasta que se convierte bien (×52/12). *(Ejemplo ficticio: $3,000/semana = $13,000/mes contra $12,990/mes de ingreso → −$10/mes.)* La app lo reporta como alerta de "caja con flujo negativo".

### A8. Semanas vs. meses
- **Problema:** hay datos semanales, quincenales y mensuales. Un mes no son 4 semanas.
- **Solución:** conversión única en `domain/periodos.js`: semanal → mensual = ×52/12; quincenal → mensual = ×2 (quincenas fijas: día 15 y último día). Redondeo **al centavo, mitad hacia arriba**, solo al final del cálculo.

### A9. Proyección: faltan "ingresos esperados" y "transferencias programadas"
- **Problema:** la fórmula del flujo proyectado (sección 23) suma "ingresos esperados", pero el modelo de la sección 30 no tiene dónde guardarlos. Tampoco la transferencia recurrente HD Crédit → Nu.
- **Solución:** nueva colección `recurrentes` (ingresos esperados y transferencias programadas, con frecuencia). Esto además resuelve el pendiente 42.1 ("ruta definitiva del sueldo"): la ruta es un `recurrente` editable, no código.

### A10. Doble conteo en proyecciones
- **Problema:** la fórmula "− gastos − obligaciones − deudas − metas" cuenta dos veces si, por ejemplo, el pago de un préstamo existe como obligación **y** como deuda, o si "casa" está en el presupuesto **y** como obligación.
- **Solución (regla):** cada salida futura viene de **una sola fuente**:
  - Deudas → generan su propio calendario de pagos. Una obligación no puede apuntar a una deuda.
  - Obligaciones → compromisos fijos no-deuda (renta, celular, internet, luz).
  - Presupuesto → gasto discrecional por sobre (casa semanal, salidas, comida).
  - Metas → aportaciones (transferencias a ahorro).
  La validación impide crear una obligación con la misma categoría+caja+monto que una línea de presupuesto activa (advierte).

### A11. Offline + duplicados + `await` que nunca termina
- **Problemas técnicos reales con Firestore offline:**
  1. `firebase-config.js` usa `getFirestore()` → **no hay persistencia offline** hoy.
  2. Una escritura offline **no resuelve su `await`** hasta reconectar: si la UI espera, se congela.
  3. `runTransaction()` **falla sin conexión**.
  4. Reintentar un `addDoc` crea duplicados.
- **Solución:** `initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })`; IDs generados en el cliente (`doc(collection(...)).id`) + `writeBatch` (funciona offline y es idempotente: reintentar escribe el mismo documento); la UI no espera al servidor (muestra "pendiente de sincronizar" con `hasPendingWrites`); **no se usan transacciones** en el flujo de movimientos.

### A12. Service worker actual no permite abrir la app offline
- **Problema:** el SDK de Firebase se importa desde `gstatic.com` y el SW solo responde desde caché lo que precargó; los módulos de Firebase no están en `CORE_ASSETS` → sin red, `import` falla y la app no abre.
- **Solución:** precachear las URLs exactas (versión fijada) del SDK y de las librerías de exportación; estrategia *cache-first* para shell y librerías versionadas, *network-only* para Firestore/Auth (Firestore ya tiene su propia caché en IndexedDB).

### A13. Paginación numerada en Firestore
- **Problema:** Firestore pagina por cursores (`startAfter`), no por número de página. Saltar a la página 10 obliga a usar `offset`, que **cobra todas las lecturas saltadas**. Además "de 327 movimientos" requiere un conteo (`getCountFromServer`), que **no funciona offline**.
- **Solución:** ver [G](#g-sistema-de-paginación): cursores cacheados por página, números solo para páginas alcanzables, total desde el agregado mensual cuando aplica, o del servidor cuando hay red; offline se oculta el total.

### A14. Fechas y zona horaria
- **Problema:** un movimiento capturado el 31-oct a las 23:00 en México es 1-nov en UTC. Si se guarda como `Timestamp`, el reporte de octubre lo pierde. Exportar fechas a Excel tiene el mismo problema.
- **Solución:** la fecha contable se guarda como texto **`'YYYY-MM-DD'`** (fecha local) + campo `mes: 'YYYY-MM'`. `createdAt/updatedAt` sí son `serverTimestamp()`. Zona fija `America/Mexico_City`.

### A15. Excel profesional sin build ni npm
- **Problema:** generar `.xlsx` con formato (moneda, filtros, encabezados congelados, anchos) requiere una librería. SheetJS Community **no escribe estilos**. Ninguna librería de navegador gratuita genera **gráficas nativas** de Excel.
- **Solución:** **ExcelJS** (UMD desde jsDelivr, versión fijada, carga perezosa solo al exportar, precacheada para offline). La "gráfica" mensual se resuelve con **barras de datos** (formato condicional) en la hoja Resumen. Gráfica nativa: fuera de alcance salvo que Angel lo pida (requiere escribir DrawingML a mano). **❓ DECISIÓN 5.**
- **iOS:** en PWA instalada, `<a download>` abre una vista previa en lugar de descargar; se usa `navigator.share({ files })` cuando exista y descarga normal como respaldo.

### A16. Identidad visual Code-Reset vs. estilo iOS
- **Problema:** el boilerplate usa negro puro + verde lima neón + Orbitron/JetBrains Mono. La sección 9–10 pide estilo iOS, sin negros puros, con modo claro. El lima `#9ACD32` sobre blanco tiene contraste ≈ 2:1 (ilegible).
- **Solución:** login y logo conservan la identidad Code-Reset (obligatorio). Dentro de la app: tipografía del sistema (`-apple-system, system-ui`), números tabulares, acento lima ajustado por tema (más oscuro en claro, p. ej. `#4D7C0F`). **❓ DECISIÓN 3.**

### A17. Reglas de seguridad: pruebas automáticas
- **Problema:** probar `firestore.rules` de verdad requiere el emulador de Firebase (Node + Java), y el stack dice "sin npm".
- **Solución:** la app sigue sin npm. Las pruebas de reglas viven en `/tests/rules/` como **herramienta de desarrollo opcional** (no se publica). Las pruebas financieras corren en el navegador (`tests/index.html`), sin instalar nada. Lección NEXORA aplicada: cada `match` llama explícitamente a `esDueno(uid)` y hay una prueba que verifica que **otro usuario no puede leer nada**.

### A18. Fases: el Dashboard de Fase 1 no puede calcular "disponible real"
- **Problema:** "comprometido" depende de obligaciones/deudas/metas, que son Fase 2–3.
- **Solución:** en Fase 1 el Dashboard muestra **Saldo** por caja y total (exacto); la tarjeta "Disponible real" aparece en Fase 2. No se muestra un número inventado.

### A19. Otros puntos menores
- **Préstamos recibidos** (si alguien te presta): no son ingreso. Se registran como `ingreso` con categoría marcada `esFinanciamiento` → se excluyen del ingreso en reportes y crean/aumentan una deuda.
- **Deudas sin interés:** la especificación no menciona tasas. El modelo deja `tasaAnual` opcional (0 por defecto).
- **Obligación variable (monto entre un mínimo y un máximo):** para "comprometido" se usa `monto` (el presupuesto) — criterio conservador.
- **Usuario único:** se asume un solo usuario. `users/{uid}` permite multiusuario después. **❓ DECISIÓN 6.**
- **Siembra de datos iniciales:** IDs fijos (`reset-alarmas`, `hd-credit`, …) para que ejecutar el asistente dos veces no duplique nada.
- **API key pública en GitHub Pages:** es normal en Firebase; la seguridad está en las reglas. Se restringe la API key al dominio de GitHub Pages y se configuran dominios autorizados en Auth.

---

## B. Arquitectura propuesta

Capas, de abajo hacia arriba. **Una capa solo importa de las capas inferiores.**

```
┌──────────────────────────────────────────────────────────┐
│ modules/      Pantallas (render(container, ctx) → cleanup)│  UI de cada sección
├──────────────────────────────────────────────────────────┤
│ components/   modal, bottomSheet, pagination, toast...    │  UI reutilizable, sin lógica financiera
├──────────────────────────────────────────────────────────┤
│ services/     export*, backup, notifications              │  Casos de uso que combinan datos + dominio
├──────────────────────────────────────────────────────────┤
│ data/         repositorios por entidad (Firestore)        │  ÚNICO lugar que habla con Firestore
├──────────────────────────────────────────────────────────┤
│ domain/       saldos, proyección, deudas, metas, alertas  │  Funciones puras: sin DOM, sin Firebase
├──────────────────────────────────────────────────────────┤
│ core/         money, dates, validation, state, router... │  Utilidades base
└──────────────────────────────────────────────────────────┘
```

Principios:

1. **Dominio puro.** Toda regla financiera vive en `js/domain/` como funciones puras (`entrada → salida`, en centavos). Se prueban en el navegador sin Firebase. Los módulos visuales nunca suman dinero por su cuenta.
2. **Repositorios.** `js/data/movimientosRepo.js`, `cajasRepo.js`, etc. Encapsulan rutas, conversiones y consultas. Un módulo nunca escribe `collection(db, ...)`.
3. **Estado mínimo.** `core/state.js` es un pequeño *store* con suscripción. Solo guarda catálogos pequeños (cajas, cuentas, categorías, agregados, configuración) escuchados con `onSnapshot` una vez al iniciar sesión. Los movimientos **nunca** se cargan completos en estado.
4. **Módulos con ciclo de vida.** `render(container, ctx)` devuelve una función `cleanup()` que el router llama al salir (cancela listeners → sin fugas ni lecturas fantasma).
5. **Carga perezosa.** El router usa `import()` dinámico: abrir "Reportes" no descarga "Deudas". ExcelJS/jsPDF se cargan solo al exportar.
6. **Errores.** Los repositorios traducen errores de Firebase a mensajes en español (`core/errors.js`); la UI solo muestra esos mensajes vía toast/estado de error.

Stack (sin cambios respecto al boilerplate Code-Reset): HTML + CSS + JS ES modules, Firebase JS SDK 10.x por CDN (`gstatic`), GitHub Pages, sin build. Dependencias externas nuevas (solo bajo demanda, versión fijada, precacheadas): ExcelJS, jsPDF + jspdf-autotable.

---

## C. Estructura de carpetas y módulos

Se adapta el árbol propuesto en la sección 3 al boilerplate existente. Se mantienen las convenciones de Code-Reset: `js/firebase-config.js` sigue siendo el archivo donde se pega la configuración, y `js/router.js` sigue teniendo el arreglo `MODULES`.

```
/                                   (raíz servida por GitHub Pages)
├── index.html                      shell + pantalla de login obligatoria
├── manifest.json
├── service-worker.js               CACHE_VERSION, precache shell + SDK + libs
├── firestore.rules                 reglas de seguridad
├── firestore.indexes.json          índices compuestos
├── assets/                         logo.svg, icon-192.png, icon-512.png, icon-maskable-512.png
├── css/
│   ├── base.css                    reset, tipografía, layout
│   ├── themes.css                  tokens claro/oscuro
│   ├── components.css              tarjetas, listas iOS, botones, sheets
│   └── responsive.css              tabbar ↔ sidebar, tablas desktop
├── js/
│   ├── app.js                      arranque: tema, auth, router, SW
│   ├── firebase-config.js          config + Firestore con caché offline
│   ├── router.js                   MODULES + motor de rutas hash
│   ├── core/
│   │   ├── auth.js                 login/logout/estado de sesión
│   │   ├── state.js                store con suscripción
│   │   ├── money.js                centavos ↔ texto, formato MXN, redondeo
│   │   ├── dates.js                'YYYY-MM-DD', periodos, zona MX
│   │   ├── validation.js           validadores reutilizables
│   │   ├── theme.js                claro/oscuro/sistema
│   │   ├── errors.js               traducción de errores
│   │   └── dom.js                  helpers html``, escape (anti-XSS)
│   ├── domain/                     ← LÓGICA FINANCIERA PURA
│   │   ├── movimientos.js          reglas de integridad, deltas para agregados
│   │   ├── saldos.js               saldo por caja/cuenta, patrimonio
│   │   ├── periodos.js             frecuencias, ocurrencias, normalización
│   │   ├── obligaciones.js         calendario y estado de cada ocurrencia
│   │   ├── deudas.js               saldo restante, % pagado, fecha liquidación
│   │   ├── metas.js                faltante, %, fecha estimada, viabilidad
│   │   ├── presupuesto.js          déficit/superávit, sostenibilidad
│   │   ├── proyeccion.js           flujo 7/30/90 días, 12 meses
│   │   ├── comprometido.js         comprometido y disponible real
│   │   ├── escenarios.js           aplica cambios hipotéticos sin tocar datos
│   │   └── alertas.js              inteligencia financiera (sección 36)
│   ├── data/                       ← ÚNICO ACCESO A FIRESTORE
│   │   ├── firestore.js            rutas users/{uid}/..., batch, paginador genérico
│   │   ├── cajasRepo.js  cuentasRepo.js  categoriasRepo.js
│   │   ├── movimientosRepo.js      crear/editar/anular + agregados en el mismo batch
│   │   ├── agregadosRepo.js
│   │   ├── obligacionesRepo.js  deudasRepo.js  metasRepo.js
│   │   ├── presupuestosRepo.js  recurrentesRepo.js  escenariosRepo.js
│   │   ├── configRepo.js
│   │   └── seed.js                 datos iniciales idempotentes
│   ├── services/
│   │   ├── exportExcel.js  exportCsv.js  exportPdf.js
│   │   ├── reportData.js           arma el dataset de un periodo (lo usan los 3 export)
│   │   ├── backup.js               exportar/importar JSON con validación
│   │   ├── libLoader.js            carga perezosa de librerías CDN
│   │   └── notifications.js
│   ├── components/
│   │   ├── modal.js  bottomSheet.js  confirmation.js  toast.js
│   │   ├── card.js  table.js  list.js  pagination.js
│   │   ├── emptyState.js  loading.js (skeletons)  errorState.js
│   │   ├── moneyInput.js           teclado numérico, centavos
│   │   └── movimientoForm.js       formulario rápido (3 acciones)
│   └── modules/
│       ├── dashboard/      index.js + widgets (saldos, próximos pagos, alertas, metas, flujo)
│       ├── movimientos/    index.js, lista.js, detalle.js
│       ├── cajas/          cuentas/      obligaciones/   deudas/
│       ├── metas/          presupuesto/  escenarios/     reportes/
│       ├── plan/           contenedor móvil (presupuesto/obligaciones/metas/escenarios/flujo)
│       ├── mas/            menú "Más" en móvil
│       └── configuracion/  apariencia, categorías, respaldo, verificar saldos
├── tests/
│   ├── index.html                  corre pruebas de domain/ en el navegador
│   ├── *.test.js
│   └── rules/                      (dev opcional) pruebas de reglas con emulador
└── docs/
    ├── ARQUITECTURA.md             este documento
    └── PUBLICACION.md              guía GitHub Pages + Firebase (Fase 1)
```

Registro de un módulo (extiende la convención actual de `MODULES`):

```js
{ path: "movimientos", label: "Movimientos", icon: "list",
  nav: { mobile: "tab", desktop: true },          // tab | more | hidden
  load: () => import("./modules/movimientos/index.js") }
```

---

## D. Modelo Firestore

Todo cuelga de `users/{uid}`. Dinero **siempre** en enteros de centavos (`...Centavos`). Fechas contables como `'YYYY-MM-DD'`. Todos los documentos llevan `createdAt`, `updatedAt` (`serverTimestamp()`) y `schemaVersion`.

```
users/{uid}                                  perfil + config
  config: { tema, pageSize, zonaHoraria, monedaBase:'MXN', horizonteComprometidoDias }
  │
  ├─ cajas/{cajaId}
  │    nombre, color, icono, orden, activa,
  │    tipo: 'operativa' | 'ahorro' | 'crecimiento',
  │    disponibleParaGasto: bool      // Code-Reset = false (capital de crecimiento)
  │    cuentaPredeterminadaId?
  │
  ├─ cuentas/{cuentaId}
  │    nombre ('BBVA HD', 'Nu', 'Mercado Pago', 'HSBC', 'Klar'), institucion,
  │    tipo: 'debito' | 'efectivo' | 'monedero' | 'credito',
  │    cajaPredeterminadaId?, activa,
  │    credito?: { limiteCentavos, diaCorte, diaLimite }   // sección 35, Fase futura
  │
  ├─ categorias/{categoriaId}
  │    nombre, tipo: 'ingreso' | 'gasto', icono, activa, sistema: bool,
  │    esFinanciamiento?: bool        // préstamo recibido → no cuenta como ingreso
  │
  ├─ movimientos/{movId}               (ID generado en el cliente)
  │    tipo: 'ingreso' | 'gasto' | 'transferencia' | 'apertura' | 'ajuste'
  │    fecha: '2026-10-01', mes: '2026-10'
  │    montoCentavos: int > 0
  │    cajaId, cuentaId                       // origen en transferencias
  │    cajaDestinoId?, cuentaDestinoId?       // solo transferencia
  │    direccion?: 'entrada' | 'salida'       // solo ajuste
  │    cajaIds: [..], cuentaIds: [..]         // para filtrar con array-contains
  │    categoriaId?                           // obligatoria en ingreso/gasto
  │    nota
  │    obligacionId?, obligacionPeriodo?: '2026-10-15'
  │    deudaId?, metaId?, recurrenteId?
  │    estado: 'activo' | 'anulado'
  │    anulacion?: { motivo, en }
  │    origen: 'manual' | 'recurrente' | 'importado'
  │    └─ historial/{cambioId}   { accion: 'crear'|'editar'|'anular', antes, despues, en }
  │                               (solo creación; las reglas prohíben editar/borrar)
  │
  ├─ agregados/{YYYY-MM}             DERIVADO — solo lo escribe movimientosRepo en el batch
  │    porCaja:   { [cajaId]:   { ing, gas, tin, tout, ape, ajE, ajS, n } }
  │    porCuenta: { [cuentaId]: { ...igual } }
  │    porCategoria: { [categoriaId]: total }
  │    n: total de movimientos activos del mes
  │
  ├─ recurrentes/{id}                ingresos esperados y transferencias programadas
  │    tipo: 'ingreso' | 'transferencia', nombre, montoCentavos,
  │    frecuencia, regla (ver periodos), cajaId, cuentaId, cajaDestinoId?, cuentaDestinoId?,
  │    categoriaId?, activo, desde, hasta?
  │
  ├─ obligaciones/{id}
  │    nombre, montoCentavos, minimoCentavos?, maximoCentavos?, variable: bool,
  │    frecuencia: 'semanal'|'quincenal'|'mensual'|'anual'|'personalizada',
  │    regla: { diaSemana? | dias?: [15,'ultimo'] | diaMes? | mesDia? | cadaNDias?, desde },
  │    cajaId, cuentaId, categoriaId, activa
  │    (el estado de cada ocurrencia se CALCULA con los movimientos que traen obligacionId)
  │
  ├─ deudas/{id}
  │    acreedor, descripcion, saldoInicialCentavos, pagoPeriodoCentavos,
  │    frecuencia, regla, fechaInicial, fechaFinal?, cajaId, cuentaId?, tasaAnual: 0, activa
  │    (saldo actual, pagos restantes, % e historial se CALCULAN de movimientos con deudaId)
  │
  ├─ metas/{id}
  │    nombre, objetivoCentavos, aportacionCentavos, frecuencia,
  │    cajaOrigenId?  (obligatorio para estado 'activa'), cajaAhorroId?, cuentaAhorroId?,
  │    estado: 'borrador' | 'activa' | 'pausada' | 'cumplida'
  │    (acumulado = transferencias con metaId; se CALCULA)
  │
  ├─ presupuestos/{id}
  │    nombre, periodo: 'semanal'|'quincenal'|'mensual', cajaId,
  │    ingresoCentavos, lineas: [{ categoriaId, montoCentavos }],
  │    coberturas: [{ desdeCajaId, montoCentavos, nota }],
  │    estado: 'sostenible' | 'deficitario'   (calculado al guardar, validado en reglas)
  │
  └─ escenarios/{id}
       nombre ('Reducir salidas', 'Bajar gastos fijos'…), basadoEn: 'actual',
       cambios: [{ entidad, id, campo, valor }]   // nunca toca datos reales
```

**Por qué una transferencia es un solo documento:** se escribe atómicamente (no puede existir "la mitad" de una transferencia), resta en origen y suma en destino en el mismo agregado, y nunca puede contarse como ingreso.

**Índices compuestos** (`firestore.indexes.json`): `estado+fecha desc+createdAt desc`; `cajaIds (array-contains)+fecha desc`; `cuentaIds (array-contains)+fecha desc`; `tipo+fecha desc`; `categoriaId+fecha desc`; `deudaId+fecha`; `obligacionId+fecha`; `metaId+fecha`; `mes+fecha`.

**Reglas de seguridad (esqueleto):**

```
rules_version = '2';
service cloud.firestore {
  match /databases/{db}/documents {
    function esDueno(uid) { return request.auth != null && request.auth.uid == uid; }
    function entero(x)    { return x is int && x > 0; }

    match /users/{uid} {
      allow read, write: if esDueno(uid);

      match /movimientos/{id} {
        allow read: if esDueno(uid);
        allow create, update: if esDueno(uid) && movimientoValido(request.resource.data);
        allow delete: if false;                          // nunca borrar: se anula
        match /historial/{h} {
          allow read, create: if esDueno(uid);
          allow update, delete: if false;                // auditoría inmutable
        }
      }
      match /{coleccion}/{id} {                          // resto de colecciones
        allow read, write: if esDueno(uid) && validoPara(coleccion, request.resource.data);
      }
    }
    match /{document=**} { allow read, write: if false; } // todo lo demás cerrado
  }
}
```

`movimientoValido()` verifica en el servidor: tipo permitido, `montoCentavos` entero > 0, `cajaId` y `cuentaId` presentes, transferencia con destino y par (caja, cuenta) distinto, `fecha` con formato `YYYY-MM-DD`, `cajaIds` consistente. Así la integridad no depende solo del JavaScript (sección 31).

---

## E. Reglas financieras

Todas implementadas en `js/domain/`, todas en centavos, todas con prueba.

**E1. Dinero.** Entero de centavos. Entrada `"3,500.00"` → `350000`. Prohibido `parseFloat` para sumar. Divisiones (conversión de periodos, porcentajes, prorrateos) redondean al centavo, mitad hacia arriba, una sola vez al final. Formato: `Intl.NumberFormat('es-MX', { style:'currency', currency:'MXN' })`.

**E2. Saldo de una caja (o cuenta).**
```
saldo = aperturas + ingresos − gastos + transferencias entrantes − transferencias salientes + ajustes entrada − ajustes salida
```
Solo movimientos `activos`. Calculado como suma de `agregados/*`. Verificable recalculando desde movimientos.

**E3. Patrimonio** = Σ saldos de todas las cajas. Una transferencia no lo cambia (prueba obligatoria).

**E4. Comprometido (por caja)** = suma de lo que vence entre hoy y el horizonte (por defecto: **30 días**, configurable; **❓ DECISIÓN 4**):
- ocurrencias de obligaciones no pagadas (monto pendiente; variables usan `monto`),
- pagos de deudas programados,
- aportaciones de metas `activas`,
- líneas del presupuesto real por el resto del periodo actual,
- transferencias programadas *salientes*.

**E5. Disponible real (por caja)** = saldo − comprometido. Puede ser negativo → 🔴 déficit de caja.
**Disponible total** = Σ disponibles de cajas con `disponibleParaGasto = true` (Code-Reset y cajas de ahorro quedan fuera, aunque sí cuentan en patrimonio). Un déficit en una caja **resta** del total: no se esconde detrás del dinero de otra.

**E6. Estado de una ocurrencia de obligación.** pagado = Σ movimientos con ese `obligacionId` + `obligacionPeriodo`.
`pagada` si pagado ≥ monto · `parcialmente pagada` si 0 < pagado < monto · `vencida` si fecha < hoy y no pagada · `pendiente` en otro caso.

**E7. Deudas.** saldo actual = saldo inicial − Σ pagos (movimientos `gasto` con `deudaId`). pagos restantes = ⌈saldo actual / pago por periodo⌉. % pagado = pagado / inicial. Fecha estimada = fecha del último pago según la frecuencia. *Prueba: $30,000 / $6,000 → 5 pagos.*

**E8. Metas.** acumulado = Σ transferencias con `metaId` (− retiros). faltante = objetivo − acumulado. aportaciones restantes = ⌈faltante / aportación⌉. *Prueba: $450,000 a $30,000/mes → 15 aportaciones; iniciando 2026-11 → enero 2028.* **Inviable** si la aportación > flujo libre proyectado de la caja origen.

**E9. Presupuesto.** resultado = ingreso − Σ líneas + Σ coberturas. `< 0` → `deficitario` 🔴. *Prueba: 3,000 − (2,000 + 805 + 597) = −402.*

**E10. Proyección.** Simulación día por día por caja: saldo inicial + recurrentes de ingreso ± transferencias programadas − obligaciones − pagos de deuda − aportaciones a metas − presupuesto prorrateado. Horizontes 7/30/90 días y 12 meses (este último agregado por mes). Detecta el **primer día en que una caja queda negativa**.

**E11. Integridad (sección 37), aplicada en `domain/movimientos.js` y repetida en `firestore.rules`:**
movimiento sin caja ✗ · transferencia sin origen o sin destino ✗ · transferencia con mismo (caja, cuenta) ✗ · monto ≤ 0 o no entero ✗ · meta activa sin caja ✗ · obligación/deuda sin caja ✗ · borrar movimiento ✗ (se **anula** con motivo y queda en historial) · ingreso en categoría de transferencia ✗.

**E12. Posibles duplicados.** Al guardar, si existe un movimiento con mismo tipo + caja + monto + fecha registrado en los últimos 10 minutos → aviso "¿Ya lo registraste?". Offline, el ID generado en cliente evita duplicados por reintento.

**E13. Alertas (sección 36).** `domain/alertas.js` recibe saldos, comprometido, calendario, presupuesto, metas y deudas, y devuelve una lista `{ nivel: 'rojo'|'naranja'|'info', tipo, mensaje, accion }`. El Dashboard solo la pinta.

---

## F. Sistema de navegación

Router por hash (convención Code-Reset), con parámetros: `#/movimientos?caja=hd-credit&p=2`, `#/deudas/prestamo`.

**Móvil (< 768 px):** barra inferior fija, respetando `safe-area-inset-bottom`:

| Inicio | Movimientos | **＋** | Plan | Más |
|---|---|---|---|---|

- **＋ (botón central):** abre el bottom sheet de movimiento rápido. Común = **3 acciones**: (1) tocar ＋, (2) escribir monto (teclado numérico; caja, cuenta y categoría vienen prellenadas con la última usada), (3) Guardar. Tipo y caja se cambian con un toque si hace falta.
- **Plan:** segmentos *Presupuesto · Obligaciones · Metas · Flujo · Escenarios*.
- **Deudas:** el prompt la pone en la barra; propongo **Deudas dentro de Plan** y usar ese espacio para el botón ＋, que es la acción más frecuente. Si Angel prefiere el orden literal (Inicio | Movimientos | Plan | Deudas | Más), el ＋ pasa a botón flotante. **❓ DECISIÓN 2.**
- **Más:** Cajas, Cuentas, Deudas, Reportes, Configuración, Cerrar sesión (estilo lista de iOS Settings).

**Tablet/desktop (≥ 768 px / ≥ 1024 px):** sidebar con las 11 secciones de la sección 11 + botón "Nuevo movimiento". En ≥ 1024 px el Dashboard pasa a rejilla de 2–3 columnas y las listas a tabla.

Comportamiento: cambio de ruta sin recarga; foco y scroll al inicio; el botón "atrás" del teléfono cierra primero el sheet/modal abierto (estado en el hash, `#…&sheet=nuevo`).

---

## G. Sistema de paginación

Componente único `components/pagination.js` + paginador genérico en `data/firestore.js`. Se usa en movimientos, historial de pagos, transferencias, reportes y auditoría.

**Consulta:** `query(ref, ...filtros, orderBy('fecha','desc'), orderBy('createdAt','desc'), limit(pageSize + 1))`.
El registro extra indica si hay página siguiente sin hacer otra consulta.

**Cursores:** se guarda el último documento de cada página visitada (`cursores[n]`). Siguiente = `startAfter(cursores[n])`. Anterior = página ya visitada → se reconsulta con su cursor (o se sirve de la caché local de Firestore).

**Números de página:** se muestran como enlaces solo las páginas **ya visitadas** y la siguiente; las demás aparecen como texto (`… 14`). Saltar a una página lejana requeriría `offset`, que cobra todas las lecturas saltadas — se evita a propósito. Cambiar filtros o tamaño reinicia en página 1.

**Total ("Mostrando 26–50 de 327 movimientos"):**
- Filtro por mes y/o caja → total del `agregados` (gratis, funciona offline).
- Otros filtros con red → `getCountFromServer()` (1 lectura por cada 1,000 registros), cacheado mientras no cambie el filtro.
- Offline sin agregado → "Mostrando 26–50" sin total.

**Tamaño:** 10 / 25 / 50 / 100; por defecto 25; se recuerda en `config.pageSize`.

**Desktop:** `‹ Anterior | 1 | 2 | 3 | Siguiente ›` + "Mostrando 26–50 de 327 movimientos".
**Móvil:** `‹ 25 anteriores` · *Página 2 de 14* · `25 siguientes ›` (botones de ≥ 44 px).

---

## H. Sistema de temas

- Preferencia: `'light' | 'dark' | 'system'` en `localStorage` (`fr.theme`), con copia en `users/{uid}.config.tema` porque en HD Crédit se vio que el `localStorage` puede perderse con actualizaciones del sistema.
- Un `<script>` mínimo **en el `<head>`** aplica `data-theme` en `<html>` antes de pintar (sin parpadeo blanco al abrir en modo oscuro).
- `system` sigue `matchMedia('(prefers-color-scheme: dark)')` y escucha cambios en vivo. Se actualiza también `<meta name="theme-color">` (barra de estado en Android/iOS).
- UI en **Configuración → Apariencia**: control segmentado ☀️ Claro · 🌙 Oscuro · ⚙️ Sistema.

Tokens (`css/themes.css`); ningún componente usa colores literales:

| Token | Claro | Oscuro |
|---|---|---|
| `--bg-primary` | `#F2F2F7` | `#0B0B0D` |
| `--bg-secondary` | `#FFFFFF` | `#151518` |
| `--surface` | `#FFFFFF` | `#1C1C1F` |
| `--surface-elevated` | `#FFFFFF` + sombra | `#26262A` |
| `--text-primary` | `#111114` | `#F2F2F5` |
| `--text-secondary` | `#6B6B73` | `#A1A1AA` |
| `--border` | `#E3E3E8` | `#2E2E33` |
| `--success` | `#1E8E3E` | `#34C759` |
| `--warning` | `#B26A00` | `#FFB340` |
| `--danger` | `#D70015` | `#FF6961` |
| `--accent` | `#4D7C0F` (lima oscuro) | `#9ACD32` (lima Code-Reset) |

En oscuro la jerarquía se da por **elevación** (superficies progresivamente más claras), no por sombras; nada de `#000` puro salvo la pantalla de login (marca). Los montos usan `font-variant-numeric: tabular-nums`; positivos/negativos se distinguen por signo **y** color (accesible para daltonismo). Contraste objetivo: AA (4.5:1 texto, 3:1 elementos grandes). Se verificarán todas las pantallas en ambos temas.

---

## I. Sistema de exportación

Flujo único para Excel, CSV y PDF:

```
Reportes / Dashboard  →  services/reportData.js  →  { resumen, movimientos, cajas, obligaciones, deudas, metas }
                                                      ├→ exportExcel.js  (ExcelJS)
                                                      ├→ exportCsv.js    (sin librería)
                                                      └→ exportPdf.js    (jsPDF + autotable)
```

Las pantallas solo llaman `exportarExcel({ mes: '2026-09' })`. Los cálculos vienen de `domain/`, nunca se recalculan en el exportador.

**Excel (`Finanzas_Reset_2026-09.xlsx`):**

| Hoja | Contenido | Formato |
|---|---|---|
| Resumen | periodo, saldo inicial, ingresos, gastos, transferencias, ahorro, deuda pagada, saldo final, flujo neto; mini-tabla por caja con barras de datos | título, moneda |
| Movimientos | Fecha · Tipo · Caja · Cuenta · Categoría · Monto · Nota | filtros, encabezado congelado, fila de totales `SUBTOTAL()` |
| Cajas | Caja · Saldo inicial · Ingresos · Gastos · Transferencias · Saldo final | totales `SUM()` |
| Obligaciones | Obligación · Caja · Fecha · Monto · Estado | filtros, estado con color |
| Deudas | Acreedor · Saldo inicial · Pagos · Saldo final · Fecha estimada | totales |
| Metas | Meta · Objetivo · Acumulado · Faltante · Aportación · Fecha estimada | % con formato |

- Moneda: `numFmt '"$"#,##0.00;[Red]-"$"#,##0.00'`; los montos se escriben como número (centavos / 100), no como texto.
- Fechas: celdas de fecha reales (`dd/mm/yyyy`) construidas a partir de `'YYYY-MM-DD'` sin desfase de zona horaria.
- Anchos de columna, encabezados con fondo, `autoFilter`, `views: [{ state: 'frozen', ySplit: 1 }]`.
- Las fórmulas de totales llevan además su valor calculado, para que se vea correcto aunque el visor no recalcule (vista previa de iOS).
- Descarga: Blob → `<a download>`; en PWA de iOS se ofrece `navigator.share({ files })`.

**CSV:** un archivo por tabla (movimientos por defecto), UTF-8 con BOM (para que Excel respete acentos), separador coma, montos con punto decimal.
**PDF:** reporte mensual (resumen + movimientos) con jsPDF + autotable; misma fuente de datos.
**Backup JSON:** `{ app:'finanzas-reset', schemaVersion, exportadoEn, uid, data:{ cajas, cuentas, categorias, movimientos(+historial), obligaciones, deudas, metas, presupuestos, recurrentes, escenarios, config } }`. Importación: validar estructura y versión → vista previa (conteos, conflictos de ID) → confirmación → escritura en lotes de ≤ 500 → recálculo de agregados. Nunca sobrescribe sin confirmar; por defecto *fusiona* (no toca IDs existentes).

---

## J. Plan de implementación

Cada fase termina con sus pruebas en verde, revisión de Angel, `CACHE_VERSION` actualizado y despliegue a GitHub Pages. No se avanza con errores críticos abiertos.

### Fase 0 — Preparación (Angel)
- Crear proyecto Firebase "finanzas-reset" (o indicar uno existente), activar Auth email/contraseña y Firestore, crear el usuario, pasar la `firebaseConfig`.
- Activar GitHub Pages en `Code-RESET/LADBFP`.

### Fase 1 — Base + movimientos
1. Reorganizar el boilerplate a la estructura de la sección C (login Code-Reset intacto).
2. `core/`: money, dates, validation, state, theme, errors, dom + **pruebas** (`tests/index.html`).
3. Firestore con caché offline; service worker con precache del SDK; manifest con ícono *maskable* propio.
4. Router con `import()` dinámico, cleanup, tabbar móvil / sidebar desktop.
5. Temas claro/oscuro/sistema + Configuración → Apariencia.
6. Componentes: toast, modal, confirmation, bottomSheet, loading/skeleton, emptyState, errorState, pagination, moneyInput.
7. Cajas y Cuentas (CRUD, desactivar en lugar de borrar si tienen movimientos).
8. Movimientos: ingreso, gasto, transferencia, apertura, ajuste; anular con motivo; historial; agregados en batch; aviso de duplicado; lista paginada con filtros.
9. Asistente de datos iniciales (cajas, cuentas, categorías, aperturas).
10. Dashboard v1: saldo total, saldo por caja (y por cuenta).
11. `firestore.rules` + índices + pruebas de reglas (emulador, opcional para dev).
12. Pruebas obligatorias de Fase 1: saldo (10,000 − 2,000 = 8,000), transferencia (A 7,000 / B 3,000 / patrimonio 10,000), paginación 10/25/50/100 con 300+ movimientos de prueba, modo oscuro en todas las pantallas, offline (registrar sin red → reconectar → sin duplicados), PWA instalable en Android e iOS.
13. `docs/PUBLICACION.md`.

### Fase 2 — Plan y flujo
Obligaciones (calendario, estados, pagar desde la ocurrencia) · Deudas · Recurrentes (ingresos esperados, ruta del sueldo) · Presupuesto real con déficit/cobertura · Comprometido y **Disponible real** en Dashboard · Próximos pagos (7 días) · Alertas · Flujo proyectado 7/30/90 días y 12 meses. Pruebas: déficit −402, deuda 5 pagos, comprometido/disponible (20,000 − 8,000 = 12,000).

### Fase 3 — Metas, análisis y exportación
Metas (con viabilidad) · Escenarios · Reportes con filtros · Excel (botón en Reportes y acción rápida en Dashboard) · CSV · PDF · Backup/Importación · Verificar saldos. Pruebas: meta 450,000 / 30,000 = 15 aportaciones con fecha, Excel (hojas, totales, formatos, fechas, montos, descarga en Android/iOS/desktop), restaurar backup en una cuenta vacía y comparar saldos.

### Fase futura
Tarjetas de crédito con meses sin intereses (**hecho en v1.9.0**, ver arriba) · recordatorios en el calendario · compartir con otra persona · notificaciones push.

---

## Anexo: decisiones pendientes

| # | Decisión | Propuesta por defecto |
|---|---|---|
| 1 | Presupuesto real deficitario (A4) | Se guarda como `deficitario` 🔴; solo cuenta como `sostenible` si el déficit está cubierto por una línea de cobertura explícita |
| 2 | Barra inferior móvil (F) | Inicio · Movimientos · **＋** · Plan · Más (Deudas dentro de Plan/Más) |
| 3 | Identidad visual (A16) | Login Code-Reset intacto; app estilo iOS con fuente del sistema y acento lima ajustado por tema |
| 4 | Horizonte de "comprometido" (E4) | 30 días, configurable |
| 5 | Gráfica en Excel (A15) | Barras de datos (formato condicional); sin gráfica nativa |
| 6 | Usuarios (A19) | Un solo usuario (Angel) |
| 7 | Datos faltantes | Montos y calendario de deudas y gastos fijos, y saldos actuales de cada cuenta (se capturan en la app, no aquí: el repositorio es público) |
| 8 | Firebase | ¿Proyecto nuevo "finanzas-reset" o uno existente? |
