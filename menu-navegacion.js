const menuNavegacion = (() => {
  const contenedor = document.querySelector(".container-box") ?? document.querySelector("main");
  const menu = document.createElement("details");
  menu.className = "menu-navegacion";

  const boton = document.createElement("summary");
  boton.setAttribute("aria-label", "Menú principal");
  const icono = document.createElement("span");
  icono.setAttribute("aria-hidden", "true");
  boton.append(icono);

  const enlaces = document.createElement("nav");
  enlaces.setAttribute("aria-label", "Menú principal");
  const paginaActual = window.location.pathname.split("/").pop();
  for (const [texto, ruta] of [
    ["Promoción", "Promocion.html"],
    ["Planificación", "PlanificacionSemanal.html"],
    ["Agenda", "Agenda.html"],
    ["Referidos", "Referidos.html"]
  ]) {
    const enlace = document.createElement("a");
    enlace.href = ruta;
    enlace.textContent = texto;
    if (paginaActual === ruta) enlace.setAttribute("aria-current", "page");
    enlaces.append(enlace);
  }

  function mostrar(visible) {
    menu.hidden = !visible;
    if (!visible) menu.open = false;
  }

  menu.append(boton, enlaces);
  contenedor.classList.add("con-menu-navegacion");
  contenedor.prepend(menu);
  mostrar(promoApi.haySesion());

  document.addEventListener("pointerdown", event => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });
  menu.addEventListener("keydown", event => {
    if (event.key === "Escape" && menu.open) {
      event.preventDefault();
      menu.open = false;
      boton.focus();
    }
  });
  return { mostrar };
})();
