const invoiceLines = initLineItems("invoice-items");
const paymentModal = bootstrap.Modal.getOrCreateInstance(document.querySelector("#payment-modal"));
const externalResponsesModal = bootstrap.Modal.getOrCreateInstance(document.querySelector("#external-responses-modal"));
const offerField = () => document.querySelector("#crud-form").elements.offer;
const workOrderField = () => document.querySelector("#crud-form").elements.workOrder;
const projectField = () => document.querySelector("#crud-form").elements.project;

function addDays(date, days) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy.toISOString().slice(0, 10);
}

async function loadProjectItems(projectId) {
  if (!projectId) return;
  try {
    const [projectResult, offersResult, workOrdersResult] = await Promise.all([
      ErpApi.get(`/api/projects/${projectId}`),
      ErpApi.get(`/api/offers?project=${encodeURIComponent(projectId)}&archived=false`),
      ErpApi.get(`/api/work-orders?project=${encodeURIComponent(projectId)}&archived=false`),
    ]);
    const project = projectResult.item;
    const form = document.querySelector("#crud-form");
    if (project.client?._id) form.elements.client.value = project.client._id;

    const issueDate = project.startDate
      ? String(project.startDate).slice(0, 10)
      : new Date().toISOString().slice(0, 10);
    form.elements.issueDate.value = issueDate;
    form.elements.dueDate.value = project.endDate
      ? String(project.endDate).slice(0, 10)
      : addDays(issueDate, 30);
    if (project.description && !form.elements.notes.value) form.elements.notes.value = project.description;

    const offers = offersResult.items || [];
    const workOrders = workOrdersResult.items || [];
    if (offers.length) {
      form.elements.offer.value = offers[0]._id;
      await loadOfferItems(offers[0]._id);
    } else if (workOrders.length) {
      form.elements.workOrder.value = workOrders[0]._id;
      const workOrder = await ErpApi.get(`/api/work-orders/${workOrders[0]._id}`);
      invoiceLines.setItems(workOrder.item.items || [], { reserved: Boolean(workOrder.item.stockAllocation) });
      invoiceLines.setOfferLocked(false);
    } else {
      invoiceLines.reset();
      invoiceLines.setOfferLocked(false);
    }
  } catch (error) {
    window.showErpMessage?.(error.message);
  }
}

async function loadOfferItems(offerId) {
  invoiceLines.setOfferLocked(false);
  if (!offerId) {
    invoiceLines.reset();
    return;
  }
  try {
    const result = await ErpApi.get(`/api/offers/${offerId}`);
    const offer = result.item;
    const form = document.querySelector("#crud-form");
    if (offer.client?._id) form.elements.client.value = offer.client._id;
    if (offer.project?._id) form.elements.project.value = offer.project._id;
    if (offer.issueDate) form.elements.issueDate.value = String(offer.issueDate).slice(0, 10);
    if (offer.validUntil) form.elements.dueDate.value = String(offer.validUntil).slice(0, 10);
    invoiceLines.setItems(offer.items || [], { reserved: Boolean(offer.stockAllocation) });
    invoiceLines.setOfferLocked(true);
  } catch (error) {
    offerField().value = "";
    invoiceLines.reset();
    window.showErpMessage?.(error.message);
  }
}

async function loadWorkOrderItems(workOrderId) {
  invoiceLines.setOfferLocked(false);
  if (!workOrderId) {
    return;
  }
  try {
    const result = await ErpApi.get(`/api/work-orders/${workOrderId}`);
    const workOrder = result.item;
    const form = document.querySelector("#crud-form");
    if (workOrder.client?._id) form.elements.client.value = workOrder.client._id;
    if (workOrder.project?._id) form.elements.project.value = workOrder.project._id;
    if (workOrder.offer?._id) form.elements.offer.value = workOrder.offer._id;

    const issueDate = workOrder.actualStart
      ? String(workOrder.actualStart).slice(0, 10)
      : workOrder.plannedStart
        ? String(workOrder.plannedStart).slice(0, 10)
        : new Date().toISOString().slice(0, 10);
    form.elements.issueDate.value = issueDate;
    form.elements.dueDate.value = workOrder.actualEnd
      ? String(workOrder.actualEnd).slice(0, 10)
      : workOrder.plannedEnd
        ? String(workOrder.plannedEnd).slice(0, 10)
        : addDays(issueDate, 30);
    if ((workOrder.description || workOrder.additionalWorks || workOrder.notes) && !form.elements.notes.value) {
      form.elements.notes.value = [
        workOrder.description,
        workOrder.additionalWorks,
        workOrder.notes,
      ].filter(Boolean).join("\n");
    }
    invoiceLines.setItems(workOrder.items || [], { reserved: Boolean(workOrder.stockAllocation) });
    invoiceLines.setOfferLocked(true);
  } catch (error) {
    workOrderField().value = "";
    invoiceLines.reset();
    window.showErpMessage?.(error.message);
  }
}

initCrud({
  resource: "invoices",
  title: "Račun",
  fields: [
    { name: "client", label: "Klijent", type: "select", optionsFrom: "clients", optionLabel: (item) => item.name, required: true },
    { name: "offer", label: "Ponuda", type: "select", optionsFrom: "offers", optionLabel: (item) => item.number },
    { name: "workOrder", label: "Radni nalog", type: "select", optionsFrom: "work-orders", optionLabel: (item) => item.number },
    { name: "project", label: "Projekt", type: "select", optionsFrom: "projects", optionLabel: (item) => item.name },
    { name: "issueDate", label: "Datum izdavanja", type: "date", required: true },
    { name: "dueDate", label: "Rok dospijeća", type: "date", required: true },
    { name: "paymentMethod", label: "Način plaćanja", type: "select", options: ["transakcijski račun", "gotovina", "kartica", "virmansko", "ostalo"] },
    { name: "notes", label: "Napomene", type: "textarea", full: true },
  ],
  onLoaded(items) {
    const money = new Intl.NumberFormat("hr-HR", { style: "currency", currency: "EUR" });
    const decimalValue = (value) => Number(value?.$numberDecimal ?? value ?? 0);
    const total = items.reduce((sum, item) => sum + decimalValue(item.total), 0);
    const paid = items.reduce((sum, item) => sum + decimalValue(item.paidAmount), 0);
    document.querySelector("#invoice-summary-total").textContent = money.format(total);
    document.querySelector("#invoice-summary-paid").textContent = money.format(paid);
    document.querySelector("#invoice-summary-outstanding").textContent = money.format(Math.max(total - paid, 0));
  },
  columns: [
    { name: "number" }, { name: "client", format: (value) => value?.name || "-" },
    { name: "issueDate", format: (value) => value ? new Date(value).toLocaleDateString("hr-HR") : "-" },
    { name: "dueDate", format: (value) => value ? new Date(value).toLocaleDateString("hr-HR") : "-" },
    { name: "total", format: (value) => `${value?.$numberDecimal || value || "0"} €` },
    { name: "paidAmount", format: (value) => `${value?.$numberDecimal || value || "0"} €` },
    { name: "status", format: (value) => ({
      nacrt: "Nacrt",
      spreman_za_izdavanje: "Spreman za izdavanje",
      poslan_na_fiskalizaciju: "Poslan na fiskalizaciju",
      fiskaliziran: "Fiskaliziran",
      odbijen: "Odbijen",
      storniran: "Storniran",
    }[value] || value) },
    { name: "paymentStatus" },
  ],
  transform(body) { body.items = invoiceLines.getItems(); return body; },
  onNew() {
    invoiceLines.reset();
    invoiceLines.setOfferLocked(false);
  },
  onEdit(item) {
    invoiceLines.setItems(item.items, { reserved: Boolean(item.stockAllocation) });
    invoiceLines.setOfferLocked(Boolean(item.offer || item.workOrder));
  },
  actions: [
    { name: "pdf", label: "PDF", icon: "file-earmark-pdf", compact: true },
    { name: "ready", label: "Spremi za izdavanje", icon: "check2-circle", compact: true, when: (item) => item.status === "nacrt", managerOnly: true },
    { name: "draft", label: "Vrati u nacrt", icon: "arrow-counterclockwise", compact: true, when: (item) => item.status === "spreman_za_izdavanje", managerOnly: true },
    { name: "cancel", label: "Storniraj", icon: "x-circle", compact: true, when: (item) => ["nacrt", "spreman_za_izdavanje"].includes(item.status) && Number(item.paidAmount?.$numberDecimal || item.paidAmount || 0) === 0, managerOnly: true },
    { name: "payment", label: "Interna uplata", icon: "cash-stack", compact: true, when: (item) => !["odbijen", "storniran"].includes(item.status) && item.paymentStatus !== "plaćen" },
    { name: "responses", label: "Odgovori", icon: "chat-left-text", compact: true, when: (item) => item.externalResponses?.length > 0 },
  ],
  async onAction(action, item, { reload, flash }) {
    if (action === "pdf") {
      window.open(`/api/pdf/invoices/${item._id}`, "_blank", "noopener");
    } else if (action === "ready" || action === "draft" || action === "cancel") {
      const status = action === "ready" ? "spreman_za_izdavanje" : action === "draft" ? "nacrt" : "storniran";
      await ErpApi.patch(`/api/invoices/${item._id}/status`, { status });
      flash(action === "ready" ? "Status računa je spremljen." : "Status nacrta je ažuriran.", "success");
      reload();
    } else if (action === "payment") {
      const form = document.querySelector("#payment-form");
      form.elements.invoice.value = item._id;
      form.elements.amount.value = "";
      form.elements.date.value = new Date().toISOString().slice(0, 10);
      paymentModal.show();
    } else if (action === "responses") {
      const details = await ErpApi.get(`/api/invoices/${item._id}`);
      const rows = details.item.externalResponses.map((response) => `
        <tr>
          <td>${escapeErpHtml(response.provider)}</td>
          <td>${escapeErpHtml(response.operation)}</td>
          <td>${escapeErpHtml(new Date(response.receivedAt).toLocaleString("hr-HR"))}</td>
          <td>${escapeErpHtml(({ pending: "U obradi", accepted: "Prihvaćen", rejected: "Odbijen" })[response.outcome] || "Zabilježen")}</td>
          <td><code>${escapeErpHtml(JSON.stringify(response.identifiers || {}))}</code></td>
          <td>${escapeErpHtml(response.errorMessage || "")}</td>
          <td><pre class="mb-0">${escapeErpHtml(JSON.stringify(response.response, null, 2))}</pre></td>
        </tr>`).join("");
      document.querySelector("#external-responses-content").innerHTML = `
        <div class="alert alert-secondary">Pohranjeni su samo odgovori koje je stvarno vratio vanjski servis. Ovaj prikaz ih ne šalje niti potvrđuje status.</div>
        <div class="table-responsive"><table class="table table-sm"><thead><tr><th>Servis</th><th>Operacija</th><th>Zaprimljeno</th><th>Ishod</th><th>Identifikatori</th><th>Pogreška</th><th>Odgovor</th></tr></thead><tbody>${rows}</tbody></table></div>`;
      externalResponsesModal.show();
    }
    window.reloadInvoices = reload;
    window.flashInvoice = flash;
  },
});

document.querySelector("#crud-form").addEventListener("change", (event) => {
  if (event.target === offerField()) loadOfferItems(event.target.value);
  if (event.target === workOrderField()) loadWorkOrderItems(event.target.value);
  if (event.target === projectField()) loadProjectItems(event.target.value);
});

document.querySelector("#payment-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const invoiceId = form.elements.invoice.value;
  const payload = Object.fromEntries(new FormData(form));
  delete payload.invoice;
  try {
    await ErpApi.post(`/api/invoices/${invoiceId}/payments`, payload);
    paymentModal.hide();
    window.flashInvoice?.("Uplata je evidentirana.", "success");
    window.reloadInvoices?.();
  } catch (error) {
    window.showErpMessage?.(error.message);
  }
});
