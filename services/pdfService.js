const PDFDocument = require("pdfkit");
const BusinessSettings = require("../models/BusinessSettings");
const fs = require("fs");
const path = require("path");
const { resolveStoredFilePath } = require("../utils/storage");
const { registerPdfFonts } = require("./pdfFonts");

function formatEuro(value) {
  const number = value?.toString ? Number(value.toString()) : Number(value || 0);
  return new Intl.NumberFormat("hr-HR", { style: "currency", currency: "EUR" }).format(number);
}

function formatDate(value) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("hr-HR").format(new Date(value));
}

async function addDocumentHeader(doc, title, number, businessSnapshot, documentWarning) {
  const settings = businessSnapshot || await BusinessSettings.findOne();
  const logo = settings?.logoPath ? resolveStoredFilePath(settings.logoPath) : null;
  if (logo && fs.existsSync(logo)) {
    doc.image(logo, 50, 42, { fit: [54, 54] });
  }
  const left = logo && fs.existsSync(logo) ? 115 : 50;
  doc.font("ErpSans-Bold").fontSize(20).text(settings?.name || "Elektro obrt", left, 45);
  doc.font("ErpSans").fontSize(9).fillColor("#4b5563")
    .text(settings?.ownerName || "", left, 70)
    .text([settings?.address, settings?.postalCode, settings?.city].filter(Boolean).join(", "), left, 84)
    .text([settings?.phone, settings?.email].filter(Boolean).join(" | "), left, 98);
  doc.fillColor("#111827").font("ErpSans-Bold").fontSize(16).text(title, 380, 45, { width: 160, align: "right" });
  doc.font("ErpSans").fontSize(10).text(number, 380, 68, { width: 160, align: "right" });
  doc.moveTo(50, 125).lineTo(545, 125).strokeColor("#d1d5db").stroke();
  doc.fillColor("#111827");
  if (documentWarning) {
    doc.roundedRect(50, 134, 495, 22, 4).fill("#fee2e2");
    doc.font("ErpSans-Bold").fontSize(10).fillColor("#991b1b")
      .text(documentWarning, 58, 140, { width: 479, align: "center" });
    doc.fillColor("#111827");
  }
}

function addTable(doc, items, y) {
  const columns = [
    { label: "Opis", x: 50, width: 220 },
    { label: "Kol.", x: 270, width: 55 },
    { label: "Jed. cijena", x: 325, width: 90 },
    { label: "Iznos", x: 415, width: 130 },
  ];
  doc.font("ErpSans-Bold").fontSize(9);
  columns.forEach((column) => doc.text(column.label, column.x, y, { width: column.width }));
  doc.moveTo(50, y + 14).lineTo(545, y + 14).strokeColor("#d1d5db").stroke();

  let rowY = y + 22;
  doc.font("ErpSans").fontSize(9);
  for (const item of items) {
    const quantity = item.quantity?.toString ? item.quantity.toString() : item.quantity;
    const price = item.unitPrice?.toString ? item.unitPrice.toString() : item.unitPrice;
    const total = item.lineTotal?.toString ? item.lineTotal.toString() : item.lineTotal;
    doc.text(item.name || item.description || "-", 50, rowY, { width: 220 });
    doc.text(String(quantity || 0), 270, rowY, { width: 55 });
    doc.text(formatEuro(price), 325, rowY, { width: 90 });
    doc.text(formatEuro(total), 415, rowY, { width: 130, align: "right" });
    rowY += 24;
  }
  return rowY;
}

async function createBusinessDocument(title, number, client, items, totals, extra = {}) {
  const doc = new PDFDocument({ margin: 50, size: "A4" });
  registerPdfFonts(doc);
  await addDocumentHeader(doc, title, number, extra.businessSnapshot, extra.documentWarning);
  const clientTop = extra.documentWarning ? 166 : 145;
  doc.font("ErpSans-Bold").fontSize(11).text("Klijent", 50, clientTop);
  doc.font("ErpSans").fontSize(10)
    .text(client?.name || extra.clientName || "-", 50, clientTop + 15)
    .text([client?.address, client?.postalCode, client?.city].filter(Boolean).join(", "), 50, clientTop + 29)
    .text([client?.oib, client?.email, client?.phone].filter(Boolean).join(" | "), 50, clientTop + 43);
  const tableY = addTable(doc, items || [], extra.documentWarning ? 240 : 220);
  doc.moveTo(350, tableY + 10).lineTo(545, tableY + 10).strokeColor("#d1d5db").stroke();
  doc.font("ErpSans").fontSize(9)
    .text("Osnovica", 350, tableY + 22, { width: 80 })
    .text(formatEuro(totals?.subtotal), 430, tableY + 22, { width: 115, align: "right" })
    .text(`PDV (${totals?.taxRate?.toString ? totals.taxRate.toString() : totals?.taxRate || 0}%)`, 350, tableY + 36, { width: 80 })
    .text(formatEuro(totals?.taxAmount), 430, tableY + 36, { width: 115, align: "right" });
  doc.font("ErpSans").fontSize(10).text("Ukupno", 350, tableY + 50, { width: 80 });
  doc.font("ErpSans-Bold").text(formatEuro(totals?.total), 430, tableY + 50, { width: 115, align: "right" });
  const settings = extra.businessSnapshot || await BusinessSettings.findOne();
  if (settings?.iban) {
    doc.font("ErpSans").fontSize(9).fillColor("#4b5563")
      .text(`IBAN: ${settings.iban}${settings.bank ? ` | ${settings.bank}` : ""}`, 50, tableY + 76);
  }
  doc.font("ErpSans").fontSize(9).fillColor("#4b5563")
    .text(extra.footer || "Dokument je izračunat putem aplikacije i podliježe provjeri izdavatelja.", 50, 740, { width: 495, align: "center" });
  doc.end();
  return doc;
}

module.exports = { createBusinessDocument, formatEuro, formatDate };
