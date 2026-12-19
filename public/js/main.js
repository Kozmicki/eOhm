(async () => {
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
