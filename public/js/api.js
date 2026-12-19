window.ErpApi = (() => {
  let csrfToken = null;

  async function ensureCsrf() {
    if (csrfToken) return csrfToken;
    const response = await fetch("/api/csrf-token", { credentials: "same-origin" });
    if (!response.ok) throw new Error("Nije moguće dohvatiti CSRF token.");
    const data = await response.json();
    csrfToken = data.token;
    return csrfToken;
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
    if (response.status === 401) {
      window.location.href = "/index.html";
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
