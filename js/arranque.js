// ============================================================
// arranque.js (script normal, no módulo)
// Si la app no logra arrancar (sin internet la primera vez, un
// archivo que no bajó, un navegador muy viejo), app.js nunca corre
// y se quedaba el logo para siempre. Este script no depende de
// nada: lo dice en pantalla y ofrece reintentar.
// ============================================================

(function () {
  var ESPERA_MS = 20000;
  var avisado = false;

  function avisar() {
    var splash = document.getElementById("splash");
    if (avisado || !splash || splash.hidden) return; // la app ya abrió
    avisado = true;
    var caja = document.createElement("div");
    caja.className = "splash__error";
    caja.setAttribute("role", "alert");
    var texto = document.createElement("p");
    texto.textContent = navigator.onLine === false
      ? "Sin conexión. Conéctate a internet para abrir la app por primera vez."
      : "No se pudo abrir la app. Revisa tu conexión e intenta de nuevo.";
    var boton = document.createElement("button");
    boton.type = "button";
    boton.className = "btn btn--primario";
    boton.textContent = "Reintentar";
    boton.addEventListener("click", function () { location.reload(); });
    caja.appendChild(texto);
    caja.appendChild(boton);
    splash.appendChild(caja);
  }

  // Con captura también llegan los archivos que no se pudieron descargar. Solo un <script> impide abrir:
  // una imagen o una fuente que no baja no debe anunciarse como «no se pudo abrir la app».
  window.addEventListener("error", function (e) {
    var archivo = e.target && e.target !== window ? e.target.tagName : "";
    if (!archivo || archivo === "SCRIPT") avisar();
  }, true);
  window.addEventListener("unhandledrejection", avisar);
  setTimeout(avisar, ESPERA_MS);
})();
