(async () => {
  function applyAppName(name) {
    const appName = String(name || "").trim() || "Elektro Pec-Pec";
    window.erpAppName = appName;
    document.querySelectorAll("[data-app-name]").forEach((element) => {
      element.textContent = appName;
    });
    const pageTitle = document.body.dataset.title;
    document.title = document.body.classList.contains("auth-page")
      ? appName
      : `${pageTitle ? `${pageTitle} — ` : ""}${appName}`;
  }

  async function loadAppName() {
    try {
      const response = await fetch("/api/settings/app-name", { credentials: "same-origin" });
      if (!response.ok) return;
      const data = await response.json();
      applyAppName(data.name);
    } catch {
      applyAppName("Elektro Pec-Pec");
    }
  }

  window.applyErpAppName = applyAppName;
  window.loadErpAppName = loadAppName;
  await loadAppName();

  const footerHost = document.querySelector(".dashboard-content, .login-page");
  if (footerHost) {
    const footer = document.createElement("footer");
    footer.className = "app-footer";
    const copyright = document.createElement("span");
    copyright.textContent = `© ${new Date().getFullYear()} ${window.erpAppName || "Elektro Pec-Pec"}. Sva prava pridržana.`;
    const credit = document.createElement("span");
    credit.textContent = "Developed by Nenad Kežić";
    footer.append(copyright, credit);
    footerHost.append(footer);
  }
  if (document.body.classList.contains("auth-page")) return;

  // Bootstrap must be able to focus the modal for its Escape handler to receive keyboard events.
  document.querySelectorAll(".modal:not([tabindex])").forEach((modal) => modal.setAttribute("tabindex", "-1"));

  const descriptions = {
    dashboard: "Brzi pregled cjelokupnog poslovanja. Nadzorna ploča kombinira podatke iz računa, uplata, troškova, ponuda i dobavljača kako bi administrator ili voditelj na jednom mjestu vidio prihode, troškove, aktivnosti i nadolazeće rokove.",
    clients: "Središte kontaktnih i identifikacijskih podataka klijenata. Klijenti se koriste u ponudama i računima, pa se ovdje vodi jedna osnovna evidencija povezanih poslovnih dokumenata.",
    offers: "Izrada poslovne ponude i planiranje posla. Ponuda povezuje klijenta sa stavkama iz cjenika usluga i prati status do prihvaćanja ili odbijanja.",
    services: "Centralna baza ponavljajućih usluga i cijena. Svaka usluga ima kategoriju, jedinicu, cijenu rada i po potrebi cijenu materijala. Cjenik se koristi pri izradi ponuda i računa te ujednačuje opis, cijene i jedinice na poslovnim dokumentima.",
    invoices: "Dokumentiranje naplate i evidentiranje uplata. Račun može nastati iz ponude ili samostalno iz cjenika i ručnih stavki.",
    materials: "Kontrola artikala, zaliha i vrijednosti materijala. Uređuje se nabavna i prodajna cijena i minimalne zalihe; ulazi, izlazi i ispravci mijenjaju količinu.",
    suppliers: "Baza dobavljača i povezana nabavna povijest.",
    expenses: "Evidencija poslovnih rashoda i nabave. Trošak se može dodati s PDF računom i razvrstati po kategoriji. Privatna isplata vlasniku ne ulazi u poslovne troškove.",
    equipment: "Registar alata i tehničke opreme obrta. Evidencija služi praćenju vlasništva, lokacije, modela, serijskih brojeva, jamstva i stanja opreme te nadležnom održavanju.",
    documents: "Središnje spremište poslovnih datoteka. Ovdje se čuvaju ponude, zapisnici, mjerenja i drugi dokumenti koji se klasificiraju po vrsti, preuzimaju i po potrebi arhiviraju ili trajno brišu.",
    reports: "Analiza poslovnih podataka za odabrano razdoblje. Izvještaji kombiniraju prihode iz uplata, troškove, korištene usluge i utrošeni materijal te se mogu pregledati na zaslonu ili izvesti u CSV i PDF.",
    calculator: "Procjena isplativosti pojedinačnog posla prije ponude. Kalkulator kombinira sate, kilometražu, gorivo, materijal, pomoćne troškove i planiranu cijenu te procjenjuje trošak, zaradu, zaradu po satu i maržu.",
    settings: "Poslovna konfiguracija i administracija pristupa. Postavke definiraju podatke obrta, PDV, uvjete plaćanja i standardne tekstove, dok korisnički dio određuje tko se može prijaviti i koje uloge i ovlasti ima.",
    help: "Pomoć kombinira pregled svake dostupne stranice s objašnjenjem pojedinih polja i radnih tokova.",
    accounting: "Pregled obveza otvaranja obrta, poreza, doprinosa, PDV-a, evidencija, dokumentacije i mjesečnih i godišnjih postupaka.",
  };
  const description = descriptions[document.body.dataset.page];
  if (description) {
    const pageContainer = document.querySelector(".dashboard-content > .container-fluid");
    if (pageContainer) {
      const summary = document.createElement("p");
      summary.className = "page-summary";
      summary.textContent = description;
      pageContainer.prepend(summary);
    }
  }

  async function loadFragment(selector, url) {
    const host = document.querySelector(selector);
    if (!host) return;
    const response = await fetch(url);
    host.innerHTML = await response.text();
  }

  await loadFragment("[data-sidebar]", "/components/sidebar.html");
  await loadFragment("[data-navbar]", "/components/navbar.html");

  const sidebarNav = document.querySelector(".sidebar-nav");
  const reorderButton = document.querySelector(".sidebar-reorder-button");
  const reorderResetButton = document.querySelector(".sidebar-reorder-reset");
  const sidebarOrderKey = "erp:sidebar-order";
  const defaultSidebarOrder = sidebarNav
    ? [...sidebarNav.querySelectorAll("a[data-page]")].map((link) => link.dataset.page)
    : [];

  function savedSidebarOrder() {
    try {
      const value = JSON.parse(localStorage.getItem(sidebarOrderKey) || "[]");
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  }

  function applySidebarOrder() {
    if (!sidebarNav) return;
    const links = [...sidebarNav.querySelectorAll("a[data-page]")];
    const order = savedSidebarOrder();
    const byPage = new Map(links.map((link) => [link.dataset.page, link]));
    const ordered = [];
    order.forEach((page) => {
      const link = byPage.get(page);
      if (link) {
        ordered.push(link);
        byPage.delete(page);
      }
    });
    links.forEach((link) => {
      if (byPage.has(link.dataset.page)) ordered.push(link);
    });
    ordered.forEach((link) => sidebarNav.append(link));
  }

  function saveSidebarOrder() {
    if (!sidebarNav) return;
    const order = [...sidebarNav.querySelectorAll("a[data-page]")].map((link) => link.dataset.page);
    localStorage.setItem(sidebarOrderKey, JSON.stringify(order));
  }

  applySidebarOrder();

  if (sidebarNav && reorderButton) {
    let dragging = null;

    function setReorderMode(enabled) {
      sidebarNav.closest(".sidebar")?.classList.toggle("sidebar-reorder-active", enabled);
      reorderButton.setAttribute("aria-pressed", String(enabled));
      if (reorderResetButton) reorderResetButton.hidden = !enabled;
      reorderButton.title = enabled ? "Završi uređivanje redoslijeda" : "Uredi redoslijed izbornika";
      sidebarNav.querySelectorAll("a[data-page]").forEach((link) => {
        link.draggable = enabled;
      });
      if (!enabled) saveSidebarOrder();
    }

    reorderButton.addEventListener("click", () => {
      setReorderMode(reorderButton.getAttribute("aria-pressed") !== "true");
    });

    reorderResetButton?.addEventListener("click", () => {
      localStorage.removeItem(sidebarOrderKey);
      const byPage = new Map([...sidebarNav.querySelectorAll("a[data-page]")].map((link) => [link.dataset.page, link]));
      defaultSidebarOrder.forEach((page) => {
        const link = byPage.get(page);
        if (link) sidebarNav.append(link);
      });
    });

    sidebarNav.addEventListener("dragstart", (event) => {
      const link = event.target.closest("a[data-page]");
      if (!link) return;
      dragging = link;
      link.classList.add("dragging");
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", link.dataset.page);
      }
    });

    sidebarNav.addEventListener("dragover", (event) => {
      if (!dragging) return;
      event.preventDefault();
      const target = event.target.closest("a[data-page]");
      sidebarNav.querySelectorAll(".drag-over").forEach((link) => link.classList.remove("drag-over"));
      if (target && target !== dragging) target.classList.add("drag-over");
    });

    sidebarNav.addEventListener("drop", (event) => {
      event.preventDefault();
      const target = event.target.closest("a[data-page]");
      if (dragging && target && target !== dragging) {
        const rect = target.getBoundingClientRect();
        const after = event.clientY > rect.top + rect.height / 2;
        sidebarNav.insertBefore(dragging, after ? target.nextSibling : target);
        saveSidebarOrder();
      }
      sidebarNav.querySelectorAll(".drag-over").forEach((link) => link.classList.remove("drag-over"));
    });

    sidebarNav.addEventListener("dragend", () => {
      dragging?.classList.remove("dragging");
      dragging = null;
      sidebarNav.querySelectorAll(".drag-over").forEach((link) => link.classList.remove("drag-over"));
    });

    sidebarNav.addEventListener("keydown", (event) => {
      if (!sidebarNav.closest(".sidebar")?.classList.contains("sidebar-reorder-active")) return;
      if (!["ArrowUp", "ArrowDown"].includes(event.key)) return;
      const link = event.target.closest("a[data-page]");
      if (!link) return;
      event.preventDefault();
      const sibling = event.key === "ArrowUp" ? link.previousElementSibling : link.nextElementSibling;
      if (!sibling?.matches("a[data-page]")) return;
      if (event.key === "ArrowUp") link.previousElementSibling.before(link);
      else link.nextElementSibling.after(link);
      link.focus();
      saveSidebarOrder();
    });
  }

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
        window.location.href = "/klijenti";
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
