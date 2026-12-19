window.initCrud = function initCrud(config) {
  const state = { editingId: null };
  const tableBody = document.querySelector("#table-body");
  const form = document.querySelector("#crud-form");
  const search = document.querySelector("#search");
  const modalElement = document.querySelector("#crud-modal");
  const modal = modalElement ? bootstrap.Modal.getOrCreateInstance(modalElement) : null;
  const fieldsContainer = document.querySelector("#crud-fields");

  fieldsContainer.innerHTML = config.fields.map((field) => {
    const required = field.required ? "required" : "";
    if (field.type === "textarea") return `<div class="${field.full ? "col-12" : "col-md-6"}"><label class="form-label">${field.label}</label><textarea class="form-control" name="${field.name}" ${required}></textarea></div>`;
    if (field.type === "select") {
      const options = field.options.map((option) => `<option value="${option}">${option}</option>`).join("");
      return `<div class="${field.full ? "col-12" : "col-md-6"}"><label class="form-label">${field.label}</label><select class="form-control" name="${field.name}" ${required}>${options}</select></div>`;
    }
    return `<div class="${field.full ? "col-12" : "col-md-6"}"><label class="form-label">${field.label}</label><input class="form-control" name="${field.name}" type="${field.type || "text"}" ${required}></div>`;
  }).join("");

  function valueFor(item, field) {
    const value = item[field.name];
    if (value && typeof value === "object" && typeof value.toString === "function") return value.toString();
    return value ?? "";
  }

  async function load() {
    const query = search?.value ? `?search=${encodeURIComponent(search.value)}&archived=false` : "?archived=false";
    const data = await ErpApi.get(`/api/${config.resource}${query}`);
    const items = data.items || [];
    tableBody.innerHTML = items.map((item) => `
      <tr>
        ${config.columns.map((column) => `<td>${column.format ? column.format(item[column.name], item) : (valueFor(item, { name: column.name }) || "-")}</td>`).join("")}
        <td class="text-nowrap">
          <button class="btn btn-sm btn-outline-primary edit" data-id="${item._id}" title="Uredi"><i class="bi bi-pencil"></i></button>
          <button class="btn btn-sm btn-outline-danger archive" data-id="${item._id}" title="Arhiviraj"><i class="bi bi-trash"></i></button>
        </td>
      </tr>
    `).join("") || `<tr><td colspan="${config.columns.length + 1}" class="text-center text-muted py-4">Nema zapisa.</td></tr>`;
  }

  document.querySelector("#new-button")?.addEventListener("click", () => {
    state.editingId = null;
    form.reset();
    document.querySelector("#crud-modal-title").textContent = `Novi zapis: ${config.title}`;
    modal?.show();
  });

  tableBody?.addEventListener("click", async (event) => {
    const edit = event.target.closest(".edit");
    const archive = event.target.closest(".archive");
    if (edit) {
      const data = await ErpApi.get(`/api/${config.resource}/${edit.dataset.id}`);
      const item = data.item;
      state.editingId = item._id;
      for (const field of config.fields) {
        const input = form.elements[field.name];
        if (input) input.value = valueFor(item, field);
      }
      document.querySelector("#crud-modal-title").textContent = `Uredi: ${config.title}`;
      modal?.show();
    }
    if (archive && confirm("Arhivirati ovaj zapis?")) {
      await ErpApi.delete(`/api/${config.resource}/${archive.dataset.id}`);
      load();
    }
  });

  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    let body = Object.fromEntries(new FormData(form));
    if (config.transform) body = config.transform(body);
    for (const field of config.fields) {
      if (field.type === "number" && body[field.name] !== "") body[field.name] = Number(body[field.name]);
      if (field.type === "checkbox") body[field.name] = form.elements[field.name].checked;
    }
    if (state.editingId) await ErpApi.put(`/api/${config.resource}/${state.editingId}`, body);
    else await ErpApi.post(`/api/${config.resource}`, body);
    modal?.hide();
    load();
  });

  search?.addEventListener("input", () => window.clearTimeout(state.searchTimer) || (state.searchTimer = window.setTimeout(load, 250)));
  load();
};
