const filtro = document.getElementById("filtro-agenda");
const fechaVisible = document.getElementById("fecha-agenda");
const calendario = document.getElementById("calendario-agenda");
const filtroVencidas = document.getElementById("agenda-vencidas");
const filtroDelDia = document.getElementById("agenda-del-dia");
const estado = document.getElementById("estado-agenda");
const registros = document.getElementById("registros-agenda");
const loader = document.getElementById("loader");
const textoLoader = document.getElementById("estado-carga-agenda");
const mostrarFecha = prepararFechaAgenda(fechaVisible, calendario, () => {
  filtroDelDia.checked = false;
  filtroVencidas.checked = false;
  mostrarRegistros();
});
filtroVencidas.addEventListener("change", () => {
  if (filtroVencidas.checked) filtroDelDia.checked = false;
  mostrarRegistros();
});
filtroDelDia.addEventListener("change", () => {
  if (filtroDelDia.checked) filtroVencidas.checked = false;
  mostrarRegistros();
});
const editor = document.getElementById("editor-agenda");
const formulario = document.getElementById("formulario-estado-agenda");
const camposFechaEditor = document.getElementById("campos-fecha-editor");
const fechaEditor = document.getElementById("fecha-edicion-agenda");
const calendarioEditor = document.getElementById("calendario-edicion-agenda");
const estadoEditor = document.getElementById("estado-editor-agenda");
const casillas = formulario.elements.cumplio;
const mensajeFechaPasada = "Elegí la fecha de hoy o una posterior.";
const mostrarFechaEditor = prepararFechaAgenda(fechaEditor, calendarioEditor, validarFechaEditor);
const registroExitoso = document.getElementById("carga-exitosa");
const cerrarEditor = document.getElementById("cerrar-editor-agenda");
let consultaActiva = false;
let revisionConsulta = 0;
let edicion;
let cierreAviso;
let guardandoEstado = false;

function validarFechaEditor() {
  calendarioEditor.min = fechaLocalDeHoy();
  if (calendarioEditor.validity.rangeUnderflow) {
    fechaEditor.setCustomValidity(mensajeFechaPasada);
    fechaEditor.classList.remove("seleccionado");
    mostrarEstadoEditor(mensajeFechaPasada);
    return false;
  }
  if (estadoEditor.textContent === mensajeFechaPasada) mostrarEstadoEditor("");
  return true;
}

function mostrarCampoAgenda(mostrar) {
  camposFechaEditor.hidden = !mostrar;
  camposFechaEditor.disabled = !mostrar;
  if (mostrar) validarFechaEditor();
  else if (estadoEditor.textContent === mensajeFechaPasada) mostrarEstadoEditor("");
}

function abrirEditor(actividad) {
  edicion = actividad;
  document.getElementById("psr-editor-agenda").textContent = tituloActividad(actividad);
  for (const casilla of casillas) casilla.checked = casilla.value === actividad.cumplio;
  formulario.elements.observaciones.value = actividad.observaciones ?? "";
  calendarioEditor.min = fechaLocalDeHoy();
  calendarioEditor.value = actividad.fecha >= calendarioEditor.min ? actividad.fecha : "";
  mostrarFechaEditor();
  mostrarCampoAgenda(actividad.cumplio === "No");
  estadoEditor.hidden = true;
  editor.showModal();
}

for (const casilla of casillas) {
  casilla.addEventListener("change", () => {
    if (casilla.checked) {
      for (const otra of casillas) otra.checked = otra === casilla;
    }
    mostrarCampoAgenda(casilla.checked && casilla.value === "No");
  });
}

cerrarEditor.addEventListener("click", () => editor.close());
loader.addEventListener("cancel", event => event.preventDefault());
calendarioEditor.addEventListener("focus", validarFechaEditor);
editor.addEventListener("cancel", event => {
  if (guardandoEstado) event.preventDefault();
});
registroExitoso.addEventListener("close", () => {
  clearTimeout(cierreAviso);
  fechaVisible.focus({ preventScroll: true });
});
formulario.addEventListener("reset", () => {
  estadoEditor.hidden = true;
  fechaEditor.setCustomValidity("");
  fechaEditor.classList.remove("seleccionado");
  mostrarCampoAgenda(false);
});

function mostrarEstadoEditor(mensaje) {
  estadoEditor.textContent = mensaje;
  estadoEditor.hidden = !mensaje;
}

formulario.addEventListener("submit", async event => {
  event.preventDefault();
  if (guardandoEstado || !edicion) return;
  const datos = new FormData(formulario);
  const cumplio = datos.get("cumplio") ?? "";
  const observaciones = datos.get("observaciones").trim();
  const fechaAgenda = cumplio === "No" ? calendarioEditor.value : "";
  if (cumplio === "No" && (!fechaAgenda || !validarFechaEditor())) return;

  let fechaNueva;
  guardandoEstado = true;
  mostrarEstadoEditor("");
  textoLoader.textContent = "Guardando en Google Sheets…";
  loader.showModal();
  try {
    const respuesta = await promoApi.actualizarEstadoPlanificacion({ id: edicion.id, cumplio, observaciones, fechaAgenda });
    if (respuesta.error === "authentication_required") {
      window.location.replace("index.html");
      return;
    }
    if (respuesta.error === "past_date") {
      validarFechaEditor();
      mostrarEstadoEditor(mensajeFechaPasada);
      return;
    }
    if (respuesta.id !== edicion.id || !respuesta.fechaModificacion || !respuesta.fecha) {
      mostrarEstadoEditor(respuesta.error === "record_not_found"
        ? "No se encontró este registro en la planilla de Planificación."
        : "No se pudo confirmar la actualización en Google Sheets. Volvé a intentar.");
      return;
    }
    fechaNueva = respuesta.fecha;
  } catch {
    mostrarEstadoEditor("No se pudo confirmar la actualización en Google Sheets. Volvé a intentar.");
    return;
  } finally {
    guardandoEstado = false;
    loader.close();
  }

  editor.close();
  if (!filtroDelDia.checked && !filtroVencidas.checked) {
    calendario.value = fechaNueva;
    mostrarFecha();
  }
  await mostrarRegistros();
  registroExitoso.showModal();
  cierreAviso = setTimeout(() => registroExitoso.close(), 5000);
});

function crearDatosAgenda(campos) {
  const datos = document.createElement("dl");
  for (const [etiqueta, valor, estilo, tipoCampo] of campos) {
    const campo = document.createElement("div");
    const nombre = document.createElement("dt");
    nombre.textContent = etiqueta;
    const contenido = document.createElement("dd");
    if (tipoCampo) {
      const entrada = document.createElement("input");
      entrada.type = tipoCampo;
      entrada.value = valor ?? "";
      entrada.placeholder = "—";
      entrada.readOnly = true;
      entrada.setAttribute("aria-label", etiqueta);
      entrada.className = "contacto-prospecto";
      contenido.append(entrada);
    } else {
      contenido.textContent = valor || "—";
    }
    if (estilo) contenido.className = estilo;
    campo.append(nombre, contenido);
    datos.append(campo);
  }
  return datos;
}

function detallesActividad(actividad) {
  if (actividad.prospecto) {
    const { fantasia, domicilio, telefono, email } = actividad.prospecto;
    return [
      ["Nombre de fantasía", fantasia],
      ["Domicilio", domicilio],
      ["Teléfono", telefono, "", "tel"],
      ["Email", email, "", "email"]
    ];
  }
  if (actividad.tipo === "tarea") {
    const item = ["Ítem a trabajar", actividad.items.join(", ")];
    return actividad.zona ? [["Zona", actividad.zona], item] : [item];
  }
  if (actividad.psr) {
    return [
      ["Zona", actividad.zona],
      ["Ítems a trabajar", actividad.items.join(", ")],
      ["Acción", actividad.accion]
    ];
  }
  return [];
}

function crearFicha(actividad) {
  const ficha = document.createElement("li");
  ficha.className = "ficha-agenda";
  const titulo = document.createElement("h2");
  titulo.textContent = tituloActividad(actividad);
  ficha.append(titulo);
  const detalles = detallesActividad(actividad);
  if (detalles.length) {
    const planificacion = document.createElement("div");
    planificacion.className = "tarjeta-lote";
    planificacion.append(crearDatosAgenda(detalles));
    ficha.append(planificacion);
  }

  const devolucion = document.createElement("section");
  devolucion.className = "tarjeta-lote";
  const tituloDevolucion = document.createElement("h3");
  tituloDevolucion.textContent = "Devolución";
  const estiloCumplio = { "Sí": "estado-si", "No": "estado-no" }[actividad.cumplio];
  const datosDevolucion = crearDatosAgenda([
    ["Cumplió", actividad.cumplio || "Sin indicar", estiloCumplio],
    ["Agenda", formatearFechaAgenda(actividad.fecha), "fecha-devolucion"],
    ["Observación", actividad.observaciones]
  ]);
  const actualizar = document.createElement("button");
  actualizar.type = "button";
  actualizar.className = "actualizar-agenda";
  actualizar.textContent = "Actualizar estado";
  actualizar.addEventListener("click", () => abrirEditor(actividad));
  devolucion.append(tituloDevolucion, datosDevolucion, actualizar);
  ficha.append(devolucion);
  return ficha;
}

function mostrarEstado(mensaje) {
  estado.textContent = mensaje;
  estado.hidden = !mensaje;
}

async function mostrarRegistros() {
  if (guardandoEstado) return;
  const revision = ++revisionConsulta;
  registros.replaceChildren();
  mostrarEstado("");
  const vencidas = filtroVencidas.checked;
  if (filtroDelDia.checked) {
    calendario.value = fechaLocalDeHoy();
    mostrarFecha();
  }
  const fecha = vencidas ? "" : calendario.value;
  if (!fecha && !vencidas) {
    if (loader.open) loader.close();
    if (fechaVisible.validity.customError) mostrarEstado(fechaVisible.validationMessage);
    return;
  }
  textoLoader.textContent = "Cargando registros…";
  if (!loader.open) loader.showModal();
  try {
    const respuesta = await promoApi.consultarAgenda(fecha, vencidas);
    if (revision !== revisionConsulta) return;
    if (respuesta.error === "authentication_required") {
      window.location.replace("index.html");
      return;
    }
    if (!Array.isArray(respuesta.registros)) throw new Error("Agenda no disponible");
    const fichas = respuesta.registros.map(crearFicha);
    registros.replaceChildren(...fichas);
    mostrarEstado(fichas.length ? "" : "Sin registros.");
  } catch {
    if (revision === revisionConsulta) mostrarEstado("No se pudieron consultar los registros en Google Sheets.");
  } finally {
    if (revision === revisionConsulta) loader.close();
  }
}

async function iniciarAgenda() {
  const perfil = await promoApi.contexto();
  if (perfil.error === "authentication_required") {
    loader.close();
    window.location.replace("index.html");
    return;
  }
  if (!perfil.vendedor || !perfil.supervisor) throw new Error("Perfil no disponible");

  consultaActiva = true;
  const nombre = document.getElementById("nombre-usuario");
  nombre.textContent = perfil.vendedor;
  nombre.hidden = false;
  calendario.value = fechaLocalDeHoy();
  mostrarFecha();
  filtro.hidden = false;
  await mostrarRegistros();
}

window.addEventListener("pageshow", event => {
  if (event.persisted && consultaActiva) mostrarRegistros();
});

if (new URLSearchParams(window.location.search).get("modo") === "consulta") {
  document.title = "Consulta";
  document.getElementById("titulo-agenda").textContent = "Consulta";
  document.getElementById("opciones-agenda").hidden = true;
  filtro.closest("main").classList.add("modo-consulta");
  loader.showModal();
  iniciarAgenda().catch(() => {
    mostrarEstado("No se pudo cargar la agenda. Volvé a intentar.");
    loader.close();
  });
}
