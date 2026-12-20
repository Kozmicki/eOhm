const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(require.resolve("../public/js/theme.js"), "utf8");

function createPage(storage) {
  const listeners = {};
  const documentListeners = {};
  const status = { textContent: "" };
  const root = {
    attributes: {},
    setAttribute(name, value) { this.attributes[name] = value; },
    getAttribute(name) { return this.attributes[name]; },
  };
  const buttons = ["light", "dark"].map((theme) => ({
    dataset: { themeChoice: theme },
    attributes: {},
    classList: { toggle(name, selected) { this[name] = selected; } },
    setAttribute(name, value) { this.attributes[name] = value; },
    addEventListener(name, callback) { this[name] = callback; },
  }));
  const context = {
    localStorage: storage,
    document: {
      documentElement: root,
      querySelector: (selector) => selector === "#theme-status" ? status : null,
      querySelectorAll: (selector) => selector === "[data-theme-choice]" ? buttons : [],
      addEventListener: (name, callback) => { documentListeners[name] = callback; },
    },
    console: { warn() {} },
    addEventListener: (name, callback) => { listeners[name] = callback; },
  };
  context.window = context;
  vm.runInNewContext(source, context);
  documentListeners.DOMContentLoaded();
  return { root, buttons, status, listeners };
}

test("theme choice is saved, restored and synchronized between tabs", () => {
  const saved = new Map();
  const storage = { getItem: (key) => saved.get(key) || null, setItem: (key, value) => saved.set(key, value) };
  const page = createPage(storage);
  assert.equal(page.root.getAttribute("data-bs-theme"), "light");
  assert.equal(page.buttons[0].attributes["aria-pressed"], "true");
  page.buttons[1].click();
  assert.equal(saved.get("electron-theme"), "dark");
  assert.equal(page.root.getAttribute("data-bs-theme"), "dark");
  assert.equal(page.buttons[1].attributes["aria-pressed"], "true");
  const nextPage = createPage(storage);
  assert.equal(nextPage.root.getAttribute("data-bs-theme"), "dark");
  nextPage.buttons[0].click();
  page.listeners.storage({ key: "electron-theme", newValue: "light" });
  assert.equal(page.root.getAttribute("data-bs-theme"), "light");
});

test("theme save errors are visible and do not claim a saved change", () => {
  const page = createPage({ getItem: () => null, setItem() { throw new Error("blocked"); } });
  page.buttons[1].click();
  assert.equal(page.root.getAttribute("data-bs-theme"), "light");
  assert.match(page.status.textContent, /nije moguće spremiti/);
});

test("theme is loaded before the body on every application page", () => {
  const pages = path.join(__dirname, "../public/pages");
  const files = [path.join(__dirname, "../public/index.html"), ...fs.readdirSync(pages).filter((file) => file.endsWith(".html")).map((file) => path.join(pages, file))];
  for (const file of files) {
    const html = fs.readFileSync(file, "utf8");
    const script = html.indexOf('<script src="/js/theme.js"></script>');
    assert.ok(script >= 0 && script < html.indexOf("</head>"), `${file} must load the theme in the head`);
  }
});
