/* Partage le choix de thème de la page d'accueil avec le guide. */
(function () {
  var theme = null;
  try {
    theme = localStorage.getItem("vg_theme");
  } catch (e) {}
  if (theme !== "light" && theme !== "dark") {
    theme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  document.documentElement.dataset.theme = theme;
})();
