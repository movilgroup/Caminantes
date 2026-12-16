function prepararSelectorPSR(zona, codigoPSR, alSeleccionar = () => {}) {
  const selectorPSR = typeof TomSelect === "function" ? new TomSelect(codigoPSR, {
    create: false,
    sortField: { field: "text", direction: "asc" },
    placeholder: "Buscar por código o nombre de PSR...",
    maxOptions: 500,
    plugins: { clear_button: { title: "Quitar PSR seleccionado" } },
    render: { no_results: () => '<div class="no-results">No se encontraron códigos PSR</div>' }
  }) : null;
  const opcionesPSR = new Map();
  let zonaElegida = "";

  function actualizarCodigos() {
    const opciones = [];
    for (const [id, psr] of opcionesPSR) {
      if (zonaElegida && psr.zona !== zonaElegida) continue;
      opciones.push({ value: id, text: psr.etiqueta });
    }

    if (selectorPSR) {
      selectorPSR.clear(true);
      selectorPSR.clearOptions();
      selectorPSR.setTextboxValue("");
      selectorPSR.addOptions(opciones);
      if (opciones.length) selectorPSR.enable();
      else selectorPSR.disable();
    } else {
      codigoPSR.replaceChildren(
        new Option("Seleccioná un código PSR", ""),
        ...opciones.map(({ value, text }) => new Option(text, value))
      );
      codigoPSR.disabled = opciones.length === 0;
    }
    actualizarSeleccion();
  }

  function actualizarSeleccion() {
    const seleccionado = opcionesPSR.get(codigoPSR.value);
    zona.value = seleccionado?.zona ?? zonaElegida;
    zona.classList.toggle("seleccionado", Boolean(zona.value));
    (selectorPSR?.wrapper ?? codigoPSR).classList.toggle("seleccionado", Boolean(seleccionado));
    alSeleccionar(seleccionado);
  }

  function cargar(registros) {
    const codigosPorZona = new Map();
    for (const { zona: nombreZona, codigo, nombre } of registros) {
      if (!codigosPorZona.has(nombreZona)) codigosPorZona.set(nombreZona, new Map());
      codigosPorZona.get(nombreZona).set(codigo, nombre);
    }

    const zonas = [...codigosPorZona.keys()].sort((a, b) => a.localeCompare(b, "es", { numeric: true }));
    for (const nombreZona of zonas) {
      zona.add(new Option(nombreZona, nombreZona));
      for (const [codigo, nombre] of codigosPorZona.get(nombreZona)) {
        opcionesPSR.set(String(opcionesPSR.size + 1), {
          codigo,
          zona: nombreZona,
          etiqueta: nombre ? `${codigo} - ${nombre}` : codigo
        });
      }
    }
    zona.disabled = zonas.length === 0;
    actualizarCodigos();
    return zonas.length;
  }

  zona.addEventListener("change", () => {
    zonaElegida = zona.value;
    actualizarCodigos();
  });

  codigoPSR.addEventListener("change", actualizarSeleccion);

  return {
    cargar,
    seleccionado: () => opcionesPSR.get(codigoPSR.value),
    restablecer() {
      zonaElegida = "";
      actualizarCodigos();
    },
    bloquear: () => selectorPSR?.lock(),
    desbloquear: () => selectorPSR?.unlock()
  };
}
