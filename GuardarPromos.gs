const PLANILLA_PROMOS = '14-2Ckyvn9vVv-NCQzeSb7as-j33Ttk2CfpbgQUHZWh0';
const PESTANA_PROMOS = 'Seguimiento';
const PLANILLA_PLANIFICACION = '1ICQXuGuZ8x4AQ-Zb7bZBxKIja3cFE0R4pA_Ajghdh4s';
const PESTANA_PLANIFICACION = 'Planificacion';
const PLANILLA_REFERIDOS = '1azVqPQLNTlsn0nUFya7MzZxhqyKJZ3ueFr3uPcoAlaQ';
const PESTANA_REFERIDOS = 'Referidos';
const COLUMNAS_PLANIFICACION = [
  'Fecha y hora', 'Mes', 'Caminante', 'Supervisor', 'Zona', 'Código PSR',
  'Nombre PSR', 'Ítems a trabajar', 'Acción a realizar', 'ID de carga'
];
const COLUMNAS_ESTADO_PLANIFICACION = ['Cumplió', 'Observaciones', 'Agenda', 'Fecha de modificación'];
const COLUMNAS_PROSPECTO = ['Tipo de registro', 'Nombre y apellido', 'Nombre de fantasía', 'Domicilio', 'Teléfono', 'Email'];
const ENCABEZADO_MODIFICADO_POR = 'Modificado por';
const COLUMNA_MODIFICADO_POR = COLUMNAS_PLANIFICACION.length + COLUMNAS_ESTADO_PLANIFICACION.length + COLUMNAS_PROSPECTO.length + 1;
const COLUMNA_CLAVE_CARGA = COLUMNA_MODIFICADO_POR + 1;
const CONTADOR_CARGAS_PLANIFICACION = 'ultimo_id_carga_planificacion';
const ITEMS_PLANIFICACION = ['ICB', 'VCF', 'Compra', 'Claro Pay', 'Referidos', 'Inactivo'];
const ZONA_HORARIA_PROMOS = 'America/Argentina/Buenos_Aires';
const OPCIONES_PROMO = ['$5.000', 'Carga $5.000 y llevate $9.000'];
const MAX_OBSERVACIONES = 500;
const VIGENCIA_SESION = 8 * 60 * 60 * 1000;
const VENTANA_INTENTOS = 15 * 60 * 1000;

function doPost(evento) {
  const responder = datos => ContentService.createTextOutput(JSON.stringify(datos))
    .setMimeType(ContentService.MimeType.JSON);

  try {
    const cuerpo = evento?.postData?.contents;
    if (!cuerpo || cuerpo.length > 4096) return responder({ error: 'invalid_request' });
    const { accion, usuario, clave, token, carga, lote, fecha, codigoPSR, vencidas = false } = JSON.parse(cuerpo);
    const propiedades = PropertiesService.getScriptProperties();
    if (accion === 'login') return responder(iniciarSesion(propiedades, usuario, clave));

    const claveSesion = typeof token === 'string' && /^[a-f0-9]{64}$/.test(token)
      ? 'sesion:' + huella(token)
      : null;
    const sesion = claveSesion && JSON.parse(propiedades.getProperty(claveSesion));
    if (!sesion || sesion.vence <= Date.now()) return responder({ error: 'authentication_required' });

    if (accion === 'sesion') return responder({ ok: true });
    if (accion === 'logout') {
      propiedades.deleteProperty(claveSesion);
      return responder({ ok: true });
    }
    const { vendedor, supervisor } = sesion;
    if (accion === 'consultar_referidos') return responder(consultarReferidos(vendedor));
    if (accion === 'contexto') return responder({ vendedor, supervisor, psr: buscarPSR(propiedades, vendedor) });
    if (accion === 'contar_lotes') return responder({ cantidad: contarLotes(vendedor) });
    if (accion === 'contar_promociones_exitosas') {
      return responder({ cantidad: contarPromocionesExitosas(vendedor) });
    }
    if (accion === 'buscar_lotes') return responder(buscarLotes(vendedor, lote, fecha, codigoPSR));
    if (accion === 'buscar_lotes_exitosos') return responder(buscarLotes(vendedor, '', '', '', true));
    if (accion === 'consultar_lote') {
      if (!loteValido(lote)) return responder({ error: 'invalid_lot' });
      const hoja = SpreadsheetApp.openById(PLANILLA_PROMOS).getSheetByName(PESTANA_PROMOS);
      return responder({ duplicado: loteCargado(hoja, hoja.getLastRow(), lote) });
    }
    if (accion === 'guardar_planificacion') {
      if (!planificacionValida(carga)) return responder({ error: 'invalid_record' });
      const psr = buscarPSR(propiedades, vendedor).reverse().find(opcion =>
        opcion.zona === carga.zona && opcion.codigo === carga.codigoPSR);
      if (!psr) return responder({ error: 'invalid_psr' });
      return responder(guardarPlanificacion(carga, sesion, psr));
    }
    if (accion === 'guardar_prospecto') {
      if (!prospectoValido(carga)) return responder({ error: 'invalid_record' });
      return responder(guardarPlanificacion({ ...carga, items: [], accion: '' }, sesion, {}));
    }
    if (accion === 'consultar_agenda') {
      if (typeof vencidas !== 'boolean' || (!(vencidas && fecha === '') && !fechaPlanificacionValida(fecha))) {
        return responder({ error: 'invalid_record' });
      }
      return responder(consultarAgenda(fecha, vendedor, vencidas));
    }
    if (accion === 'actualizar_estado_planificacion') {
      if (!estadoPlanificacionValido(carga)) return responder({ error: 'invalid_record' });
      return responder(actualizarEstadoPlanificacion(carga, sesion));
    }
    if (accion !== 'guardar' || !cargaValida(carga, true)) return responder({ error: 'invalid_record' });

    const psr = buscarPSR(propiedades, vendedor).reverse()
      .find(opcion => opcion.zona === carga.zona && opcion.codigo === carga.codigoPSR);
    if (!psr) return responder({ error: 'invalid_psr' });
    const registro = { ...carga, vendedor, supervisor, nombrePSR: psr.nombre };
    return responder(guardarRegistro(registro));
  } catch {
    return responder({ error: 'request_failed' });
  }
}

function consultarReferidos(vendedor) {
  const hoja = SpreadsheetApp.openById(PLANILLA_REFERIDOS).getSheetByName(PESTANA_REFERIDOS);
  if (!hoja) return { error: 'invalid_sheet' };
  const [encabezados, ...filas] = hoja.getDataRange().getDisplayValues();
  const columnas = encabezados.map(normalizarNombre);
  const indices = ['caminante', 'codigo', 'pos', 'fecha', 'nombre', 'estado', 'estado nuevo', 'observaciones']
    .map(columna => columnas.indexOf(columna));
  if (indices.includes(-1)) return { error: 'invalid_headers' };

  const caminante = normalizarNombre(vendedor);
  const referidos = [];
  for (const fila of filas) {
    const [titular, codigo, pos, fecha, nombre, estadoAnterior, estado, observaciones] = indices.map(indice => fila[indice].trim());
    if (!caminante || normalizarNombre(titular) !== caminante || normalizarNombre(estadoAnterior) === 'venta') continue;
    const psr = [codigo, pos].filter(Boolean).join(' - ');
    referidos.push({ psr, fecha, nombre, estado, observaciones });
  }
  return { caminante: vendedor, referidos };
}

function claveCargaValida(id) {
  return typeof id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
}

function idNumericoPlanificacion(id) {
  return Number.isSafeInteger(id) && id > 0;
}

function idPlanificacionValido(id) {
  return idNumericoPlanificacion(id) || claveCargaValida(id);
}

function planificacionValida(carga) {
  return carga && claveCargaValida(carga.id)
    && [carga.zona, carga.codigoPSR].every(valor => typeof valor === 'string' && valor.trim() && valor.length <= 200)
    && Array.isArray(carga.items) && carga.items.length > 0 && carga.items.length <= ITEMS_PLANIFICACION.length
    && new Set(carga.items).size === carga.items.length && carga.items.every(item => ITEMS_PLANIFICACION.includes(item))
    && typeof carga.accion === 'string' && carga.accion.length <= 500
    && (carga.fechaAgenda === undefined ? Boolean(carga.accion.trim())
      : carga.items.length === 1 && fechaPlanificacionValida(carga.fechaAgenda));
}

function fechaPlanificacionValida(valor) {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const fecha = new Date(valor + 'T00:00:00Z');
  return !isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}

function prospectoValido(carga) {
  const prospecto = carga?.prospecto;
  return prospecto && claveCargaValida(carga.id) && fechaPlanificacionValida(carga.fechaAgenda)
    && ['nombre', 'fantasia', 'domicilio', 'telefono', 'email'].every(campo =>
      typeof prospecto[campo] === 'string' && prospecto[campo].length <= 200)
    && Boolean(prospecto.nombre.trim())
    && /^[0-9]*$/.test(prospecto.telefono)
    && typeof carga.observaciones === 'string' && carga.observaciones.length <= MAX_OBSERVACIONES;
}

function estadoPlanificacionValido(carga) {
  if (!carga || !idPlanificacionValido(carga.id) || !['Sí', 'No', ''].includes(carga.cumplio)
    || typeof carga.observaciones !== 'string' || carga.observaciones.length > MAX_OBSERVACIONES) return false;
  if (carga.cumplio !== 'No') return carga.fechaAgenda === '';
  return fechaPlanificacionValida(carga.fechaAgenda);
}

function prepararEncabezadosPlanificacion(hoja, ultimaFila) {
  const adicionales = [...COLUMNAS_ESTADO_PLANIFICACION, ...COLUMNAS_PROSPECTO, ENCABEZADO_MODIFICADO_POR, 'Clave de solicitud'];
  const columnas = [...COLUMNAS_PLANIFICACION, ...adicionales];
  if (hoja.getMaxColumns() < columnas.length) {
    hoja.insertColumnsAfter(hoja.getMaxColumns(), columnas.length - hoja.getMaxColumns());
  }
  const encabezado = hoja.getRange(1, 1, 1, columnas.length);
  if (ultimaFila === 0) {
    encabezado.setValues([columnas]).setFontWeight('bold');
    hoja.setFrozenRows(1);
    return true;
  }

  const [actual] = encabezado.getValues();
  const ancho = COLUMNAS_PLANIFICACION.length;
  if (COLUMNAS_PLANIFICACION.some((nombre, indice) => actual[indice] !== nombre)) return false;
  const estado = actual.slice(ancho);
  if (estado.some((valor, indice) => valor !== '' && valor !== adicionales[indice])) return false;
  if (estado.some(valor => valor === '')) {
    hoja.getRange(1, ancho + 1, 1, adicionales.length).setValues([adicionales]).setFontWeight('bold');
  }
  return true;
}

function textoSeguroPlanificacion(valor = '') {
  return /^[=+\-@']/.test(valor) ? "'" + valor : valor;
}

function consultarAgenda(fecha, vendedor, vencidas = false) {
  const hoja = SpreadsheetApp.openById(PLANILLA_PLANIFICACION).getSheetByName(PESTANA_PLANIFICACION);
  if (!hoja) return { error: 'invalid_sheet' };
  const ultimaFila = hoja.getLastRow();
  if (ultimaFila < 2) return { registros: [] };
  const ancho = Math.min(hoja.getMaxColumns(), COLUMNAS_PLANIFICACION.length + COLUMNAS_ESTADO_PLANIFICACION.length + COLUMNAS_PROSPECTO.length);
  const [encabezados, ...filas] = hoja.getRange(1, 1, ultimaFila, ancho).getValues();
  if (COLUMNAS_PLANIFICACION.some((nombre, indice) => encabezados[indice] !== nombre)) return { error: 'invalid_headers' };
  const porVendedor = normalizarNombre(vendedor);
  const registros = [];
  for (const [carga, , titular, , zona, codigo, nombrePSR, items, accion, id, cumplio = '', observaciones = '',
    agenda = '', , tipo = '', nombre = '', fantasia = '', domicilio = '', telefono = '', email = ''] of filas) {
    if (normalizarNombre(titular) !== porVendedor || !idPlanificacionValido(id)) continue;
    if (vencidas && cumplio !== 'No') continue;
    const fechaRegistro = fechaRegistroLote(agenda) || fechaRegistroLote(carga);
    if (!fechaRegistro || (fecha && fechaRegistro !== fecha)) continue;
    const registro = {
      id, fecha: fechaRegistro, zona, psr: nombrePSR ? codigo + ' - ' + nombrePSR : String(codigo),
      items: items ? String(items).split(',').map(item => item.trim()) : [],
      accion, cumplio, observaciones, tipo
    };
    if (tipo === 'prospecto') registro.prospecto = { nombre, fantasia, domicilio, telefono: String(telefono), email };
    registros.push(registro);
  }
  return { registros };
}

function buscarFilaPorClave(hoja, ultimaFila, columna, clave) {
  return ultimaFila > 1 && hoja.getRange(2, columna, ultimaFila - 1, 1)
    .createTextFinder(clave).matchEntireCell(true).findNext();
}

function guardarPlanificacion(carga, perfil, psr) {
  const bloqueo = LockService.getScriptLock();
  bloqueo.waitLock(10000);
  try {
    const hoja = SpreadsheetApp.openById(PLANILLA_PLANIFICACION).getSheetByName(PESTANA_PLANIFICACION);
    if (!hoja) return { error: 'invalid_sheet' };
    const ancho = COLUMNAS_PLANIFICACION.length;
    const ultimaFila = hoja.getLastRow();
    if (!prepararEncabezadosPlanificacion(hoja, ultimaFila)) return { error: 'invalid_headers' };
    const repetida = buscarFilaPorClave(hoja, ultimaFila, COLUMNA_CLAVE_CARGA, carga.id)
      || buscarFilaPorClave(hoja, ultimaFila, ancho, carga.id);
    if (repetida) {
      const [[fecha, , vendedor]] = hoja.getRange(repetida.getRow(), 1, 1, 3).getValues();
      if (normalizarNombre(vendedor) !== normalizarNombre(perfil.vendedor)) return { error: 'invalid_record' };
      const agenda = carga.fechaAgenda ? hoja.getRange(repetida.getRow(), ancho + 3).getValue() : '';
      return { id: carga.id, fecha: fechaRegistroLote(agenda) || carga.fechaAgenda || fechaRegistroLote(fecha) };
    }

    const ahora = new Date();
    const diaCarga = fechaRegistroLote(ahora);
    if (carga.fechaAgenda && carga.fechaAgenda < diaCarga) return { error: 'past_date' };
    const propiedades = PropertiesService.getScriptProperties();
    const contador = Number(propiedades.getProperty(CONTADOR_CARGAS_PLANIFICACION));
    let ultimoId = idNumericoPlanificacion(contador) ? contador : 0;
    if (ultimaFila > 1) {
      for (const [id] of hoja.getRange(2, ancho, ultimaFila - 1, 1).getValues()) {
        if (idNumericoPlanificacion(id) && id > ultimoId) ultimoId = id;
      }
    }
    const idCarga = ultimoId + 1;
    if (!idNumericoPlanificacion(idCarga)) return { error: 'request_failed' };

    const nroFila = Math.max(ultimaFila, 1) + 1;
    if (nroFila > hoja.getMaxRows()) hoja.insertRowsAfter(hoja.getMaxRows(), 1);
    // Solo la fórmula de Mes se interpreta como fórmula; el resto son datos.
    const textos = [perfil.vendedor, perfil.supervisor, psr.zona, psr.codigo, psr.nombre,
      carga.items.join(', '), carga.accion.trim()].map(textoSeguroPlanificacion);
    hoja.getRange(nroFila, 1).setNumberFormat('dd/MM/yyyy HH:mm:ss');
    hoja.getRange(nroFila, 6).setNumberFormat('@');
    hoja.getRange(nroFila, ancho).setNumberFormat('0');
    const fila = [ahora, '=TEXT(A' + nroFila + ',"mmmm")', ...textos, idCarga];
    if (carga.fechaAgenda) {
      const fecha = Utilities.parseDate(carga.fechaAgenda, ZONA_HORARIA_PROMOS, 'yyyy-MM-dd');
      hoja.getRange(nroFila, ancho + 3).setNumberFormat('dd/MM/yyyy');
      const prospecto = carga.prospecto;
      fila.push('', textoSeguroPlanificacion(carga.observaciones), fecha, '', prospecto ? 'prospecto' : 'tarea');
      if (prospecto) {
        hoja.getRange(nroFila, ancho + 9).setNumberFormat('@');
        fila.push(...[prospecto.nombre, prospecto.fantasia, prospecto.domicilio, prospecto.telefono, prospecto.email]
          .map(textoSeguroPlanificacion));
      }
    }
    // La clave de solicitud evita duplicados si se reintenta el mismo guardado.
    fila.push(...Array(COLUMNA_CLAVE_CARGA - 1 - fila.length).fill(''), carga.id);
    hoja.getRange(nroFila, 1, 1, fila.length).setValues([fila]);
    SpreadsheetApp.flush();
    propiedades.setProperty(CONTADOR_CARGAS_PLANIFICACION, String(idCarga));
    return { id: carga.id, fecha: carga.fechaAgenda || diaCarga };
  } finally {
    bloqueo.releaseLock();
  }
}

function actualizarEstadoPlanificacion(carga, perfil) {
  const bloqueo = LockService.getScriptLock();
  bloqueo.waitLock(10000);
  try {
    const hoja = SpreadsheetApp.openById(PLANILLA_PLANIFICACION).getSheetByName(PESTANA_PLANIFICACION);
    if (!hoja) return { error: 'invalid_sheet' };
    const ultimaFila = hoja.getLastRow();
    if (ultimaFila < 2) return { error: 'record_not_found' };
    const ids = hoja.getRange(2, COLUMNAS_PLANIFICACION.length, ultimaFila - 1, 1).getValues();
    const indice = ids.findIndex(([id]) => id === carga.id);
    if (indice < 0) return { error: 'record_not_found' };
    const nroFila = indice + 2;
    const [[fechaCarga, , vendedor]] = hoja.getRange(nroFila, 1, 1, 3).getValues();
    if (normalizarNombre(vendedor) !== normalizarNombre(perfil.vendedor)) return { error: 'record_not_found' };
    if (!prepararEncabezadosPlanificacion(hoja, ultimaFila)) return { error: 'invalid_headers' };

    const inicio = COLUMNAS_PLANIFICACION.length + 1;
    const rango = hoja.getRange(nroFila, inicio, 1, COLUMNAS_ESTADO_PLANIFICACION.length);
    const [[cumplio, observaciones, agenda, modificada]] = rango.getValues();
    const responsable = hoja.getRange(nroFila, COLUMNA_MODIFICADO_POR);
    const texto = carga.observaciones.trim();
    const fecha = carga.fechaAgenda || fechaRegistroLote(agenda) || fechaRegistroLote(fechaCarga);
    if (modificada instanceof Date && cumplio === carga.cumplio
      && observaciones === texto && (!carga.fechaAgenda || fechaRegistroLote(agenda) === carga.fechaAgenda)
      && responsable.getValue() === perfil.vendedor) {
      return { id: carga.id, fecha, fechaModificacion: modificada.toISOString() };
    }

    const ahora = new Date();
    if (carga.fechaAgenda && carga.fechaAgenda < fechaRegistroLote(ahora)) return { error: 'past_date' };
    const fechaAgendada = carga.fechaAgenda ? Utilities.parseDate(carga.fechaAgenda, ZONA_HORARIA_PROMOS, 'yyyy-MM-dd') : agenda;
    hoja.getRange(nroFila, inicio + 2).setNumberFormat('dd/MM/yyyy');
    hoja.getRange(nroFila, inicio + 3).setNumberFormat('dd/MM/yyyy HH:mm:ss');
    rango.setValues([[carga.cumplio, textoSeguroPlanificacion(texto), fechaAgendada, ahora]]);
    responsable.setValue(textoSeguroPlanificacion(perfil.vendedor));
    SpreadsheetApp.flush();
    return { id: carga.id, fecha, fechaModificacion: ahora.toISOString() };
  } finally {
    bloqueo.releaseLock();
  }
}

function guardarRegistro(carga) {
  if (!cargaValida(carga)) return { error: 'invalid_record' };
  const bloqueo = LockService.getScriptLock();
  bloqueo.waitLock(10000);
  try {
    const hoja = SpreadsheetApp.openById(PLANILLA_PROMOS).getSheetByName(PESTANA_PROMOS);
    const ultimaFila = hoja.getLastRow();
    const [[columnaID, columnaNombre]] = hoja.getRange('I1:J1').getValues();
    if (columnaID !== 'ID de carga' || columnaNombre !== 'Nombre PSR') {
      return { error: 'invalid_headers' };
    }
    const repetida = ultimaFila > 1 && hoja.getRange(2, 9, ultimaFila - 1, 1)
      .createTextFinder(carga.id).matchEntireCell(true).findNext();
    if (!repetida) {
      if (loteCargado(hoja, ultimaFila, carga.lote)) return { error: 'duplicate_lot' };
      if (hoja.getMaxColumns() === 10) hoja.insertColumnsAfter(10, 1);
      const encabezado = hoja.getRange('K1');
      const nombreColumna = encabezado.getValue();
      if (nombreColumna === '') encabezado.setValue('Observaciones');
      else if (nombreColumna !== 'Observaciones') return { error: 'invalid_headers' };

      const fechaRegistro = Utilities.formatDate(new Date(), ZONA_HORARIA_PROMOS, 'yyyy-MM-dd HH:mm:ss');
      const valores = [fechaRegistro, carga.vendedor, carga.supervisor, carga.zona,
        carga.codigoPSR, carga.lote, carga.linea, carga.promo, carga.id, carga.nombrePSR,
        carga.observaciones?.trim() ?? ''];
      const fila = hoja.getRange(ultimaFila + 1, 1, 1, valores.length);
      fila.setNumberFormat('@');
      fila.setValues([valores.map(valor => /^[=+\-@]/.test(valor) ? "'" + valor : valor)]);
      SpreadsheetApp.flush();
    }
    return { id: carga.id };
  } finally {
    bloqueo.releaseLock();
  }
}

function loteValido(lote) {
  return typeof lote === 'string' && /^[A-Z]{3}[0-9]{4}$/.test(lote);
}

function contarLotes(vendedor) {
  const hoja = SpreadsheetApp.openById(PLANILLA_PROMOS).getSheetByName(PESTANA_PROMOS);
  const filas = hoja.getLastRow() - 1;
  if (filas <= 0) return 0;

  const nombreVendedor = normalizarNombre(vendedor);
  const registros = hoja.getRange(2, 2, filas, 5).getDisplayValues(); // Vendedor (B) a lote (F).
  let cantidad = 0;
  for (const [nombre, , , , lote] of registros) {
    if (lote.trim() && normalizarNombre(nombre) === nombreVendedor) cantidad++;
  }
  return cantidad;
}

function contarPromocionesExitosas(vendedor) {
  const hoja = SpreadsheetApp.openById(PLANILLA_PROMOS).getSheetByName(PESTANA_PROMOS);
  const ultimaFila = hoja.getLastRow();
  const registros = hoja.getRange(1, 2, ultimaFila, 15).getDisplayValues(); // Vendedor (B) a resultado (P).
  const [encabezados, ...filas] = registros;
  if (normalizarNombre(encabezados[14]) !== '¿cumplio cargando la promo?') {
    throw new Error('No se encontró el resultado de la promoción en la columna P');
  }

  const nombreVendedor = normalizarNombre(vendedor);
  let cantidad = 0;
  for (const fila of filas) {
    if (normalizarNombre(fila[0]) === nombreVendedor && normalizarNombre(fila[14]) === 'si') cantidad++;
  }
  return cantidad;
}

function loteCargado(hoja, ultimaFila, lote) {
  if (ultimaFila <= 1) return false;
  const coincidencia = hoja.getRange(2, 6, ultimaFila - 1, 1)
    .createTextFinder('^\\s*' + lote + '\\s*$')
    .useRegularExpression(true).matchCase(false).matchEntireCell(true).findNext();
  return Boolean(coincidencia);
}

function fechaRegistroLote(valor) {
  if (valor instanceof Date) return Utilities.formatDate(valor, ZONA_HORARIA_PROMOS, 'yyyy-MM-dd');
  const texto = String(valor).trim();
  const iso = /^([0-9]{4}-[0-9]{2}-[0-9]{2})(?:[ T]|$)/.exec(texto);
  if (iso) return iso[1];

  const local = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:\s|$)/.exec(texto);
  if (!local) return '';
  const [, dia, mes, anio] = local;
  return `${anio}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`;
}

function buscarLotes(vendedor, lote = '', fecha = '', codigoPSR = '', soloExitosas = false) {
  if (typeof lote !== 'string' || typeof fecha !== 'string' || typeof codigoPSR !== 'string') {
    return { error: 'invalid_filters' };
  }
  const codigo = lote.trim().toUpperCase();
  const filtroPSR = codigoPSR.trim();
  if ((!soloExitosas && !codigo && !fecha && !filtroPSR) || (codigo && !loteValido(codigo)) || filtroPSR.length > 200) {
    return { error: 'invalid_filters' };
  }
  if (fecha && !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { error: 'invalid_filters' };

  const hoja = SpreadsheetApp.openById(PLANILLA_PROMOS).getSheetByName(PESTANA_PROMOS);
  const filas = hoja.getLastRow() - 1;
  if (filas <= 0) return { lotes: [], masResultados: false, filtroPSR };

  const nombreVendedor = normalizarNombre(vendedor);
  const registros = hoja.getRange(2, 1, filas, Math.min(16, hoja.getMaxColumns())).getValues();
  const lotes = [];
  const limite = 50;
  for (const registro of registros.reverse()) {
    const [fechaRegistro, nombre, , , psrRegistro, loteRegistro, , promo, , nombrePSR] = registro;
    if (normalizarNombre(nombre) !== nombreVendedor) continue;
    const loteEncontrado = String(loteRegistro).trim().toUpperCase();
    if (!loteEncontrado || (codigo && loteEncontrado !== codigo)) continue;
    const codigoEncontrado = String(psrRegistro ?? '').trim();
    if (filtroPSR && filtroPSR !== codigoEncontrado) continue;
    const estadoPromo = normalizarNombre(registro[15]); // Resultado en la columna P.
    if (soloExitosas && estadoPromo !== 'si') continue;
    const fechaEncontrada = fechaRegistroLote(fechaRegistro);
    if (fecha && fecha !== fechaEncontrada) continue;
    if (!soloExitosas && lotes.length === limite) return { lotes, masResultados: true, filtroPSR };
    lotes.push({
      lote: loteEncontrado,
      codigoPSR: codigoEncontrado,
      nombrePSR: String(nombrePSR ?? '').trim(),
      fecha: fechaEncontrada,
      promo: String(promo ?? '').trim(),
      cumplioPromo: estadoPromo === 'si' ? true : estadoPromo === 'no' ? false : null
    });
  }
  return { lotes, masResultados: false, filtroPSR };
}

function cargaValida(carga, parcial = false) {
  if (!carga || typeof carga !== 'object') return false;
  const observaciones = carga.observaciones ?? '';
  if (typeof observaciones !== 'string' || observaciones.length > MAX_OBSERVACIONES) return false;
  const campos = ['fecha', 'zona', 'codigoPSR', 'lote', 'linea', 'promo', 'id'];
  if (!parcial) campos.push('vendedor', 'supervisor', 'nombrePSR');
  return campos.every(campo => typeof carga[campo] === 'string' && carga[campo].trim() && carga[campo].length <= 200)
    && /^\d{4}-\d{2}-\d{2}$/.test(carga.fecha)
    && loteValido(carga.lote)
    && /^[0-9]{10}$/.test(carga.linea)
    && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(carga.id)
    && OPCIONES_PROMO.includes(carga.promo);
}

function iniciarSesion(propiedades, usuario, clave) {
  if (typeof usuario !== 'string' || usuario.length > 200 || typeof clave !== 'string' || clave.length > 200) {
    return { error: 'invalid_credentials' };
  }
  const usuarioNormalizado = usuario.trim().toUpperCase();
  const bloqueo = LockService.getScriptLock();
  bloqueo.waitLock(10000);
  try {
    const configuracion = propiedades.getProperties();
    if (!configuracion.PROMOS_DATOS_DRIVE_ID) {
      return { error: 'not_configured' };
    }
    const ahora = Date.now();
    if (excedeIntentos(propiedades, configuracion, 'intentos:total', 300, ahora)) {
      return { error: 'too_many_attempts' };
    }
    let cuentas;
    try {
      cuentas = leerDatos(propiedades, 'caminantes.json');
    } catch {
      return { error: 'not_configured' };
    }
    const cuenta = cuentas.find(fila => fila.Usuario?.trim().toUpperCase() === usuarioNormalizado &&
      fila.Clave?.trim() && fila.Caminante?.trim() && fila.Supervisor?.trim());
    const claveIntentos = 'intentos:' + huella(usuarioNormalizado);
    if (cuenta && excedeIntentos(propiedades, configuracion, claveIntentos, 8, ahora)) {
      return { error: 'too_many_attempts' };
    }
    const verificador = huella(cuenta?.Clave ?? Utilities.getUuid());
    const ingresado = huella(clave);
    let diferencia = 0;
    for (let i = 0; i < verificador.length; i++) diferencia |= verificador.charCodeAt(i) ^ ingresado.charCodeAt(i);
    if (!cuenta || diferencia) return { error: 'invalid_credentials' };

    propiedades.deleteProperty(claveIntentos);
    for (const [nombre, valor] of Object.entries(configuracion)) {
      if ((nombre.startsWith('sesion:') || nombre.startsWith('intentos:')) &&
          JSON.parse(valor).vence <= ahora) propiedades.deleteProperty(nombre);
    }
    const token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').toLowerCase();
    propiedades.setProperty('sesion:' + huella(token), JSON.stringify({
      vendedor: cuenta.Caminante.trim(),
      supervisor: cuenta.Supervisor.trim(),
      vence: ahora + VIGENCIA_SESION
    }));
    return { token };
  } finally {
    bloqueo.releaseLock();
  }
}

function excedeIntentos(propiedades, configuracion, nombre, maximo, ahora) {
  const guardado = JSON.parse(configuracion[nombre] ?? 'null');
  const intento = guardado?.vence > ahora ? guardado : { cantidad: 0, vence: ahora + VENTANA_INTENTOS };
  if (intento.cantidad >= maximo) return true;
  intento.cantidad++;
  configuracion[nombre] = JSON.stringify(intento);
  propiedades.setProperty(nombre, configuracion[nombre]);
  return false;
}

function huella(texto) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, texto, Utilities.Charset.UTF_8);
  return Utilities.base64EncodeWebSafe(bytes);
}

function leerDatos(propiedades, nombre) {
  const carpeta = DriveApp.getFolderById(propiedades.getProperty('PROMOS_DATOS_DRIVE_ID'));
  const archivos = carpeta.getFilesByName(nombre);
  if (!archivos.hasNext()) throw new Error('Falta el archivo ' + nombre);
  const archivo = archivos.next();
  if (archivos.hasNext()) throw new Error('Hay más de un archivo llamado ' + nombre);
  const datos = JSON.parse(archivo.getBlob().getDataAsString('UTF-8').replace(/^\uFEFF/, ''));
  if (!Array.isArray(datos)) throw new Error('JSON inválido: ' + nombre);
  return datos;
}

function normalizarNombre(valor) {
  return String(valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

function buscarPSR(propiedades, vendedor) {
  const nombreVendedor = normalizarNombre(vendedor);
  const filas = leerDatos(propiedades, 'psragencia.json');
  const opciones = [];
  for (const fila of filas) {
    if (normalizarNombre(fila.Caminante) !== nombreVendedor) continue;
    const zona = String(fila.Zona ?? '').trim();
    const codigo = String(fila['Codigo PSR'] ?? '').trim();
    if (zona && codigo) opciones.push({ zona, codigo, nombre: String(fila['Nombre PSR'] ?? '').trim() });
  }
  return opciones;
}
