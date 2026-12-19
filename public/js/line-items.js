window.initLineItems = function initLineItems(containerId) {
  const container = document.getElementById(containerId);
  const list = container.querySelector("[data-items-list]");
  const addButton = container.querySelector("[data-add-item]");
  let services = [];
  const readDecimal = (value) => value && typeof value === "object" && value.$numberDecimal !== undefined
    ? value.$numberDecimal
    : value ?? "";

  function addRow(item = {}) {
    const row = document.createElement("div");
    row.className = "line-item-row row g-2 align-items-end border-bottom py-2";
    const quantityValue = readDecimal(item.quantity);
    const integerQuantity = /^\d+$/.test(String(quantityValue)) ? String(quantityValue) : "1";
    const serviceLabel = document.createElement("label");
    serviceLabel.className = "form-label small";
    serviceLabel.textContent = "Usluga iz cjenika";
    const serviceSelect = document.createElement("select");
    serviceSelect.className = "form-select service-select";
    const manual = document.createElement("option");
    manual.value = "";
    manual.textContent = "Ručna stavka";
    serviceSelect.append(manual);
    for (const service of services) {
      const option = document.createElement("option");
      option.value = service._id;
      option.textContent = `${service.name} (${service.category})`;
      serviceSelect.append(option);
    }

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
    serviceColumn.className = "col-md-2";
    serviceColumn.append(serviceLabel, serviceSelect);
    row.prepend(serviceColumn);
    const serviceId = item.service && (item.service._id || item.service);
    if (serviceId) serviceSelect.value = serviceId;
    serviceSelect.addEventListener("change", () => {
      const selected = services.find((service) => service._id === serviceSelect.value);
      if (!selected) return;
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
      return {
        ...(service ? { service } : {}),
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
    .then((response) => { services = response.items || []; })
    .catch((error) => window.showErpMessage?.(error.message));

  return { addRow, getItems, setItems, reset: () => list.replaceChildren() };
};
