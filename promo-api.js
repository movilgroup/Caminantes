const promoApi = (() => {
  const destino = "https://script.google.com/macros/s/AKfycbxs-F4_El2zNu6Cqwgb0mDKVJVRAYc766TGogqfiqnYJP4e_--HR10xM7AsDyXqVFXo/exec";
  const claveSesion = "caminantes.promo.sesion";
  const formatoCantidad = new Intl.NumberFormat("es-AR");

  async function enviar(accion, datos = {}) {
    const token = sessionStorage.getItem(claveSesion);
    if (accion !== "login" && !token) return { error: "authentication_required" };

    const respuesta = await fetch(destino, {
      method: "POST",
      // Una solicitud simple permite que Google Apps Script reciba el POST sin preflight.
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      credentials: "omit",
      body: JSON.stringify({ accion, token, ...datos }),
      signal: AbortSignal.timeout(25000)
    });
    if (!respuesta.ok) throw new Error("Apps Script no respondió correctamente");
    const resultado = await respuesta.json();
    if (resultado.error === "authentication_required") {
      if (sessionStorage.getItem(claveSesion) === token) sessionStorage.removeItem(claveSesion);
    }
    return resultado;
  }

  return {
    haySesion: () => Boolean(sessionStorage.getItem(claveSesion)),
    async ingresar(usuario, clave) {
      const resultado = await enviar("login", { usuario, clave });
      if (resultado.token) sessionStorage.setItem(claveSesion, resultado.token);
      return resultado;
    },
    verificar: () => enviar("sesion"),
    contexto: () => enviar("contexto"),
    contarLotes: () => enviar("contar_lotes"),
    contarPromocionesExitosas: () => enviar("contar_promociones_exitosas"),
    formatearCantidad(respuesta) {
      const cantidad = respuesta?.cantidad;
      return Number.isSafeInteger(cantidad) && cantidad >= 0 ? formatoCantidad.format(cantidad) : "No disponible";
    },
    consultarLote: lote => enviar("consultar_lote", { lote }),
    buscarLotes: (lote, fecha, codigoPSR) => enviar("buscar_lotes", { lote, fecha, codigoPSR }),
    buscarLotesExitosos: () => enviar("buscar_lotes_exitosos"),
    guardar: carga => enviar("guardar", { carga }),
    async salir() {
      const token = sessionStorage.getItem(claveSesion);
      try {
        const resultado = await enviar("logout");
        return resultado.ok || resultado.error === "authentication_required";
      } finally {
        if (sessionStorage.getItem(claveSesion) === token) sessionStorage.removeItem(claveSesion);
      }
    }
  };
})();
