const escapeHtml = window.escapeErpHtml;
const historyModal = bootstrap.Modal.getOrCreateInstance(document.querySelector("#history-modal"));

initCrud({
  resource: "clients", title: "Klijent",
  fields: [
    { name: "name", label: "Ime i prezime ili naziv tvrtke", required: true },
    { name: "type", label: "Vrsta klijenta", type: "select", options: ["fizička osoba", "tvrtka"] },
    { name: "oib", label: "OIB" }, { name: "address", label: "Adresa" },
    { name: "city", label: "Grad" }, { name: "postalCode", label: "Poštanski broj" },
    { name: "phone", label: "Telefon" }, { name: "email", label: "E-mail", type: "email" },
    { name: "notes", label: "Napomene", type: "textarea", full: true },
  ],
  columns: [{ name: "name" }, { name: "oib" }, { name: "phone" }, { name: "email" }, { name: "city" }],
  actions: [{ name: "history", label: "Povijest" }],
  async onAction(action, client) {
    if (action !== "history") return;
    const result = await ErpApi.get(`/api/clients/${client._id}/history`);
    document.querySelector("#history-title").textContent = `Povijest · ${result.client.name}`;
    const documentStatusLabels = {
      nacrt: "Nacrt",
      spreman_za_izdavanje: "Spreman za izdavanje",
      poslan_na_fiskalizaciju: "Poslan na fiskalizaciju",
      fiskaliziran: "Fiskaliziran",
      odbijen: "Odbijen",
      storniran: "Storniran",
    };
    const section = (title, items, render) => `
      <section class="mb-4"><h3 class="h6">${title}</h3>
        ${items.length ? `<div class="table-responsive"><table class="table table-sm"><tbody>${items.map(render).join("")}</tbody></table></div>` : '<p class="text-muted">Nema zapisa.</p>'}
      </section>`;
    document.querySelector("#history-content").innerHTML =
      section("Ponude", result.history.offers, (item) => `<tr><td>${escapeHtml(item.number)}</td><td>${escapeHtml(item.status)}</td><td>${escapeHtml(item.total?.$numberDecimal || "")} €</td></tr>`)
      + section("Radni nalozi", result.history.workOrders, (item) => `<tr><td>${escapeHtml(item.number)}</td><td>${escapeHtml(item.status)}</td><td>${item.plannedStart ? new Date(item.plannedStart).toLocaleDateString("hr-HR") : "—"}</td></tr>`)
      + section("Računi (interni nacrti)", result.history.invoices, (item) => `<tr><td>${escapeHtml(item.number)}</td><td>${escapeHtml(documentStatusLabels[item.status] || item.status)}</td><td>${escapeHtml(item.paymentStatus || "neplaćen")}</td><td>${escapeHtml(item.total?.$numberDecimal || "")} €</td></tr>`)
      + section("Projekti", result.history.projects, (item) => `<tr><td>${escapeHtml(item.name)}</td><td>${escapeHtml(item.status)}</td><td>${escapeHtml(item.budget?.$numberDecimal || "")} €</td></tr>`);
    historyModal.show();
  },
});
