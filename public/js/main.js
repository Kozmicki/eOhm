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
    dashboard: "Brzi pregled cjelokupnog poslovanja. Nadzorna ploča kombinira podatke iz računa, uplata, troškova, ponuda, projekata i radnih naloga kako bi administrator ili voditelj na jednom mjestu vidio prihode, troškove, aktivnosti i nadolazeće rokove.",
    clients: "Središte kontaktnih i identifikacijskih podataka klijenata. Klijenti se koriste u ponudama, projektima, radnim nalozima i računima, pa se ovdje vodi jedna osnovna evidencija koju se kombinira s poviješću svih povezanih poslovnih dokumenata.",
    offers: "Izrada poslovne ponude i planiranje posla. Ponuda povezuje klijenta i izborno projekt sa stavkama iz cjenika usluga, prati status do prihvaćanja ili odbijanja, može se pretvoriti u radni nalog i kasnije koristiti kao osnova za račun.",
    "work-orders": "Operativno planiranje i evidencija izvršenih radova. Radni nalog povezuje klijenta, projekt, dodijeljene radnike, vrijeme izvođenja i utrošeni materijal, obično nastaje iz prihvaćene ponude i služi praćenju projekta i dodatnog posla.",
    services: "Centralna baza ponavljajućih usluga i cijena. Svaka usluga ima kategoriju, jedinicu, cijenu rada i po potrebi cijenu materijala. Cjenik se koristi pri izradi ponuda i računa te ujednačuje opis, cijene i jedinice na poslovnim dokumentima.",
    projects: "Jedinstveni okvir za praćenje većeg posla. Projekt povezuje klijenta, ponude, radne naloge, troškove i račune u jednu cjelinu te prikazuje planirani budžet, evidentirane prihode, troškove i internu razliku/profit.",
    invoices: "Dokumentiranje naplate i evidentiranje uplata. Račun može nastati iz ponude ili samostalno; odabirom ponude preuzimaju se klijent, projekt i stavke, dok se ručno kreirani račun sastavlja iz cjenika ili ručnih stavki.",
    materials: "Kontrola artikala, zaliha i vrijednosti materijala. Uređuje se nabavna i prodajna cijena, dobavljači i minimalne zalihe; ulazi, izlazi i ispravci mijenjaju količinu, a materijal se može izdati na radnom nalogu.",
    suppliers: "Baza dobavljača i povezana nabavna povijest. Dobavljači se povezuju s materijalom i troškovima, pa se kroz njihovu povijest može vidjeti što je nabavljeno i koliko je evidentiran trošak.",
    expenses: "Evidencija poslovnih rashoda i nabave. Trošak se može povezati s dobavljačem i projektom, dodati PDF račun i razvrstati po kategoriji. Privatna isplata vlasniku ne ulazi u poslovne troškove.",
    equipment: "Registar alata i tehničke opreme obrta. Evidencija služi praćenju vlasništva, lokacije, modela, serijskih brojeva, jamstva i stanja opreme te nadležnom održavanju.",
    documents: "Središnje spremište poslovnih datoteka. Ovdje se čuvaju ponude, radni nalozi, zapisnici, mjerenja i drugi dokumenti koji se klasificiraju po vrsti, preuzimaju i po potrebi arhiviraju ili trajno brišu.",
    reports: "Analiza poslovnih podataka za odabrano razdoblje. Izvještaji kombiniraju prihode iz uplata, troškove, projekte, korištene usluge i utrošeni materijal te se mogu pregledati na zaslonu ili izvesti u CSV i PDF.",
    calculator: "Procjena isplativosti pojedinačnog posla prije ponude. Kalkulator kombinira sate, kilometražu, gorivo, materijal, pomoćne troškove i planiranu cijenu te procjenjuje trošak, zaradu, zaradu po satu i maržu.",
    settings: "Poslovna konfiguracija i administracija pristupa. Postavke definiraju podatke obrta, PDV, uvjete plaćanja i standardne tekstove, dok korisnički dio određuje tko se može prijaviti i koje uloge i ovlasti ima.",
    help: "Pomoć kombinira kratki pregled svake stranice s objašnjenjem pojedinih polja, gumba i radnih tokova. Koristi se za razumijevanje veza između klijenata, ponuda, naloga, projekata, računa, skladišta i izvještaja.",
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
