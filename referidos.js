const loader = document.getElementById("loader");
const estado = document.getElementById("estado-referidos");
const resultados = document.getElementById("resultados-referidos");
const nombreUsuario = document.getElementById("nombre-usuario");
const estilosDeEstado = new Map([
  ["sin tratar", "sin-tratar"],
  ["no venta", "no-venta"],
  ["seguimiento", "seguimiento"],
  ["evaluando cobertura", "evaluando-cobertura"]
]);

function crearTarjetaReferido({ psr, fecha, nombre, estado: situacion, observaciones }) {
  const tarjeta = document.createElement("li");
  tarjeta.className = "tarjeta-lote tarjeta-referido";
  const datos = document.createElement("dl");
  for (const [etiqueta, valor] of [["Fecha", fecha], ["Estado", situacion], ["PSR", psr],
    ["Nombre", nombre], ["Observaciones", observaciones]]) {
    const campo = document.createElement("div");
    const titulo = document.createElement("dt");
    titulo.textContent = etiqueta;
    const detalle = document.createElement("dd");
    detalle.textContent = valor || "—";
    if (etiqueta === "Estado") {
      const estilo = estilosDeEstado.get(String(valor ?? "").trim().replace(/\s+/g, " ").toLowerCase());
      if (estilo) detalle.classList.add("estado-referido", estilo);
    }
    campo.append(titulo, detalle);
    datos.append(campo);
  }
  tarjeta.append(datos);
  return tarjeta;
}

async function mostrarReferidos() {
  try {
    const respuesta = await promoApi.consultarReferidos();
    if (respuesta.error === "authentication_required") {
      window.location.replace("index.html");
      return;
    }
    if (!Array.isArray(respuesta.referidos)) throw new Error("Referidos no disponibles");
    const vistas = new Set();
    const referidos = respuesta.referidos.filter(({ psr, fecha, nombre, estado, observaciones }) => {
      const estadoNormalizado = String(estado ?? "").trim().toLowerCase();
      if (estadoNormalizado === "venta") return false;
      const nombreNormalizado = String(nombre ?? "").trim().replace(/\s+/g, " ").toLowerCase();
      const clave = JSON.stringify([psr, fecha, nombreNormalizado, estadoNormalizado, observaciones]);
      if (vistas.has(clave)) return false;
      vistas.add(clave);
      return true;
    });
    nombreUsuario.textContent = respuesta.caminante;
    nombreUsuario.hidden = false;
    resultados.replaceChildren(...referidos.map(crearTarjetaReferido));
    if (!referidos.length) {
      estado.textContent = "No tenés referidos asignados.";
      estado.hidden = false;
    }
  } catch {
    estado.textContent = "No se pudieron cargar los referidos desde Google Sheets.";
    estado.hidden = false;
  } finally {
    loader.hidden = true;
  }
}

mostrarReferidos();
