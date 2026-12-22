window.initCrud = function initCrud(config) {
  const state = { editingId: null };
  const tableBody = document.querySelector("#table-body");
  const form = document.querySelector("#crud-form");
  const search = document.querySelector("#search");
  const modalElement = document.querySelector("#crud-modal");
  const modal = modalElement ? bootstrap.Modal.getOrCreateInstance(modalElement) : null;
  const fieldsContainer = document.querySelector("#crud-fields");
  const selected = new Map();
  let visibleItems = new Map();
  const selectionStorageKey = config.selection ? `crud-selection:${config.resource}` : null;
  const persistSelection = () => {
    if (!selectionStorageKey) return;
    try {
      localStorage.setItem(selectionStorageKey, JSON.stringify([...selected.keys()]));
    } catch (_) {
      // Selection persistence is optional when browser storage is unavailable.
    }
  };
  if (selectionStorageKey) {
    try {
      const savedIds = JSON.parse(localStorage.getItem(selectionStorageKey) || "[]");
      if (Array.isArray(savedIds)) {
        for (const id of savedIds) {
          if (typeof id === "string" && id) selected.set(id, 0);
        }
      }
    } catch (_) {
      // Ignore malformed or unavailable browser storage.
    }
  }
  const updateSelectionTotal = () => {
    if (!config.selection) return;
    const total = [...selected.values()].reduce((sum, value) => sum + value, 0);
    document.querySelector(config.selection.totalSelector).textContent = config.selection.formatTotal(total);
  };
  const views = {
    offers: { open: "Otvorene ponude" },
    invoices: { unpaid: "Neplaćeni računi" },
    "work-orders": { completed: "Završeni poslovi" },
  }[config.resource];
  let viewFilter;
  if (views && search) {
    viewFilter = document.createElement("select");
    viewFilter.className = "form-select crud-view-filter";
    viewFilter.setAttribute("aria-label", "Filtriraj prikaz");
    viewFilter.add(new Option("Svi zapisi", ""));
    for (const [value, label] of Object.entries(views)) viewFilter.add(new Option(label, value));
    const requestedView = new URLSearchParams(window.location.search).get("view");
    if (Object.hasOwn(views, requestedView)) viewFilter.value = requestedView;
    search.insertAdjacentElement("afterend", viewFilter);
  }
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
  const flash = (message, type = "danger") => {
    let node = document.querySelector("#page-alert");
    if (!node) {
      node = document.createElement("div");
      node.id = "page-alert";
      node.className = "alert position-fixed top-0 end-0 m-3 shadow";
      node.style.zIndex = "2000";
      document.body.append(node);
    }
    node.className = `alert alert-${type} position-fixed top-0 end-0 m-3 shadow`;
    node.textContent = message;
    window.setTimeout(() => node.remove(), 5000);
  };
  window.showErpMessage = flash;
  const canWrite = () => (config.writeRoles || ["administrator", "manager"]).includes(window.currentUser?.role);
  const canDelete = () => window.currentUser?.role === "administrator";
  const currencyFields = new Set([
    "amount", "total", "paidAmount", "purchasePrice", "salePrice",
    "laborPrice", "materialPrice", "unitPrice", "subtotal", "taxAmount",
  ]);
  let sortColumn = null;
  let sortDirection = "asc";

  function sortItems(items) {
    if (!sortColumn) return items;
    if (sortColumn === "__selected") {
      const direction = sortDirection === "asc" ? 1 : -1;
      return [...items].sort((left, right) => {
        const leftSelected = selected.has(String(left._id));
        const rightSelected = selected.has(String(right._id));
        if (leftSelected === rightSelected) return 0;
        return (leftSelected ? -1 : 1) * direction;
      });
    }
    const column = config.columns.find((item) => item.name === sortColumn);
    if (!column) return items;
    const numericFields = new Set(["amount", "total", "paidAmount", "purchasePrice", "salePrice", "laborPrice", "materialPrice", "unitPrice", "subtotal", "taxAmount", "quantity", "minimumStock"]);
    const direction = sortDirection === "asc" ? 1 : -1;
    return [...items].sort((left, right) => {
      const a = valueFor(left, column);
      const b = valueFor(right, column);
      if (numericFields.has(sortColumn)) {
        return (Number(a || 0) - Number(b || 0)) * direction;
      }
      if (/^\d{4}-\d{2}-\d{2}/.test(String(a)) || /^\d{4}-\d{2}-\d{2}/.test(String(b))) {
        const aTime = new Date(a).getTime() || 0;
        const bTime = new Date(b).getTime() || 0;
        return (aTime - bTime) * direction;
      }
      return String(a).localeCompare(String(b), "hr", { numeric: true, sensitivity: "base" }) * direction;
    });
  }

  function setupSortableHeaders() {
    if (!config.sortable) return;
    if (!tableBody || typeof tableBody.closest !== "function") return;
    const headerRow = tableBody.closest("table")?.querySelector("thead tr");
    if (!headerRow) return;
    const headers = [...headerRow.children];
    const offset = config.selection ? 1 : 0;
    if (config.selection) {
      const selectionHeader = headers[0];
      if (selectionHeader) {
        const label = selectionHeader.textContent.trim() || "Odabir";
        selectionHeader.innerHTML = "";
        const selectionButton = document.createElement("button");
        selectionButton.type = "button";
        selectionButton.className = "crud-sort-button";
        selectionButton.dataset.sortColumn = "__selected";
        selectionButton.setAttribute("aria-label", "Poredaj po odabiru");
        selectionButton.textContent = label;
        selectionHeader.append(selectionButton);
        selectionHeader.classList.add("crud-sortable");
        selectionButton.addEventListener("click", () => {
          if (sortColumn === "__selected") sortDirection = sortDirection === "asc" ? "desc" : "asc";
          else {
            sortColumn = "__selected";
            sortDirection = "asc";
          }
          headers.forEach((item) => {
            item.classList.remove("crud-sort-active");
            item.removeAttribute("aria-sort");
            item.querySelector(".crud-sort-indicator")?.remove();
          });
          selectionHeader.classList.add("crud-sort-active");
          selectionHeader.setAttribute("aria-sort", sortDirection === "asc" ? "ascending" : "descending");
          const indicator = document.createElement("span");
          indicator.className = "crud-sort-indicator";
          indicator.textContent = sortDirection === "asc" ? " ▲" : " ▼";
          indicator.setAttribute("aria-hidden", "true");
          selectionButton.append(indicator);
          load();
        });
      }
    }
    config.columns.forEach((column, index) => {
      const header = headers[offset + index];
      if (!header) return;
      const label = header.textContent.trim();
      header.innerHTML = "";
      const button = document.createElement("button");
      button.type = "button";
      button.className = "crud-sort-button";
      button.dataset.sortColumn = column.name;
      button.setAttribute("aria-label", `Poredaj po: ${label}`);
      button.textContent = label;
      header.append(button);
      header.classList.add("crud-sortable");
      button.addEventListener("click", () => {
        if (sortColumn === column.name) sortDirection = sortDirection === "asc" ? "desc" : "asc";
        else {
          sortColumn = column.name;
          sortDirection = "asc";
        }
        headers.forEach((item) => {
          item.classList.remove("crud-sort-active");
          item.removeAttribute("aria-sort");
          item.querySelector(".crud-sort-indicator")?.remove();
        });
        header.classList.add("crud-sort-active");
        header.setAttribute("aria-sort", sortDirection === "asc" ? "ascending" : "descending");
        const indicator = document.createElement("span");
        indicator.className = "crud-sort-indicator";
        indicator.textContent = sortDirection === "asc" ? " ▲" : " ▼";
        indicator.setAttribute("aria-hidden", "true");
        header.querySelector(".crud-sort-button")?.append(indicator);
        load();
      });
    });
  }

  fieldsContainer.innerHTML = config.fields.map((field) => {
    const required = field.required ? "required" : "";
    const options = (field.options || []).map((option) => {
      const value = typeof option === "string" ? option : option.value;
      const label = typeof option === "string" ? option : option.label;
      return `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`;
    }).join("");
    if (field.type === "textarea") return `<div class="${field.full ? "col-12" : "col-md-6"}"><label class="form-label">${field.label}</label><textarea class="form-control" name="${field.name}" ${required}></textarea></div>`;
    if (field.type === "select") {
      const emptyOption = field.optionsFrom ? `<option value="">Odaberite...</option>` : "";
      return `<div class="${field.full ? "col-12" : "col-md-6"}"><label class="form-label">${field.label}</label><select class="form-control" name="${field.name}" ${required}>${emptyOption}${options}</select></div>`;
    }
    if (field.type === "multiselect") {
      return `<div class="${field.full ? "col-12" : "col-md-6"}"><label class="form-label">${field.label}</label><select class="form-select" name="${field.name}" multiple ${required}>${options}</select></div>`;
    }
    if (field.type === "datalist") {
      const datalistId = `${field.name}-options`;
      const datalist = `<datalist id="${datalistId}">${options}</datalist>`;
      return `<div class="${field.full ? "col-12" : "col-md-6"}"><label class="form-label">${field.label}</label><input class="form-control" name="${field.name}" type="text" list="${datalistId}" ${required}>${datalist}</div>`;
    }
    const min = field.min !== undefined ? ` min="${escapeHtml(field.min)}"` : "";
    const step = field.step !== undefined ? ` step="${escapeHtml(field.step)}"` : "";
    return `<div class="${field.full ? "col-12" : "col-md-6"}"><label class="form-label">${field.label}</label><input class="form-control" name="${field.name}" type="${field.type || "text"}"${min}${step} ${required}></div>`;
  }).join("");

  for (const field of config.fields.filter((item) => item.optionsFrom)) {
    ErpApi.get(`/api/${field.optionsFrom}`)
      .then((response) => {
        const select = form.elements[field.name];
        const firstOption = field.type === "multiselect" ? null : select.options[0];
        select.replaceChildren(...(firstOption ? [firstOption] : []));
        for (const item of response[field.optionsKey] || response.items || []) {
          const option = document.createElement("option");
          option.value = item._id;
          option.textContent = field.optionLabel ? field.optionLabel(item) : item.name;
          select.append(option);
        }
        document.querySelector("#category-filter")?.addEventListener("change", load);
      })
      .catch((error) => flash(error.message));
  }

  function valueFor(item, field) {
    const value = item[field.name];
    if (value && typeof value === "object" && value._id) return String(value._id);
    if (value && typeof value === "object" && value.$numberDecimal !== undefined) return value.$numberDecimal;
    if (value && typeof value === "object" && typeof value.toString === "function") return value.toString();
    return value ?? "";
  }

  async function load() {
    try {
      const params = new URLSearchParams({ archived: "false" });
      if (search?.value) params.set("search", search.value);
      if (viewFilter?.value) params.set("view", viewFilter.value);
      if (config.filters) {
        for (const [key, value] of Object.entries(config.filters())) if (value) params.set(key, value);
      }
      const data = await ErpApi.get(`/api/${config.resource}?${params}`);
      const items = sortItems(data.items || []);
      config.onLoaded?.(items);
      if (config.selection) {
        visibleItems = new Map(items.map((item) => [String(item._id), item]));
        for (const item of items) {
          const id = String(item._id);
          if (!selected.has(id)) continue;
          const value = config.selection.value(item);
          if (value === null) selected.delete(id);
          else selected.set(id, value);
        }
        persistSelection();
        updateSelectionTotal();
      }
      tableBody.innerHTML = items.map((item) => `
        <tr>
          ${config.selection ? `<td><input class="form-check-input crud-select" type="checkbox" data-id="${escapeHtml(item._id)}" aria-label="Odaberi ${escapeHtml(item.name)}" ${selected.has(String(item._id)) ? "checked" : ""} ${config.selection.value(item) === null ? "disabled" : ""}></td>` : ""}
          ${config.columns.map((column) => `<td>${escapeHtml(column.format
            ? column.format(item[column.name], item)
            : currencyFields.has(column.name)
              ? window.formatErpCurrency(item[column.name])
              : (valueFor(item, { name: column.name }) || "-"))}</td>`).join("")}
          <td class="text-nowrap">
            ${config.actions?.filter((action) => (!action.when || action.when(item)) && (!action.managerOnly || canWrite())).map((action) => action.compact
              ? `<button class="btn btn-sm btn-outline-secondary compact-action custom-action" data-action="${escapeHtml(action.name)}" data-id="${escapeHtml(item._id)}" title="${escapeHtml(action.label)}" aria-label="${escapeHtml(action.label)}"><i class="bi bi-${escapeHtml(action.icon || "three-dots")}"></i></button>`
              : `<button class="btn btn-sm btn-outline-secondary custom-action me-1" data-action="${escapeHtml(action.name)}" data-id="${escapeHtml(item._id)}" title="${escapeHtml(action.label)}">${escapeHtml(action.label)}</button>`).join("") || ""}
            ${canWrite() ? `<button class="btn btn-sm btn-outline-primary edit" data-id="${escapeHtml(item._id)}" title="Uredi"><i class="bi bi-pencil"></i></button>
            <button class="btn btn-sm btn-outline-danger archive" data-id="${escapeHtml(item._id)}" title="Arhiviraj"><i class="bi bi-archive"></i></button>` : ""}
            ${canDelete() ? `<button class="btn btn-sm btn-outline-danger delete-record" data-id="${escapeHtml(item._id)}" title="Trajno obriši" aria-label="Trajno obriši"><i class="bi bi-trash"></i></button>` : ""}
          </td>
        </tr>
      `).join("") || `<tr><td colspan="${config.columns.length + 1 + (config.selection ? 1 : 0)}" class="text-center text-muted py-4">Nema zapisa.</td></tr>`;
    } catch (error) {
      flash(error.message);
    }
  }

  tableBody?.addEventListener("change", (event) => {
    const checkbox = event.target.closest(".crud-select");
    if (!config.selection || !checkbox) return;
    const item = visibleItems.get(checkbox.dataset.id);
    if (!item) return;
    const value = config.selection.value(item);
    if (checkbox.checked && value !== null) selected.set(checkbox.dataset.id, value);
    else selected.delete(checkbox.dataset.id);
    persistSelection();
    updateSelectionTotal();
  });

  document.querySelector("#new-button")?.addEventListener("click", () => {
    if (!canWrite()) return flash("Nemate ovlasti za izmjenu podataka.");
    state.editingId = null;
    form.reset();
    config.onNew?.();
    document.querySelector("#crud-modal-title").textContent = `Novi zapis: ${config.title}`;
    modal?.show();
  });

  tableBody?.addEventListener("click", async (event) => {
    const edit = event.target.closest(".edit");
    const archive = event.target.closest(".archive");
    const deleteRecord = event.target.closest(".delete-record");
    const action = event.target.closest(".custom-action");
    try {
    if (action) {
      const item = (await ErpApi.get(`/api/${config.resource}/${action.dataset.id}`)).item;
      await config.onAction?.(action.dataset.action, item, { reload: load, flash });
    }
    if (edit) {
      if (!canWrite()) return flash("Nemate ovlasti za izmjenu podataka.");
      const data = await ErpApi.get(`/api/${config.resource}/${edit.dataset.id}`);
      const item = data.item;
      state.editingId = item._id;
      for (const field of config.fields) {
        const input = form.elements[field.name];
        if (input && field.type !== "file") {
          if (field.type === "multiselect") {
            const selectedIds = new Set((item[field.name] || []).map((value) => String(value?._id || value)));
            for (const option of input.options) option.selected = selectedIds.has(option.value);
            continue;
          }
          const value = valueFor(item, field);
          input.value = field.type === "date" && value ? String(value).slice(0, 10)
            : field.type === "datetime-local" && value ? new Date(value).toISOString().slice(0, 16)
              : value;
        }
      }
      await config.onEdit?.(item);
      document.querySelector("#crud-modal-title").textContent = `Uredi: ${config.title}`;
      modal?.show();
    }
    if (archive && confirm("Arhivirati ovaj zapis?")) {
      if (!canWrite()) return flash("Nemate ovlasti za arhiviranje podataka.");
      await ErpApi.patch(`/api/${config.resource}/${archive.dataset.id}/archive`);
      selected.delete(archive.dataset.id);
      persistSelection();
      updateSelectionTotal();
      load();
    }
    if (deleteRecord && confirm(config.deleteConfirmation || "Trajno obrisati ovaj zapis? Ova se radnja ne može poništiti. Broj će biti dostupan za novi dokument.")) {
      if (!canDelete()) return flash("Nemate ovlasti za brisanje podataka.");
      await ErpApi.post(`/api/${config.resource}/${deleteRecord.dataset.id}/permanent-delete`, {});
      selected.delete(deleteRecord.dataset.id);
      persistSelection();
      updateSelectionTotal();
      flash("Zapis je trajno obrisan.", "success");
      load();
    }
    } catch (error) {
      flash(error.message);
    }
  });

  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!canWrite()) return flash("Nemate ovlasti za spremanje podataka.");
    let body = Object.fromEntries(new FormData(form));
    try {
    if (config.transform) body = config.transform(body);
    for (const field of config.fields) {
      if (field.type === "select" && field.optionsFrom && body[field.name] === "") {
        body[field.name] = null;
      }
      if (field.type === "multiselect") {
        body[field.name] = Array.from(form.elements[field.name].selectedOptions, (option) => option.value);
      }
      if (field.type === "number" && body[field.name] !== "") body[field.name] = Number(body[field.name]);
      if (field.type === "checkbox") body[field.name] = form.elements[field.name].checked;
    }
    if (config.upload) delete body[config.upload];
    if (config.upload && form.elements[config.upload]) {
      const data = new FormData();
      for (const [key, value] of Object.entries(body)) {
        if (value !== undefined && value !== null) data.append(key, String(value));
      }
      const file = form.elements[config.upload].files[0];
      if (file) data.append(config.upload, file);
      if (state.editingId) {
        await ErpApi.put(`/api/${config.resource}/${state.editingId}`, body);
      }
      else await ErpApi.post(`/api/${config.resource}`, data);
    } else if (state.editingId) await ErpApi.put(`/api/${config.resource}/${state.editingId}`, body);
    else await ErpApi.post(`/api/${config.resource}`, body);
    modal?.hide();
    load();
    } catch (error) {
      flash(error.message);
    }
  });

  search?.addEventListener("input", () => window.clearTimeout(state.searchTimer) || (state.searchTimer = window.setTimeout(load, 150)));
  viewFilter?.addEventListener("change", load);
  window.addEventListener("erp:auth", () => {
    if (!canWrite()) document.querySelector("#new-button")?.setAttribute("hidden", "");
    load();
  });
  if (window.currentUser && !canWrite()) document.querySelector("#new-button")?.setAttribute("hidden", "");
  setupSortableHeaders();
  load();
};
