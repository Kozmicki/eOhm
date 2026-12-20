async function loadDashboard() {
  try {
    const [data, report] = await Promise.all([
      ErpApi.get("/api/dashboard"),
      ErpApi.get("/api/reports/summary"),
    ]);
    const summary = data.summary;
    const formatCurrency = (value) => new Intl.NumberFormat("hr-HR", { style: "currency", currency: "EUR" }).format(value);
    const cards = [
      ["Interno evidentirani prihodi", formatCurrency(report.revenue), "text-success", "/izvjestaji", "bi-graph-up-arrow"],
      ["Interno evidentirani troškovi", formatCurrency(report.costs), "text-danger", "/izvjestaji", "bi-wallet2"],
      ["Interno evidentirana razlika", formatCurrency(report.profit), report.profit >= 0 ? "text-success" : "text-danger", "/izvjestaji", "bi-pie-chart"],
      ["Aktivni projekti", summary.activeProjects, "text-primary", "/projekti?view=active", "bi-kanban"],
      ["Otvorene ponude", summary.openOffers, "text-primary", "/ponude?view=open", "bi-file-earmark-text"],
      ["Interno evidentirani neplaćeni nacrti", report.collections.count, "text-warning", "/izvjestaji", "bi-receipt"],
      ["Završeni poslovi", summary.completedOrders, "text-success", "/radni-nalozi?view=completed", "bi-check2-circle"],
    ];
    document.querySelector("#summary-cards").innerHTML = cards.map(([label, value, color, href, icon], index) =>
      `<div class="${index < 3 ? "col-xl-4 col-md-4" : "col-xl-3 col-md-6"} col-sm-6"><a class="card metric-card metric-link shadow-sm ${index < 3 ? "metric-featured" : ""}" href="${href}"><div class="card-body"><div class="metric-heading"><span>${label}</span><span class="metric-icon"><i class="bi ${icon}" aria-hidden="true"></i></span></div><h2 class="${color}">${value}</h2><span class="metric-more">Otvori pregled <i class="bi bi-arrow-up-right" aria-hidden="true"></i></span></div></a></div>`
    ).join("");

    document.querySelector("#activities").innerHTML = data.recentActivities.map((activity) =>
      `<li class="list-group-item d-flex justify-content-between"><span>${escapeErpHtml(activity.description)}</span><small class="text-muted">${new Date(activity.createdAt).toLocaleDateString("hr-HR")}</small></li>`
    ).join("") || '<li class="list-group-item text-muted">Nema aktivnosti.</li>';
    document.querySelector("#deadlines").innerHTML = data.upcomingDeadlines.map((deadline) =>
      `<li class="list-group-item d-flex justify-content-between"><span>${escapeErpHtml(deadline.type)} · ${escapeErpHtml(deadline.number)} · ${escapeErpHtml(deadline.client || "")}</span><small>${new Date(deadline.date).toLocaleDateString("hr-HR")}</small></li>`
    ).join("") || '<li class="list-group-item text-muted">Nema nadolazećih rokova.</li>';

    const monthlyCanvas = document.querySelector("#monthly-chart");
    if (monthlyCanvas && window.Chart) {
      const monthlyRevenue = new Map(report.monthlyRevenue.map((entry) => [entry.month, entry.amount]));
      new Chart(monthlyCanvas, { type: "line", data: { labels: data.monthlyRevenue.map((entry) => entry.month), datasets: [{ label: "Interno evidentirani prihodi", data: data.monthlyRevenue.map((entry) => monthlyRevenue.get(entry.month) || 0), borderColor: "#2563eb", tension: 0.3 }] }, options: { responsive: true } });
    }
    const expenseCanvas = document.querySelector("#expense-chart");
    if (expenseCanvas && window.Chart) {
      const categories = new Map();
      for (const expense of report.expenses) {
        categories.set(expense.category, (categories.get(expense.category) || 0) + expense.amount);
      }
      const expenseCategories = [
        ...[...categories].map(([category, amount]) => ({ category, amount })),
        { category: "Utrošeni materijal", amount: report.spentMaterial },
        { category: "Procijenjene obveze", amount: report.estimatedLiability },
      ];
      new Chart(expenseCanvas, {
        type: expenseCategories.some((entry) => entry.amount < 0) ? "bar" : "doughnut",
        data: {
          labels: expenseCategories.map((entry) => entry.category),
          datasets: [{ data: expenseCategories.map((entry) => entry.amount), backgroundColor: ["#2563eb", "#0f766e", "#d97706", "#dc2626", "#7c3aed", "#0891b2"] }],
        },
        options: { responsive: true },
      });
    }
  } catch (error) {
    document.querySelector("#summary-cards").innerHTML = `<div class="col-12"><div class="alert alert-danger">${escapeErpHtml(error.message)}</div></div>`;
  }
}

loadDashboard();
