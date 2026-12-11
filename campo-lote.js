function limitarInsercion(campo, patron) {
  campo.addEventListener("beforeinput", event => {
    const texto = event.data ?? event.dataTransfer?.getData("text/plain");
    if (!texto || !event.inputType.startsWith("insert")) return;

    const inicio = campo.value.slice(0, campo.selectionStart);
    const fin = campo.value.slice(campo.selectionEnd);
    if (!patron.test(inicio + texto + fin)) event.preventDefault();
  });
}

function prepararCampoLote(campo) {
  limitarInsercion(campo, /^(?:[a-z]{0,2}|[a-z]{3}[0-9]{0,4})$/i);
  campo.addEventListener("input", () => {
    const codigo = campo.value.toUpperCase();
    if (codigo === campo.value) return;
    const { selectionStart, selectionEnd } = campo;
    campo.value = codigo;
    campo.setSelectionRange(selectionStart, selectionEnd);
  });
}
