const nombreUsuario = document.getElementById("nombre-usuario");

async function mostrarNombreUsuario() {
  const perfil = promoApi.haySesion() ? await promoApi.contexto().catch(() => null) : null;
  nombreUsuario.textContent = promoApi.haySesion() ? (perfil?.vendedor ?? "") : "";
  nombreUsuario.hidden = !nombreUsuario.textContent;
}

mostrarNombreUsuario();
window.addEventListener("pageshow", event => {
  if (event.persisted) mostrarNombreUsuario();
});
