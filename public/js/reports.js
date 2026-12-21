const escapeHtml = window.escapeErpHtml;
const format = (value) => new Intl.NumberFormat("hr-HR", { style: "currency", currency: "EUR" }).format(value || 0);
const formatNumber = (value) => Number(value || 0).toLocaleString("hr-HR");

async function loadReport() {
  try {
    const params = new URLSearchParams();
    const from = document.querySelector("#from").value;
    const to = document.querySelector("#to").value;
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    const report = await ErpApi.get(`/api/reports/summary?${params}`);
    const collections = report.collections || {};
    const cards = [
      ["Prihodi", format(report.revenue), "text-success"],
      ["Troškovi (uključuju materijal i procijenjene obveze)", format(report.costs), "text-danger"],
      ["Razlika", format(report.profit), "text-primary"],
      ["Interno evidentirani neplaćeni nacrti", format(collections.outstanding), "text-warning"],
      ["Interno neplaćeni nacrti", collections.count || 0, "text-secondary"],
      ["Utrošeni materijal (poznati trošak)", format(report.spentMaterial), "text-secondary"],
    ];
    document.querySelector("#report-cards").innerHTML = cards.map(([label, value, color]) =>
      `<div class="col-md-4 col-xl"><div class="card shadow-sm"><div class="card-body"><span class="text-muted">${escapeHtml(label)}</span><h3 class="${color} h5">${escapeHtml(value)}</h3></div></div></div>`
    ).join("");
    const table = (heads, rows) => rows.length
      ? `<table class="table table-sm"><thead><tr>${heads.map((head) => `<th>${escapeHtml(head)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table>`
      : '<p class="text-muted mb-0">Nema podataka.</p>';
    document.querySelector("#client-revenue").innerHTML = table(["Klijent", "Naplaćeno"], (report.clientRevenue || []).map((row) => `<tr><td>${escapeHtml(row.name)}</td><td>${escapeHtml(format(row.amount))}</td></tr>`));
    document.querySelector("#service-usage").innerHTML = table(["Usluga", "Stavki", "Količina", "Iznos"], (report.serviceUsage || []).map((row) => `<tr><td>${escapeHtml(row.name)}</td><td>${row.count}</td><td>${formatNumber(row.quantity)}</td><td>${escapeHtml(format(row.revenue))}</td></tr>`));
    const materialMovements = report.materialMovements || [];
    const materials = materialMovements.some((row) => Number(row.quantity || 0) !== 0) ? materialMovements : [];
    document.querySelector("#material-usage").innerHTML = table(["Materijal", "Količina", "Jedinica", "Poznati nabavni trošak"], materials.map((row) => `<tr><td>${escapeHtml(row.material)}</td><td>${formatNumber(row.quantity)}</td><td>${escapeHtml(row.unit)}</td><td>${escapeHtml(format(row.value))}${row.unknownCostQuantity ? ` (nepoznat trošak za ${escapeHtml(formatNumber(row.unknownCostQuantity))} ${escapeHtml(row.unit)})` : ""}</td></tr>`));
    const expenses = (report.expenses || []).map((row) =>
      `<tr><td>${escapeHtml(new Date(row.date).toLocaleDateString("hr-HR"))}</td><td>${escapeHtml(row.category)}</td><td>${escapeHtml(row.description)}</td><td>${escapeHtml(format(row.amount))}</td></tr>`);
    expenses.push(...(report.liabilities || []).map((row) =>
      `<tr><td>${escapeHtml(row.period)}</td><td>Procjena obveze</td><td>Ukupno procijenjeno</td><td>${escapeHtml(format(row.amount))}</td></tr>`));
    document.querySelector("#report-expenses").innerHTML = table(["Datum / razdoblje", "Kategorija", "Opis", "Iznos"], expenses);
    document.querySelector("#report-deadlines").innerHTML = table(["Datum", "Vrsta", "Broj", "Klijent"], (report.upcomingDeadlines || []).map((row) =>
      `<tr><td>${escapeHtml(new Date(row.date).toLocaleDateString("hr-HR"))}</td><td>${escapeHtml(row.type)}</td><td>${escapeHtml(row.number)}</td><td>${escapeHtml(row.client || "")}</td></tr>`));
  } catch (error) {
    window.showErpMessage?.(error.message);
  }
}

function exportReport(path, { newTab = false } = {}) {
  const params = new URLSearchParams();
  const from = document.querySelector("#from").value;
  const to = document.querySelector("#to").value;
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const query = params.toString();
  const url = query ? `${path}${path.includes("?") ? "&" : "?"}${query}` : path;
  if (newTab) window.open(url, "_blank", "noopener");
  else window.location.href = url;
}

document.querySelector("#load-report").addEventListener("click", loadReport);
document.querySelector("#invoice-export").addEventListener("click", () => exportReport("/api/reports/csv"));
document.querySelector("#expense-export").addEventListener("click", () => exportReport("/api/reports/csv?type=expenses"));
document.querySelector("#material-export").addEventListener("click", () => exportReport("/api/reports/csv?type=materials"));
document.querySelector("#pdf-export").addEventListener("click", () => exportReport("/api/reports/pdf", { newTab: true }));
loadReport();
