window.initLineItems = function initLineItems(containerId) {
  const container = document.getElementById(containerId);
  const list = container.querySelector("[data-items-list]");
  const addButton = container.querySelector("[data-add-item]");
  let services = [];
  const readDecimal = (value) => value && typeof value === "object" && value.$numberDecimal !== undefined
    ? value.$numberDecimal
    : value ?? "";

  function refreshCategoryOptions(categorySelect) {
    const selected = categorySelect.value;
    categorySelect.replaceChildren(new Option("Sve kategorije", ""));
    for (const category of [...new Set(services.map((service) => service.category).filter(Boolean))].sort()) {
      categorySelect.add(new Option(category, category));
    }
    if ([...categorySelect.options].some((option) => option.value === selected)) categorySelect.value = selected;
  }

  function refreshSubcategoryOptions(categorySelect, subcategorySelect) {
    const selected = subcategorySelect.value;
    subcategorySelect.replaceChildren(new Option("Sve podkategorije", ""));
    const subcategories = [...new Set(
      services
        .filter((service) => !categorySelect.value || service.category === categorySelect.value)
        .map((service) => service.subcategory)
        .filter(Boolean)
    )].sort();
    for (const subcategory of subcategories) subcategorySelect.add(new Option(subcategory, subcategory));
    if ([...subcategorySelect.options].some((option) => option.value === selected)) subcategorySelect.value = selected;
  }

  function refreshServiceOptions(categorySelect, subcategorySelect, serviceSelect, searchInput) {
    const selected = serviceSelect.value;
    const search = String(searchInput?.value || "").trim().toLocaleLowerCase("hr");
    serviceSelect.replaceChildren(new Option("Ručna stavka", ""));
    for (const service of services.filter((item) =>
      (!categorySelect.value || item.category === categorySelect.value)
      && (!subcategorySelect.value || item.subcategory === subcategorySelect.value)
      && (!search || [item.name, item.category, item.subcategory, item.description]
        .filter(Boolean).join(" ").toLocaleLowerCase("hr").includes(search))
    )) {
      serviceSelect.add(new Option(`${service.name} (${[service.category, service.subcategory].filter(Boolean).join(" / ")})`, service._id));
    }
    if ([...serviceSelect.options].some((option) => option.value === selected)) serviceSelect.value = selected;
  }

  function addRow(item = {}) {
    const row = document.createElement("div");
    row.className = "line-item-row row g-2 align-items-end border-bottom py-2";
    const quantityValue = readDecimal(item.quantity);
    const integerQuantity = /^\d+$/.test(String(quantityValue)) ? String(quantityValue) : "1";
    const categoryLabel = document.createElement("label");
    categoryLabel.className = "form-label small";
    categoryLabel.textContent = "Kategorija";
    const categorySelect = document.createElement("select");
    categorySelect.className = "form-select category-select";
    const allCategories = document.createElement("option");
    allCategories.value = "";
    allCategories.textContent = "Sve kategorije";
    categorySelect.append(allCategories);
    const subcategoryLabel = document.createElement("label");
    subcategoryLabel.className = "form-label small";
    subcategoryLabel.textContent = "Podkategorija";
    const subcategorySelect = document.createElement("select");
    subcategorySelect.className = "form-select subcategory-select";
    const allSubcategories = document.createElement("option");
    allSubcategories.value = "";
    allSubcategories.textContent = "Sve podkategorije";
    subcategorySelect.append(allSubcategories);
    const searchLabel = document.createElement("label");
    searchLabel.className = "form-label small";
    searchLabel.textContent = "Pretraži usluge";
    const searchInput = document.createElement("input");
    searchInput.type = "search";
    searchInput.className = "form-control form-control-sm service-search";
    searchInput.placeholder = "Naziv, kategorija ili opis";
    const serviceLabel = document.createElement("label");
    serviceLabel.className = "form-label small";
    serviceLabel.textContent = "Usluga iz cjenika";
    const serviceSelect = document.createElement("select");
    serviceSelect.className = "form-select service-select";
    refreshCategoryOptions(categorySelect);
    refreshSubcategoryOptions(categorySelect, subcategorySelect);
    refreshServiceOptions(categorySelect, subcategorySelect, serviceSelect, searchInput);
    if (item.category) categorySelect.value = item.category;
    if (item.subcategory) subcategorySelect.value = item.subcategory;
    refreshSubcategoryOptions(categorySelect, subcategorySelect);
    refreshServiceOptions(categorySelect, subcategorySelect, serviceSelect, searchInput);

    const controls = [
      ["name", "Naziv stavke", "text", item.name || "", "col-md-3"],
      ["description", "Opis", "text", item.description || "", "col-md-2"],
      ["unit", "Jedinica", "text", item.unit || "komad", "col-md-1"],
      ["quantity", "Količina", "number", integerQuantity, "col-md-1"],
      ["unitPrice", "Cijena (€)", "number", readDecimal(item.unitPrice) || "0", "col-md-1"],
      ["discountPercent", "Popust %", "number", readDecimal(item.discountPercent) || "0", "col-md-1"],
    ];
    const cells = [];
    for (const [name, label, type, value, width] of controls) {
      const column = document.createElement("div");
      column.className = width;
      const fieldLabel = document.createElement("label");
      fieldLabel.className = "form-label small";
      fieldLabel.textContent = label;
      const input = document.createElement("input");
      input.className = "form-control item-field";
      input.name = name;
      input.type = type;
      input.value = value;
      if (type === "number") {
        input.min = name === "discountPercent" ? "0" : name === "quantity" ? "1" : "0";
        input.step = name === "quantity" ? "1" : "0.01";
      }
      column.append(fieldLabel, input);
      row.append(column);
      cells.push(input);
    }
    const serviceColumn = document.createElement("div");
    serviceColumn.className = "col-md-3";
    serviceColumn.append(categoryLabel, categorySelect, subcategoryLabel, subcategorySelect, searchLabel, searchInput, serviceLabel, serviceSelect);
    row.prepend(serviceColumn);
    const serviceId = item.service && (item.service._id || item.service);
    if (serviceId) {
      const selected = services.find((service) => service._id === serviceId);
      if (selected) {
        categorySelect.value = selected.category || item.category || "";
        subcategorySelect.value = selected.subcategory || item.subcategory || "";
        refreshSubcategoryOptions(categorySelect, subcategorySelect);
        refreshServiceOptions(categorySelect, subcategorySelect, serviceSelect, searchInput);
      }
      serviceSelect.value = serviceId;
    }
    categorySelect.addEventListener("change", () => {
      subcategorySelect.value = "";
      refreshSubcategoryOptions(categorySelect, subcategorySelect);
      refreshServiceOptions(categorySelect, subcategorySelect, serviceSelect, searchInput);
    });
    subcategorySelect.addEventListener("change", () => {
      refreshServiceOptions(categorySelect, subcategorySelect, serviceSelect, searchInput);
    });
    searchInput.addEventListener("input", () => {
      refreshServiceOptions(categorySelect, subcategorySelect, serviceSelect, searchInput);
    });
    serviceSelect.addEventListener("change", () => {
      const selected = services.find((service) => service._id === serviceSelect.value);
      if (!selected) return;
      if (selected.category) categorySelect.value = selected.category;
      if (selected.subcategory) subcategorySelect.value = selected.subcategory;
      cells[0].value = selected.name;
      cells[1].value = selected.description || "";
      cells[2].value = selected.unit;
      cells[4].value = readDecimal(selected.laborPrice);
    });
    const removeColumn = document.createElement("div");
    removeColumn.className = "col-md-1";
    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "btn btn-outline-danger w-100";
    removeButton.setAttribute("aria-label", "Ukloni stavku");
    removeButton.innerHTML = '<i class="bi bi-x-lg"></i>';
    removeButton.addEventListener("click", () => row.remove());
    removeColumn.append(removeButton);
    row.append(removeColumn);
    list.append(row);
  }

  function getItems() {
    return [...list.querySelectorAll(".line-item-row")].map((row) => {
      const value = (name) => row.querySelector(`[name="${name}"]`).value.trim();
      const service = row.querySelector(".service-select").value;
      const category = row.querySelector(".category-select").value;
      const subcategory = row.querySelector(".subcategory-select").value;
      return {
        ...(service ? { service } : {}),
        category,
        subcategory,
        name: value("name"),
        description: value("description"),
        unit: value("unit"),
        quantity: value("quantity"),
        unitPrice: value("unitPrice"),
        discountPercent: value("discountPercent") || "0",
      };
    }).filter((item) => item.name);
  }

  function setItems(items) {
    list.replaceChildren();
    for (const item of items || []) addRow(item);
  }

  addButton.addEventListener("click", () => addRow());
  ErpApi.get("/api/services?active=true&archived=false")
    .then((response) => {
      services = response.items || [];
      for (const row of list.querySelectorAll(".line-item-row")) {
        const categorySelect = row.querySelector(".category-select");
        const subcategorySelect = row.querySelector(".subcategory-select");
        const serviceSelect = row.querySelector(".service-select");
        const searchInput = row.querySelector(".service-search");
        refreshCategoryOptions(categorySelect);
        refreshSubcategoryOptions(categorySelect, subcategorySelect);
        refreshServiceOptions(categorySelect, subcategorySelect, serviceSelect, searchInput);
      }
    })
    .catch((error) => window.showErpMessage?.(error.message));

  return { addRow, getItems, setItems, reset: () => list.replaceChildren() };
};
