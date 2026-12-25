// Appliquer la préférence avant le premier affichage, sur toutes les pages.
(() => {
  const system = matchMedia("(prefers-color-scheme: dark)");
  let choice;
  try { choice = localStorage.getItem("vg_theme"); } catch {}
  if (!["dark", "light"].includes(choice)) choice = null;

  function apply() {
    const mode = choice || (system.matches ? "dark" : "light");
    document.documentElement.dataset.theme = mode;
    const dark = mode === "dark";
    document.querySelector('meta[name="theme-color"]').content = dark ? "#0e0e12" : "#f3f0e8";
    const toggle = document.getElementById("theme-toggle");
    if (!toggle) return;
    toggle.title = dark ? "Passer au mode clair" : "Passer au mode sombre";
    toggle.setAttribute("aria-label", toggle.title);
  }

  apply();
  system.addEventListener("change", apply);
  window.addEventListener("pageshow", () => {
    try { choice = localStorage.getItem("vg_theme") || choice; } catch {}
    apply();
  });
  document.addEventListener("DOMContentLoaded", () => {
    apply();
    document.getElementById("theme-toggle").addEventListener("click", () => {
      choice = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      try { localStorage.setItem("vg_theme", choice); } catch {}
      apply();
    });
  });
})();
