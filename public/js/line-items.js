window.initLineItems = function initLineItems(containerId, { catalogueSearch = false } = {}) {
  const container = document.getElementById(containerId);
  const list = container.querySelector("[data-items-list]");
  const addButton = container.querySelector("[data-add-item]");
  const addMaterialButton = container.querySelector("[data-add-material]");
  let services = [];
  const searchedRows = new WeakSet();
  const materialStock = new Map();
  const originalMaterialQuantities = new Map();
  const readDecimal = (value) => value && typeof value === "object" && value.$numberDecimal !== undefined
    ? value.$numberDecimal
    : value ?? "";
  const categoryDescriptions = {
    "elektroinstalacije": "Polaganje instalacija, kutija i vodova za elektroopreme.",
    "kućne elektroinstalacije": "Ugradnja i izvođenje elektroinstalacija u stambenim objektima.",
    "industrijske instalacije": "Napojni i instalacijski radovi u industrijskim objektima.",
    "mrežne instalacije": "LAN, TV, SAT i druge komunikacijske instalacije.",
    "pametne instalacije": "Pametna upravljanja, automatizacija i povezana oprema.",
    "završna montaža": "Montaža prekidača, utičnica, rasvjete i završne opreme.",
    "rasvjeta": "Dobava i ugradnja unutarnjih i vanjskih rasvjetnih sustava.",
    "razvodni ormari": "Izrada, montaža i priključivanje razvodnih ormara i osigurača.",
    "ispitivanje i mjerenje": "Mjerenja zaštite, električnih parametara i ispravnosti instalacije.",
    "dolazak i organizacija": "Dolazak na lokaciju, premještanja, organizacija i administrativni radovi.",
    "tv i sat instalacije": "Ugradnja i podešavanje TV, SAT i prijemnih sustava.",
    "priključivanje uređaja": "Priključivanje kućanskih, industrijskih i tehničkih uređaja.",
    "video nadzor": "Montaža kamera, DVR/NVR sustava i prenosa snimaka.",
    "solarni sustavi": "Projekti, montaža i priključivanje solarnih sustava i baterija.",
    "uzemljenje i zaštita": "Izvedba uzemljenja i zaštite od prenapona i munje.",
    "servis i održavanje": "Servisiranje, popravci i preventivno održavanje instalacija.",
    "napojni vodovi": "Polaganje i priključivanje napojnih i energetskih vodova.",
    "portafoni i videointerfoni": "Ugradnja, spajanje i podešavanje portafona i videointerfona.",
    "protuprovalni sustavi": "Montaža alarma, senzora i protuprovalne opreme.",
    "kontrola pristupa": "Čitači, brave, interfoni i sustavi kontrole ulaska.",
    "protupožarni sustavi": "Detektori, dojave i protupožarna signalizacija.",
    "punjači za električna vozila": "Montaža i priključivanje EV punjača.",
    "demontaža": "Demontaža instalacija, opreme i elektro dijelova.",
    "kompletne instalacije": "Kompletno projektiranje i izvođenje elektroinstalacija.",
    "administracija": "Dokumentacija, prijave, nacrti i administrativni poslovi.",
    "knauf i suhozidne pregrade": "Elektro radovi u Knauf pregradama: utori, bužiri, kutije i priključci prije i poslije zatvaranja ploča.",
    "knauf spušteni stropovi": "Električne instalacije u spuštenim Knauf stropovima: rasvjeta, kabeli, kutije, otvori i nosači.",
    "knauf obloge i obodna zaštita": "Priprema i priključivanje utičnica, razvodnih ormara, rasvjete i uređaja u Knauf oblogama.",
    "knauf fasade i vanjske obloge": "Vanjski elektroradovi u Knauf fasadama: rasvjeta, kamere, EV punjači, LED natpisi i solarni prolazi.",
  };

  function categoryDescription(category) {
    const description = categoryDescriptions[String(category || "").trim().toLocaleLowerCase("hr")];
    return description || (category ? `Usluge iz kategorije ${category}.` : "");
  }

  function refreshCategoryOptions(categorySelect) {
    const selected = categorySelect.value;
    categorySelect.replaceChildren(new Option("Sve kategorije", ""));
    for (const category of [...new Set(services.map((service) => service.category).filter(Boolean))].sort()) {
      categorySelect.add(new Option(`${category} — ${categoryDescription(category)}`, category));
    }
    if ([...categorySelect.options].some((option) => option.value === selected)) categorySelect.value = selected;
  }

  function normalizeSearch(value) {
    return String(value || "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase("hr")
      .trim();
  }

  function refreshServiceOptions(categorySelect, serviceSelect, searchInput, searchResults) {
    const selected = serviceSelect.value;
    serviceSelect.replaceChildren(new Option("Ručna stavka", ""));
    const search = normalizeSearch(searchInput?.value);
    const matches = searchResults || services.filter((item) => {
      if (categorySelect.value && item.category !== categorySelect.value) return false;
      if (!search) return true;
      return [item.name, item.description, item.category]
        .some((value) => normalizeSearch(value).includes(search));
    });
    const results = searchInput?.closest(".line-item-row")?.querySelector(".service-search-results");
    if (results) {
      results.replaceChildren();
      results.hidden = !search;
      if (!search) {
        for (const service of matches) {
          const description = String(service.description || "").trim();
          const label = description
            ? `${service.name}${service.category ? ` (${service.category})` : ""} — ${description}`
            : `${service.name}${service.category ? ` (${service.category})` : ""}`;
          serviceSelect.add(new Option(label, service._id));
        }
        if ([...serviceSelect.options].some((option) => option.value === selected)) serviceSelect.value = selected;
        return;
      }
      for (const service of catalogueSearch ? matches : matches.slice(0, 8)) {
        const result = document.createElement("button");
        result.type = "button";
        result.className = "list-group-item list-group-item-action text-start";
        result.dataset.serviceId = service._id;
        const title = document.createElement("strong");
        title.className = "service-search-result-name d-block";
        title.textContent = service.name;
        const description = document.createElement("span");
        description.className = "service-search-result-description d-block";
        description.textContent = service.description || service.category || "";
        result.append(title, description);
        results.append(result);
      }
      if (!matches.length) {
        const empty = document.createElement("div");
        empty.className = "service-search-empty";
        empty.textContent = "Nema usluga koje odgovaraju pretrazi.";
        results.append(empty);
      }
    }
    for (const service of matches) {
      const description = String(service.description || "").trim();
      const label = description
        ? `${service.name}${service.category ? ` (${service.category})` : ""} — ${description}`
        : `${service.name}${service.category ? ` (${service.category})` : ""}`;
      serviceSelect.add(new Option(label, service._id));
    }
    if ([...serviceSelect.options].some((option) => option.value === selected)) serviceSelect.value = selected;
  }

  function addRow(item = {}) {
    const row = document.createElement("div");
    row.className = "line-item-row row g-2 align-items-end border-bottom py-2";
    const integerQuantity = /^\d+$/.test(String(readDecimal(item.quantity))) ? String(readDecimal(item.quantity)) : "1";

    const categoryLabel = document.createElement("label");
    categoryLabel.className = "form-label small";
    categoryLabel.textContent = "Kategorija";
    const categorySelect = document.createElement("select");
    categorySelect.className = "form-select category-select";
    const categoryDescriptionText = document.createElement("div");
    categoryDescriptionText.className = "form-text category-description";
    const updateCategoryDescription = () => {
      categoryDescriptionText.textContent = categoryDescription(categorySelect.value);
    };
    const serviceLabel = document.createElement("label");
    serviceLabel.className = "form-label small";
    serviceLabel.textContent = "Usluga iz cjenika";
    const serviceSearch = document.createElement("input");
    serviceSearch.type = "search";
    serviceSearch.className = "form-control form-control-sm service-search mb-2";
    serviceSearch.placeholder = "Pretraži usluge po nazivu ili opisu";
    const searchResults = document.createElement("div");
    searchResults.className = "list-group service-search-results mb-2";
    searchResults.hidden = true;
    const serviceSelect = document.createElement("select");
    serviceSelect.className = "form-select service-select d-none";
    let searchTimer;
    let searchVersion = 0;

    function searchServices() {
      if (!catalogueSearch) {
        refreshServiceOptions(categorySelect, serviceSelect, serviceSearch);
        return;
      }
      if (!normalizeSearch(serviceSearch.value)) {
        searchResults.hidden = true;
        searchResults.replaceChildren();
        return;
      }
      searchedRows.add(row);
      const version = ++searchVersion;
      window.clearTimeout(searchTimer);
      searchResults.hidden = true;
      searchTimer = window.setTimeout(async () => {
        const params = new URLSearchParams({ archived: "false" });
        if (serviceSearch.value) params.set("search", serviceSearch.value);
        if (categorySelect.value) params.set("category", categorySelect.value);
        try {
          const response = await ErpApi.get(`/api/services?${params}`);
          if (version !== searchVersion) return;
          const items = response.items || [];
          const known = new Map(services.map((service) => [String(service._id), service]));
          for (const service of items) known.set(String(service._id), service);
          services = [...known.values()];
          refreshCategoryOptions(categorySelect);
          refreshServiceOptions(categorySelect, serviceSelect, serviceSearch, items);
        } catch (error) {
          if (version === searchVersion) window.showErpMessage?.(error.message);
        }
      }, 150);
    }

    refreshCategoryOptions(categorySelect);
    refreshServiceOptions(categorySelect, serviceSelect, serviceSearch);
    if (item.category) categorySelect.value = item.category;
    refreshServiceOptions(categorySelect, serviceSelect, serviceSearch);
    updateCategoryDescription();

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
    serviceColumn.append(categoryLabel, categorySelect, categoryDescriptionText, serviceLabel, serviceSearch, searchResults, serviceSelect);
    row.prepend(serviceColumn);

    const serviceId = item.service && (item.service._id || item.service);
    if (serviceId) {
      const selected = services.find((service) => service._id === serviceId);
      if (selected) {
        categorySelect.value = selected.category || item.category || "";
        refreshServiceOptions(categorySelect, serviceSelect, serviceSearch);
      }
      serviceSelect.value = serviceId;
    }
    categorySelect.addEventListener("change", () => {
      searchServices();
      updateCategoryDescription();
    });
    serviceSearch.addEventListener("input", () => {
      searchServices();
    });
    serviceSearch.addEventListener("focus", () => {
      searchServices();
    });
    serviceSearch.addEventListener("click", () => {
      searchServices();
    });
    serviceSearch.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        searchVersion += 1;
        window.clearTimeout(searchTimer);
        searchResults.hidden = true;
      }
    });
    searchResults.addEventListener("click", (event) => {
      const result = event.target.closest("[data-service-id]");
      if (!result) return;
      const selected = services.find((service) => service._id === result.dataset.serviceId);
      if (!selected) return;
      searchVersion += 1;
      window.clearTimeout(searchTimer);
      serviceSearch.value = selected.name;
      serviceSelect.value = selected._id;
      if (selected.category) categorySelect.value = selected.category;
      searchResults.hidden = true;
      refreshServiceOptions(categorySelect, serviceSelect, serviceSearch);
      serviceSelect.value = selected._id;
      cells[0].value = selected.name;
      cells[1].value = selected.description || "";
      cells[2].value = selected.unit;
      cells[4].value = readDecimal(selected.laborPrice);
      searchResults.hidden = true;
      addRow();
      const nextSearch = list.lastElementChild?.querySelector(".service-search");
      nextSearch?.focus();
    });
    serviceSelect.addEventListener("change", () => {
      const selected = services.find((service) => service._id === serviceSelect.value);
      if (!selected) return;
      if (selected.category) categorySelect.value = selected.category;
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

  function updateMaterialMaximums() {
    const rows = [...list.querySelectorAll(".material-row")];
    for (const row of rows) {
      const id = row.dataset.materialId;
      if (!id || !materialStock.has(id)) continue;
      const other = rows.filter((entry) => entry !== row && entry.dataset.materialId === id)
        .reduce((sum, entry) => sum + (Number(entry.querySelector('[name="quantity"]').value) || 0), 0);
      const available = Math.max(0, materialStock.get(id) + (originalMaterialQuantities.get(id) || 0) - other);
      row.querySelector('[name="quantity"]').max = String(available);
      row.querySelector(".material-stock").textContent = `Dostupno: ${available}`;
    }
  }

  function rememberMaterial(material) {
    const stock = Number(readDecimal(material.quantity));
    if (!Number.isSafeInteger(stock) || stock < 0) throw new Error("Neispravno stanje zalihe materijala.");
    materialStock.set(String(material._id), stock);
  }

  function addMaterialRow(item = {}) {
    const row = document.createElement("div");
    row.className = "line-item-row material-row row g-2 align-items-end border-bottom py-2";
    row.dataset.materialId = String(item.material?._id || item.material || "");
    const column = document.createElement("div");
    column.className = "col-md-3 material-search-column";
    const label = document.createElement("label");
    label.className = "form-label small";
    label.textContent = "Materijal iz skladišta";
    const search = document.createElement("input");
    search.type = "search";
    search.className = "form-control form-control-sm mb-2";
    search.placeholder = "Pretraži naziv, šifru ili proizvođača";
    search.value = item.name || "";
    const results = document.createElement("div");
    results.className = "list-group service-search-results mb-2";
    results.hidden = true;
    const stock = document.createElement("div");
    stock.className = "form-text material-stock";
    column.append(label, search, results, stock);
    row.append(column);

    const controls = [
      ["name", "Naziv", "text", item.name || "", "col-md-3"],
      ["description", "Opis", "text", item.description || "", "col-md-2"],
      ["unit", "Jedinica", "text", item.unit || "komad", "col-md-1"],
      ["quantity", "Količina", "number", readDecimal(item.quantity) || "1", "col-md-1"],
      ["unitPrice", "Prodajna cijena (€)", "number", readDecimal(item.unitPrice) || "0", "col-md-1"],
      ["discountPercent", "Popust %", "number", readDecimal(item.discountPercent) || "0", "col-md-1"],
    ];
    for (const [name, title, type, value, width] of controls) {
      const wrapper = document.createElement("div");
      wrapper.className = width;
      const fieldLabel = document.createElement("label");
      fieldLabel.className = "form-label small";
      fieldLabel.textContent = title;
      const input = document.createElement("input");
      input.className = "form-control item-field";
      input.name = name;
      input.type = type;
      input.value = value;
      if (name === "quantity") { input.min = "1"; input.step = "1"; input.required = true; }
      if (name === "unitPrice") { input.min = "0"; input.step = "0.01"; input.readOnly = true; }
      if (name === "discountPercent") { input.min = "0"; input.max = "100"; input.step = "0.01"; }
      wrapper.append(fieldLabel, input);
      row.append(wrapper);
    }
    let timer;
    let version = 0;
    let matches = [];
    function searchMaterials() {
      if (!search.value.trim()) {
        version += 1;
        window.clearTimeout(timer);
        results.hidden = true;
        results.replaceChildren();
        return;
      }
      const current = ++version;
      window.clearTimeout(timer);
      results.hidden = true;
      timer = window.setTimeout(async () => {
        const params = new URLSearchParams({ archived: "false" });
        if (search.value) params.set("search", search.value);
        try {
          const response = await ErpApi.get(`/api/materials?${params}`);
          if (current !== version) return;
          matches = response.items || [];
          results.replaceChildren();
          for (const material of matches) {
            rememberMaterial(material);
            const button = document.createElement("button");
            button.type = "button";
            button.className = "list-group-item list-group-item-action text-start";
            button.dataset.materialId = material._id;
            const name = document.createElement("strong");
            name.className = "service-search-result-name d-block";
            name.textContent = material.name;
            const details = document.createElement("span");
            details.className = "service-search-result-description d-block";
            details.textContent = [material.code, material.manufacturer, `Zaliha: ${readDecimal(material.quantity)} ${material.unit}`, `Prodajna cijena: ${window.formatErpCurrency?.(material.salePrice) || `${readDecimal(material.salePrice)} €`}`].filter(Boolean).join(" · ");
            button.append(name, details);
            results.append(button);
          }
          updateMaterialMaximums();
          if (!matches.length) {
            const empty = document.createElement("div");
            empty.className = "service-search-empty";
            empty.textContent = "Nema materijala koji odgovara pretrazi.";
            results.append(empty);
          }
          results.hidden = false;
        } catch (error) {
          if (current === version) window.showErpMessage?.(error.message);
        }
      }, 150);
    }
    search.addEventListener("focus", searchMaterials);
    search.addEventListener("click", searchMaterials);
    search.addEventListener("input", () => {
      if (row.dataset.materialId && search.value !== row.querySelector('[name="name"]').value) {
        row.dataset.materialId = "";
        row.querySelector('[name="name"]').value = "";
        row.querySelector('[name="quantity"]').removeAttribute("max");
        stock.textContent = "";
        updateMaterialMaximums();
      }
      searchMaterials();
    });
    search.addEventListener("keydown", (event) => {
      if (event.key === "Escape") { version += 1; window.clearTimeout(timer); results.hidden = true; }
    });
    results.addEventListener("click", (event) => {
      const button = event.target.closest("[data-material-id]");
      if (!button) return;
      const selected = matches.find((material) => String(material._id) === button.dataset.materialId);
      if (!selected) return;
      version += 1;
      window.clearTimeout(timer);
      row.dataset.materialId = String(selected._id);
      search.value = selected.name;
      row.querySelector('[name="name"]').value = selected.name;
      row.querySelector('[name="unit"]').value = selected.unit;
      row.querySelector('[name="unitPrice"]').value = readDecimal(selected.salePrice);
      results.hidden = true;
      updateMaterialMaximums();
    });
    row.querySelector('[name="quantity"]').addEventListener("input", updateMaterialMaximums);
    const removeColumn = document.createElement("div");
    removeColumn.className = "col-md-1";
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn btn-outline-danger w-100";
    remove.setAttribute("aria-label", "Ukloni materijal");
    remove.innerHTML = '<i class="bi bi-x-lg"></i>';
    remove.addEventListener("click", () => { row.remove(); updateMaterialMaximums(); });
    removeColumn.append(remove);
    row.append(removeColumn);
    list.append(row);
    if (row.dataset.materialId) {
      ErpApi.get(`/api/materials/${encodeURIComponent(row.dataset.materialId)}`)
        .then((response) => { rememberMaterial(response.item); updateMaterialMaximums(); })
        .catch((error) => window.showErpMessage?.(error.message));
    }
    return row;
  }

  function getItems() {
    return [...list.querySelectorAll(".line-item-row")].map((row) => {
      const value = (name) => row.querySelector(`[name="${name}"]`).value.trim();
      const material = row.dataset.materialId;
      const service = row.querySelector(".service-select")?.value;
      if (row.className.split(" ").includes("material-row") && !material && row.querySelector('[type="search"]').value.trim()) {
        throw new Error("Odaberite materijal iz skladišta.");
      }
      return {
        ...(service ? { service } : {}),
        ...(material ? { material, isMaterial: true } : {}),
        category: row.querySelector(".category-select")?.value || "",
        name: value("name"),
        description: value("description"),
        unit: value("unit"),
        quantity: value("quantity"),
        unitPrice: value("unitPrice"),
        discountPercent: value("discountPercent") || "0",
      };
    }).filter((item) => item.name);
  }

  function setItems(items, { reserved = false } = {}) {
    list.replaceChildren();
    originalMaterialQuantities.clear();
    for (const item of items || []) {
      if (item.material) {
        const id = String(item.material?._id || item.material);
        if (reserved) originalMaterialQuantities.set(id, (originalMaterialQuantities.get(id) || 0) + Number(readDecimal(item.quantity)));
        addMaterialRow(item);
      } else addRow(item);
    }
  }

  function setOfferLocked(locked) {
    list.querySelectorAll("input, select, button").forEach((control) => {
      control.disabled = Boolean(locked);
    });
    const addButton = container.querySelector("[data-add-item]");
    if (addButton) addButton.disabled = Boolean(locked);
    if (addMaterialButton) addMaterialButton.disabled = Boolean(locked);
  }

  addButton.addEventListener("click", () => {
    addRow();
    list.lastElementChild?.querySelector(".service-search")?.focus();
  });
  addMaterialButton?.addEventListener("click", () => {
    const row = addMaterialRow();
    row.querySelector('[type="search"]')?.focus();
  });
  ErpApi.get(catalogueSearch ? "/api/services?archived=false" : "/api/services?active=true&archived=false")
    .then((response) => {
      const known = new Map((response.items || []).map((service) => [String(service._id), service]));
      for (const service of services) known.set(String(service._id), service);
      services = [...known.values()];
      for (const row of list.querySelectorAll(".line-item-row")) {
        const categorySelect = row.querySelector(".category-select");
        const serviceSelect = row.querySelector(".service-select");
        const serviceSearch = row.querySelector(".service-search");
        if (!categorySelect || !serviceSelect) continue;
        refreshCategoryOptions(categorySelect);
        if (!searchedRows.has(row)) refreshServiceOptions(categorySelect, serviceSelect, serviceSearch);
      }
    })
    .catch((error) => window.showErpMessage?.(error.message));

  return { addRow, getItems, setItems, setOfferLocked, reset: () => { list.replaceChildren(); originalMaterialQuantities.clear(); } };
};
