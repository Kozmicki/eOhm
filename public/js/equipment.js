const equipmentMoney = new Intl.NumberFormat("hr-HR", {
  style: "currency",
  currency: "EUR",
});

function equipmentPrice(item) {
  const raw = item.purchasePrice?.$numberDecimal ?? item.purchasePrice;
  if (raw === null || raw === undefined || raw === "") return null;
  const price = Number(raw);
  return Number.isFinite(price) ? price : null;
}

initCrud({
  resource: "equipment",
  title: "Oprema",
  sortable: true,
  fields: [
    { name: "name", label: "Naziv", required: true },
    { name: "manufacturer", label: "Proizvođač" },
    { name: "model", label: "Model" },
    { name: "serialNumber", label: "Serijski broj" },
    { name: "purchaseDate", label: "Datum kupnje", type: "date" },
    { name: "purchasePrice", label: "Nabavna cijena", type: "number", step: "0.01" },
    { name: "warrantyUntil", label: "Jamstvo do", type: "date" },
    { name: "condition", label: "Stanje", type: "select", options: ["novo", "ispravno", "za servis", "izvan uporabe"] },
    { name: "location", label: "Lokacija" },
    { name: "serviceNotes", label: "Napomene servisa", type: "textarea", full: true },
  ],
  columns: [
    { name: "name" },
    { name: "manufacturer" },
    { name: "model" },
    { name: "serialNumber" },
    { name: "purchasePrice", format: (_, item) => {
      const price = equipmentPrice(item);
      return price === null ? "Cijena nije valjana" : equipmentMoney.format(price);
    } },
    { name: "condition" },
    { name: "location" },
  ],
  selection: {
    value: equipmentPrice,
    totalSelector: "#selected-total",
    formatTotal: (total) => equipmentMoney.format(total),
  },
});
