try {
  for (const clave of Object.keys(localStorage)) {
    if (clave.startsWith("caminantes.planificacion.")) localStorage.removeItem(clave);
  }
} catch {
  // Si el navegador bloquea el almacenamiento, la agenda en Sheets sigue funcionando.
}

function fechaLocalDeHoy() {
  const formato = new Intl.DateTimeFormat("en", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  const partes = Object.fromEntries(formato.formatToParts(new Date()).map(({ type, value }) => [type, value]));
  return `${partes.year}-${partes.month}-${partes.day}`;
}

function formatearFechaAgenda(fechaISO) {
  return fechaISO.split("-").reverse().join("/");
}

function tituloActividad(actividad) {
  if (actividad.prospecto) return `Prospecto · ${actividad.prospecto.nombre}`;
  if (actividad.psr) return actividad.psr;
  if (actividad.tipo === "tarea") return "Tarea";
  return "Fecha agendada";
}

function prepararFechaAgenda(campo, calendario, alCambiar = () => {}) {
  function mostrarFecha() {
    campo.value = formatearFechaAgenda(calendario.value);
    campo.setCustomValidity("");
    campo.classList.toggle("seleccionado", Boolean(calendario.value));
  }

  campo.addEventListener("input", () => {
    const texto = campo.value.trim();
    const partes = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto);
    calendario.value = partes ? partes.slice(1).reverse().join("-") : "";
    campo.setCustomValidity(texto && !calendario.value ? "Ingresá una fecha válida en formato dd/mm/aaaa." : "");
    campo.classList.toggle("seleccionado", Boolean(calendario.value));
    alCambiar();
  });

  calendario.addEventListener("change", () => {
    mostrarFecha();
    alCambiar();
  });
  return mostrarFecha;
}
