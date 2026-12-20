(function () {
  const key = "electron-theme";
  let storageError = null;
  let saved = null;
  try {
    saved = localStorage.getItem(key);
  } catch (error) {
    storageError = error;
    console.warn("Nije moguće učitati postavku teme.", error);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-bs-theme", theme);
    document.querySelectorAll("[data-theme-choice]").forEach((button) => {
      const selected = button.dataset.themeChoice === theme;
      button.classList.toggle("active", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  }

  if (saved && !["light", "dark"].includes(saved)) console.warn("Spremljena tema nije valjana.");
  applyTheme(saved === "dark" ? "dark" : "light");

  document.addEventListener("DOMContentLoaded", () => {
    const status = document.querySelector("#theme-status");
    const buttons = document.querySelectorAll("[data-theme-choice]");
    applyTheme(document.documentElement.getAttribute("data-bs-theme"));
    if (storageError && status) status.textContent = "Postavku teme nije moguće učitati u ovom pregledniku.";
    buttons.forEach((button) => button.addEventListener("click", () => {
      const theme = button.dataset.themeChoice;
      if (!["light", "dark"].includes(theme)) {
        if (status) status.textContent = "Odabrana tema nije valjana.";
        return;
      }
      try {
        localStorage.setItem(key, theme);
      } catch (error) {
        console.warn("Nije moguće spremiti postavku teme.", error);
        if (status) status.textContent = "Postavku teme nije moguće spremiti u ovom pregledniku.";
        return;
      }
      applyTheme(theme);
      if (status) status.textContent = "Tema je spremljena u ovom pregledniku.";
    }));
  });

  window.addEventListener("storage", (event) => {
    if (event.key === key && (event.newValue === null || ["light", "dark"].includes(event.newValue))) {
      applyTheme(event.newValue === "dark" ? "dark" : "light");
    }
  });
})();
