(async () => {
  const footerHost = document.querySelector(".dashboard-content, .login-page");
  if (footerHost) {
    const footer = document.createElement("footer");
    footer.className = "app-footer";
    const copyright = document.createElement("span");
    copyright.textContent = `© ${new Date().getFullYear()} eOhm instalacije. Sva prava pridržana.`;
    const credit = document.createElement("span");
    credit.textContent = "Developed by Nenad Kežić";
    footer.append(copyright, credit);
    footerHost.append(footer);
  }
  if (document.body.classList.contains("auth-page")) return;

  // Bootstrap must be able to focus the modal for its Escape handler to receive keyboard events.
  document.querySelectorAll(".modal:not([tabindex])").forEach((modal) => modal.setAttribute("tabindex", "-1"));

  const descriptions = {
    dashboard: "Pratite interne prihode i troškove, otvorene poslove, aktivnosti i rokove. Kliknite karticu za detaljniji pregled.",
    clients: "Unosite i uređujete podatke o klijentima te pregledavate njihovu povijest ponuda, naloga, računa i projekata.",
    offers: "Izrađujete ponude, dodajete stavke i pratite njihov status. Prihvaćenu ponudu možete pretvoriti u radni nalog.",
    "work-orders": "Planirate poslove i pratite radnike, rokove, sate i utrošeni materijal. Nalog možete preuzeti kao PDF.",
    services: "Uređujete cjenik usluga i cijene koje možete koristiti pri izradi ponuda.",
    projects: "Pratite projekte, klijente, rokove i internu procjenu prihoda, troškova i rezultata.",
    invoices: "Pripremate račune, pratite njihove statuse i evidentirate uplate.",
    materials: "Unosite materijal i pratite stanje skladišta te ulaze i izlaze zaliha.",
    suppliers: "Spremate podatke o dobavljačima i pregledavate povezanu nabavu.",
    expenses: "Evidentirate poslovne troškove i pripadajuće priloge radi praćenja rashoda.",
    equipment: "Pratite alat i opremu, njihovo stanje, lokaciju, jamstvo i servis.",
    documents: "Prenosite i pregledavate poslovne dokumente i druge povezane datoteke.",
    reports: "Pregledavate interne poslovne pokazatelje za odabrano razdoblje te ih izvozite u CSV ili PDF.",
    calculator: "Procjenjujete troškove, prihod, zaradu i maržu planiranog posla.",
    settings: "Uređujete podatke obrta i korisničke račune.",
    help: "Administratorski vodič kroz svaku stranicu, gumb i polje aplikacije.",
  };
  const description = descriptions[document.body.dataset.page];

  async function loadFragment(selector, url) {
    const host = document.querySelector(selector);
    if (!host) return;
    const response = await fetch(url);
    host.innerHTML = await response.text();
  }

  await loadFragment("[data-sidebar]", "/components/sidebar.html");
  await loadFragment("[data-navbar]", "/components/navbar.html");

  const title = document.body.dataset.title;
  const pageTitle = document.querySelector("#page-title");
  if (title) pageTitle?.replaceChildren(document.createTextNode(title));
  if (description && pageTitle) {
    const info = document.createElement("span");
    info.className = "page-intro";
    const button = document.createElement("button");
    button.className = "page-intro-button";
    button.type = "button";
    button.setAttribute("aria-label", "Više informacija o stranici");
    button.setAttribute("aria-describedby", "page-description");
    button.addEventListener("click", () => button.focus());
    button.addEventListener("keydown", (event) => {
      if (event.key === "Escape") button.blur();
    });
    const icon = document.createElement("i");
    icon.className = "bi bi-info-circle";
    icon.setAttribute("aria-hidden", "true");
    button.append(icon);
    const text = document.createElement("span");
    text.id = "page-description";
    text.className = "page-intro-text";
    text.setAttribute("role", "tooltip");
    text.textContent = description;
    info.append(button, text);
    pageTitle.after(info);
  }

  const page = document.body.dataset.page;
  if (page) {
    const activeLink = document.querySelector(`[data-sidebar] [data-page="${page}"]`);
    activeLink?.classList.add("active");
    activeLink?.setAttribute("aria-current", "page");
  }

  const menuButton = document.querySelector("#mobile-menu");
  const sidebar = document.querySelector(".sidebar");
  const closeMenuButton = document.querySelector(".sidebar-close");
  function setMenuOpen(open) {
    sidebar?.classList.toggle("open", open);
    menuButton?.setAttribute("aria-expanded", String(open));
    menuButton?.setAttribute("aria-label", open ? "Zatvori izbornik" : "Otvori izbornik");
  }
  menuButton?.addEventListener("click", () => {
    const open = !sidebar?.classList.contains("open");
    setMenuOpen(open);
    if (open) closeMenuButton?.focus();
  });
  closeMenuButton?.addEventListener("click", () => {
    setMenuOpen(false);
    menuButton?.focus();
  });
  document.addEventListener("click", (event) => {
    if (sidebar?.classList.contains("open") && !sidebar.contains(event.target) && !menuButton?.contains(event.target)) {
      setMenuOpen(false);
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && sidebar?.classList.contains("open")) {
      setMenuOpen(false);
      menuButton?.focus();
    }
  });

  try {
    const status = await ErpApi.get("/api/auth/status");
    if (status.authenticated) {
      window.currentUser = status.user;
      document.querySelector("#current-user").textContent = status.user.name;
      document.querySelectorAll("[data-roles]").forEach((item) => {
        const roles = item.dataset.roles.split(",");
        if (!roles.includes(status.user.role)) item.hidden = true;
      });
      window.dispatchEvent(new CustomEvent("erp:auth", { detail: status.user }));
      const managerPages = ["dashboard", "offers", "invoices", "expenses", "reports", "calculator", "settings"];
      if (status.user.role === "radnik" && managerPages.includes(page)) {
        window.location.href = "/radni-nalozi";
        return;
      }
    } else if (!document.body.classList.contains("auth-page")) {
      window.location.href = "/";
    }
  } catch {
    if (!document.body.classList.contains("auth-page")) window.location.href = "/";
  }

  document.querySelector("#logout-button")?.addEventListener("click", async () => {
    await ErpApi.post("/api/auth/logout", {});
    window.location.href = "/";
  });
})();
