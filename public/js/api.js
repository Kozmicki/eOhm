window.ErpApi = (() => {
  let csrfToken = null;
  let tokenPromise = null;

  async function ensureCsrf() {
    if (csrfToken) return csrfToken;
    if (!tokenPromise) {
      tokenPromise = fetch("/api/csrf-token", { credentials: "same-origin" })
        .then(async (response) => {
          if (response.status === 429) {
            const seconds = Number(response.headers.get("retry-after"));
            const wait = Number.isFinite(seconds) && seconds > 0
              ? `Pokušajte ponovno za ${Math.ceil(seconds)} sekundi.`
              : "Pokušajte ponovno kasnije.";
            throw new Error(`Previše zahtjeva. ${wait}`);
          }
          if (!response.ok) throw new Error(`Nije moguće dohvatiti CSRF token (HTTP ${response.status}).`);
          const data = await response.json();
          if (typeof data.token !== "string" || !data.token) {
            throw new Error("Poslužitelj nije vratio valjan CSRF token.");
          }
          csrfToken = data.token;
          return csrfToken;
        })
        .finally(() => { tokenPromise = null; });
    }
    return tokenPromise;
  }

  async function request(url, options = {}) {
    const method = (options.method || "GET").toUpperCase();
    const headers = new Headers(options.headers || {});
    if (method !== "GET" && method !== "HEAD") {
      headers.set("X-CSRF-Token", await ensureCsrf());
    }
    if (!(options.body instanceof FormData) && options.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    const response = await fetch(url, { ...options, method, headers, credentials: "same-origin" });
    if (response.status === 401 && url !== "/api/auth/login") {
      window.location.href = "/";
      throw new Error("Potrebna je prijava.");
    }
    const contentType = response.headers.get("content-type") || "";
    const data = contentType.includes("application/json") ? await response.json() : await response.text();
    if (!response.ok) {
      throw new Error(data.message || "Radnja nije uspjela.");
    }
    return data;
  }

  return {
    resetCsrf: () => { csrfToken = null; },
    get: (url) => request(url),
    post: (url, body) => request(url, { method: "POST", body: body instanceof FormData ? body : JSON.stringify(body) }),
    put: (url, body) => request(url, { method: "PUT", body: JSON.stringify(body) }),
    patch: (url, body = {}) => request(url, { method: "PATCH", body: JSON.stringify(body) }),
    delete: (url) => request(url, { method: "DELETE" }),
  };
})();

window.escapeErpHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);

window.formatErpCurrency = (value) => new Intl.NumberFormat("hr-HR", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
}).format(Number(value?.$numberDecimal ?? value ?? 0));

window.showErpMessage = (message, type = "danger") => {
  let node = document.querySelector("#global-alert");
  if (!node) {
    node = document.createElement("div");
    node.id = "global-alert";
    node.className = "alert position-fixed top-0 end-0 m-3 shadow";
    node.style.zIndex = "2000";
    document.body.append(node);
  }
  node.className = `alert alert-${type} position-fixed top-0 end-0 m-3 shadow`;
  node.textContent = message;
  window.setTimeout(() => node.remove(), 5000);
};
