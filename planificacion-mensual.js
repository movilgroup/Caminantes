const formulario = document.getElementById("planificacion");
const loader = document.getElementById("loader");
const estado = document.getElementById("estado-planificacion");
const estadoGuardado = document.getElementById("estado-guardado");
const cargaExitosa = document.getElementById("carga-exitosa");
const borrar = document.getElementById("borrar-planificacion");
const { zona, codigoPSR, fechaAgendada, accion } = formulario.elements;
const agendar = new URLSearchParams(window.location.search).get("modo") === "agendar";
const tituloPlanificacion = document.getElementById("titulo-planificacion");
const fechaVisible = document.getElementById("fecha-nuevo-registro");
const errorFecha = document.getElementById("error-fecha-agendada");
const tiposRegistro = document.getElementById("tipos-registro-agenda");
const camposPlanificacion = document.getElementById("campos-planificacion");
const detallesPlanificacion = document.getElementById("detalles-planificacion");
const camposFecha = document.getElementById("campos-agendar");
const errorItems = document.getElementById("error-items-planificacion");
const botonesTipo = tiposRegistro.querySelectorAll("button");
const mostrarFechaAgendada = prepararFechaAgenda(fechaVisible, fechaAgendada, () => {
  if (agendar) actualizarTipoRegistro();
  else validarFechaAgendada();
});
const guardar = formulario.querySelector('button[type="submit"]');
const selectorPSR = prepararSelectorPSR(zona, codigoPSR, seleccionado => {
  if (agendar) actualizarTipoRegistro();
  else guardar.disabled = !seleccionado;
});
let cierreAviso;
let tipoRegistro = "";
let planificacionPendiente;

function validarFechaAgendada() {
  fechaAgendada.min = fechaLocalDeHoy();
  const fechaPasada = fechaAgendada.validity.rangeUnderflow;
  errorFecha.hidden = !fechaPasada;
  if (fechaPasada) {
    fechaVisible.setCustomValidity(errorFecha.textContent);
    fechaVisible.classList.remove("seleccionado");
  }
  return Boolean(fechaAgendada.value) && !fechaPasada;
}

function actualizarTipoRegistro() {
  const hayFecha = validarFechaAgendada();
  const enFormulario = hayFecha && Boolean(tipoRegistro);
  const enTarea = enFormulario && tipoRegistro === "tarea";
  const titulo = enFormulario ? (tipoRegistro === "prospecto" ? "Prospecto" : "Tarea") : "Agendar";
  document.title = titulo;
  tituloPlanificacion.textContent = titulo;
  tiposRegistro.hidden = !hayFecha || enFormulario;
  guardar.hidden = !enFormulario;
  guardar.disabled = !enFormulario || (enTarea && !selectorPSR.seleccionado());
  borrar.hidden = !enFormulario;
  camposPlanificacion.hidden = !enTarea;
  camposPlanificacion.disabled = !enTarea;
  estado.hidden = !enTarea || !zona.disabled;
  for (const boton of botonesTipo) {
    const seleccionado = hayFecha && boton.dataset.tipo === tipoRegistro;
    const campos = document.getElementById(boton.getAttribute("aria-controls"));
    boton.setAttribute("aria-pressed", String(seleccionado));
    campos.hidden = !seleccionado;
    campos.disabled = !seleccionado;
  }
}

camposFecha.hidden = false;
camposFecha.disabled = false;
if (agendar) {
  formulario.classList.add("modo-agendar");
  document.getElementById("menu-planificacion").href = "Agenda.html";
  document.getElementById("etiqueta-fecha-agendada").textContent = "Fecha";
  detallesPlanificacion.hidden = true;
  detallesPlanificacion.disabled = true;
  for (const item of detallesPlanificacion.querySelectorAll('input[name="item"]')) {
    formulario.elements.itemTarea.add(new Option(item.value, item.value));
  }
  for (const boton of botonesTipo) {
    boton.addEventListener("click", () => {
      tipoRegistro = boton.dataset.tipo;
      actualizarTipoRegistro();
    });
  }
  guardar.textContent = "Confirmar registro";
  const telefono = formulario.elements.telefonoProspecto;
  telefono.addEventListener("input", () => {
    const soloDigitos = telefono.value.replace(/[^0-9]/g, "");
    if (telefono.value !== soloDigitos) telefono.value = soloDigitos;
  });
  fechaAgendada.addEventListener("focus", actualizarTipoRegistro);
  loader.querySelector(".loader-texto").textContent = "Cargando agenda…";
  actualizarTipoRegistro();
} else {
  detallesPlanificacion.prepend(camposFecha);
  validarFechaAgendada();
  detallesPlanificacion.addEventListener("change", event => {
    if (event.target.name === "item" && event.target.checked) errorItems.hidden = true;
  });
  accion.addEventListener("input", () => accion.setCustomValidity(""));
}

cargaExitosa.addEventListener("close", () => {
  clearTimeout(cierreAviso);
  const primerCampo = agendar ? fechaVisible : zona;
  primerCampo.focus({ preventScroll: true });
});

function limpiarFormulario() {
  formulario.reset();
  mostrarFechaAgendada();
  errorItems.hidden = true;
  accion.setCustomValidity("");
  planificacionPendiente = undefined;
  selectorPSR.restablecer();
  if (agendar) {
    tipoRegistro = "";
    actualizarTipoRegistro();
  } else validarFechaAgendada();
}

borrar.addEventListener("click", () => {
  if (!loader.hidden) return;
  limpiarFormulario();
  const primerCampo = agendar ? fechaVisible : zona;
  primerCampo.focus();
  estadoGuardado.textContent = "";
});

formulario.addEventListener("submit", async event => {
  event.preventDefault();
  if (!loader.hidden) return;
  if (agendar) actualizarTipoRegistro();
  if (!validarFechaAgendada()) {
    fechaVisible.reportValidity();
    return;
  }
  if (agendar && !tipoRegistro) return;
  const datos = new FormData(formulario);
  const itemsPlanificacion = datos.getAll("item");
  if (!agendar) {
    if (!itemsPlanificacion.length) {
      errorItems.hidden = false;
      detallesPlanificacion.querySelector('input[name="item"]').focus();
    }
    accion.setCustomValidity(accion.value.trim() ? "" : "Escribí un comentario sobre la acción a realizar.");
    if (!itemsPlanificacion.length || !accion.reportValidity()) return;
  }
  let cargaPlanificacion;
  const esProspecto = agendar && tipoRegistro === "prospecto";
  if (esProspecto) {
    cargaPlanificacion = {
      fechaAgenda: fechaAgendada.value,
      prospecto: {
        nombre: datos.get("nombreProspecto").trim(),
        fantasia: datos.get("fantasiaProspecto").trim(),
        domicilio: datos.get("domicilioProspecto").trim(),
        telefono: datos.get("telefonoProspecto").trim(),
        email: datos.get("emailProspecto").trim()
      },
      observaciones: datos.get("observacionesProspecto").trim()
    };
  } else {
    const psr = selectorPSR.seleccionado();
    if (!psr || psr.zona !== zona.value) return;
    cargaPlanificacion = {
      zona: psr.zona, codigoPSR: psr.codigo,
      items: agendar ? [datos.get("itemTarea")] : itemsPlanificacion,
      accion: agendar ? "" : datos.get("accion").trim(),
      fechaAgenda: fechaAgendada.value
    };
    if (agendar) cargaPlanificacion.tipo = "tarea";
  }
  estadoGuardado.textContent = "";
  loader.querySelector(".loader-texto").textContent = agendar ? "Agendando registro…" : "Guardando planificación…";
  loader.hidden = false;
  formulario.inert = true;
  try {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const contenido = JSON.stringify(cargaPlanificacion);
    if (planificacionPendiente?.contenido !== contenido) {
      planificacionPendiente = { contenido, id: crypto.randomUUID() };
    }
    const { id } = planificacionPendiente;
    const enviar = esProspecto ? promoApi.guardarProspecto : promoApi.guardarPlanificacion;
    const respuesta = await enviar({ ...cargaPlanificacion, id });
    if (respuesta.error === "authentication_required") {
      window.location.replace("index.html");
      return;
    }
    if (respuesta.error === "past_date") {
      if (agendar) actualizarTipoRegistro();
      else validarFechaAgendada();
      estadoGuardado.textContent = errorFecha.textContent;
      return;
    }
    if (respuesta.id !== id || !/^\d{4}-\d{2}-\d{2}$/.test(respuesta.fecha)) {
      estadoGuardado.textContent = respuesta.error === "invalid_headers"
        ? "Los encabezados de la planilla no coinciden. No se guardó el registro."
        : "No se pudo confirmar el guardado en Google Sheets. Volvé a intentar.";
      return;
    }
  } catch {
    estadoGuardado.textContent = "No se pudo confirmar el guardado en Google Sheets. Volvé a intentar.";
    return;
  } finally {
    loader.hidden = true;
    formulario.inert = false;
  }

  limpiarFormulario();
  window.scrollTo({ top: 0, behavior: "instant" });
  cargaExitosa.showModal();
  cierreAviso = setTimeout(() => cargaExitosa.close(), 5000);
});

async function iniciarPlanificacion() {
  const perfil = await promoApi.contexto();
  if (perfil.error === "authentication_required") {
    window.location.replace("index.html");
    return;
  }
  if (!perfil.vendedor || !perfil.supervisor) throw new Error("Perfil no disponible");
  if (!Array.isArray(perfil.psr)) throw new Error("No se pudieron cargar los PSR");

  const nombre = document.getElementById("nombre-usuario");
  nombre.textContent = perfil.vendedor;
  nombre.hidden = false;
  if (!selectorPSR.cargar(perfil.psr)) {
    estado.hidden = agendar;
    estado.textContent = "No tenés zonas con códigos PSR asignados.";
  }
  formulario.hidden = false;
  borrar.disabled = false;
}

iniciarPlanificacion().catch(() => {
  estado.hidden = false;
  estado.textContent = agendar ? "No se pudo cargar la agenda. Volvé a intentar." : "No se pudieron cargar tus zonas y códigos PSR. Volvé a intentar.";
}).finally(() => {
  loader.hidden = true;
});
