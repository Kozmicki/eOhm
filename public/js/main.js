(async () => {
  const descriptions = {
    dashboard: "Ovdje pratite interne prihode i troškove, otvorene poslove, aktivnosti i rokove. Kliknite karticu za detaljniji pregled.",
    clients: "Ovdje unosite i uređujete podatke o klijentima te pregledavate njihovu povijest ponuda, naloga, računa i projekata.",
    offers: "Ovdje izrađujete ponude, dodajete stavke i pratite njihov status. Prihvaćenu ponudu možete pretvoriti u radni nalog.",
    "work-orders": "Ovdje planirate poslove i pratite radnike, rokove, sate i utrošeni materijal. Nalog možete preuzeti kao PDF.",
    services: "Ovdje uređujete cjenik usluga i cijene koje možete koristiti pri izradi ponuda.",
    projects: "Ovdje pratite projekte, klijente, rokove i internu procjenu prihoda, troškova i rezultata.",
    invoices: "Ovdje pripremate interne nacrte računa, pratite njihove statuse i evidentirate uplate. Dokumenti nisu fiskalizirani.",
    materials: "Ovdje unosite materijal i pratite stanje skladišta te ulaze i izlaze zaliha.",
    suppliers: "Ovdje spremate podatke o dobavljačima i pregledavate povezanu nabavu.",
    expenses: "Ovdje evidentirate poslovne troškove i pripadajuće priloge radi praćenja rashoda.",
    equipment: "Ovdje pratite alat i opremu, njihovo stanje, lokaciju, jamstvo i servis.",
    documents: "Ovdje prenosite i pregledavate poslovne dokumente i druge povezane datoteke.",
    reports: "Ovdje pregledavate interne poslovne pokazatelje za odabrano razdoblje te ih izvozite u CSV ili PDF.",
    settings: "Ovdje uređujete podatke obrta i korisnike te procjenjujete isplativost poslova.",
  };
  const description = descriptions[document.body.dataset.page];
  const content = document.querySelector(".dashboard-content > .container-fluid");
  if (description && content) {
    const info = document.createElement("div");
    info.className = "page-intro";
    const icon = document.createElement("i");
    icon.className = "bi bi-info-circle";
    icon.setAttribute("aria-hidden", "true");
    const text = document.createElement("p");
    text.textContent = description;
    info.append(icon, text);
    content.prepend(info);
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
  if (title) document.querySelector("#page-title")?.replaceChildren(document.createTextNode(title));

  const page = document.body.dataset.page;
  if (page) document.querySelector(`[data-page="${page}"]`)?.classList.add("active");

  document.querySelector("#mobile-menu")?.addEventListener("click", () => {
    document.querySelector(".sidebar")?.classList.toggle("open");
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
      const managerPages = ["dashboard", "offers", "invoices", "expenses", "reports", "settings"];
      if (status.user.role === "radnik" && managerPages.includes(page)) {
        window.location.href = "/pages/work-orders.html";
        return;
      }
    } else if (!document.body.classList.contains("auth-page")) {
      window.location.href = "/index.html";
    }
  } catch {
    if (!document.body.classList.contains("auth-page")) window.location.href = "/index.html";
  }

  document.querySelector("#logout-button")?.addEventListener("click", async () => {
    await ErpApi.post("/api/auth/logout", {});
    window.location.href = "/index.html";
  });
})();
