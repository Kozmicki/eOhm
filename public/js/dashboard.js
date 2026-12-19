async function loadDashboard() {
  try {
    const data = await ErpApi.get("/api/dashboard");
    const summary = data.summary;
    const cards = [
      ["Interno evidentirani prihodi", "€", summary.revenue, "text-success"],
      ["Interno evidentirani troškovi", "€", summary.expenses, "text-danger"],
      ["Interno evidentirana razlika", "€", summary.profit, summary.profit >= 0 ? "text-success" : "text-danger"],
      ["Aktivni projekti", "", summary.activeProjects, "text-primary"],
      ["Otvorene ponude", "", summary.openOffers, "text-primary"],
      ["Interno evidentirani neplaćeni nacrti", "", summary.unpaidInvoices, "text-warning"],
      ["Završeni poslovi", "", summary.completedOrders, "text-success"],
    ];
    document.querySelector("#summary-cards").innerHTML = cards.map(([label, prefix, value, color]) =>
      `<div class="col-xl-3 col-md-4 col-sm-6"><div class="card metric-card shadow-sm"><div class="card-body"><span class="text-muted">${label}</span><h2 class="${color}">${prefix}${new Intl.NumberFormat("hr-HR", { maximumFractionDigits: 2 }).format(value)}</h2></div></div></div>`
    ).join("");

    document.querySelector("#activities").innerHTML = data.recentActivities.map((activity) =>
      `<li class="list-group-item d-flex justify-content-between"><span>${escapeErpHtml(activity.description)}</span><small class="text-muted">${new Date(activity.createdAt).toLocaleDateString("hr-HR")}</small></li>`
    ).join("") || '<li class="list-group-item text-muted">Nema aktivnosti.</li>';
    document.querySelector("#deadlines").innerHTML = data.upcomingDeadlines.map((deadline) =>
      `<li class="list-group-item d-flex justify-content-between"><span>${escapeErpHtml(deadline.type)} · ${escapeErpHtml(deadline.number)} · ${escapeErpHtml(deadline.client || "")}</span><small>${new Date(deadline.date).toLocaleDateString("hr-HR")}</small></li>`
    ).join("") || '<li class="list-group-item text-muted">Nema nadolazećih rokova.</li>';

    const monthlyCanvas = document.querySelector("#monthly-chart");
    if (monthlyCanvas && window.Chart) {
      new Chart(monthlyCanvas, { type: "line", data: { labels: data.monthlyRevenue.map((entry) => entry.month), datasets: [{ label: "Interno evidentirani prihodi", data: data.monthlyRevenue.map((entry) => entry.amount), borderColor: "#2563eb", tension: 0.3 }] }, options: { responsive: true } });
    }
    const expenseCanvas = document.querySelector("#expense-chart");
    if (expenseCanvas && window.Chart) {
      new Chart(expenseCanvas, {
        type: "doughnut",
        data: {
          labels: data.expenseCategories.map((entry) => entry.category),
          datasets: [{ data: data.expenseCategories.map((entry) => entry.amount), backgroundColor: ["#2563eb", "#0f766e", "#d97706", "#dc2626", "#7c3aed", "#0891b2"] }],
        },
        options: { responsive: true },
      });
    }
  } catch (error) {
    document.querySelector("#summary-cards").innerHTML = `<div class="col-12"><div class="alert alert-danger">${escapeErpHtml(error.message)}</div></div>`;
  }
}

loadDashboard();
