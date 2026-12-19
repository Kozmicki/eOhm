const fs = require("node:fs");
const path = require("node:path");

function fontPairs() {
  if (process.platform === "darwin") {
    return [
      {
        regular: "/System/Library/Fonts/Supplemental/Arial.ttf",
        bold: "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
      },
    ];
  }
  if (process.platform === "win32") {
    const windowsFonts = path.join(process.env.WINDIR || "C:\\Windows", "Fonts");
    return [
      { regular: path.join(windowsFonts, "arial.ttf"), bold: path.join(windowsFonts, "arialbd.ttf") },
      { regular: path.join(windowsFonts, "calibri.ttf"), bold: path.join(windowsFonts, "calibrib.ttf") },
    ];
  }
  return [
    {
      regular: "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
      bold: "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    },
    {
      regular: "/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf",
      bold: "/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf",
    },
    {
      regular: "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
      bold: "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    },
    {
      regular: "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
      bold: "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
    },
  ];
}

function registerPdfFonts(doc) {
  const pair = fontPairs().find(({ regular, bold }) => fs.existsSync(regular) && fs.existsSync(bold));
  if (!pair) {
    throw new Error("Nije pronađen podržani font za PDF. Instalirajte Arial, DejaVu Sans, Liberation Sans ili Noto Sans.");
  }
  doc.registerFont("ErpSans", pair.regular);
  doc.registerFont("ErpSans-Bold", pair.bold);
  return doc;
}

module.exports = { registerPdfFonts };
