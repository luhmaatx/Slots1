"use strict";
const { readFileSync } = require("node:fs");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const test = require("node:test");

const app = readFileSync(require.resolve("../app.js"), "utf8");
const css = readFileSync(require.resolve("../style.css"), "utf8");
function cases() {
  const element = () => ({
    children: [], attrs: {}, custom: {}, classes: new Set(), textContent: "",
    setAttribute(n, v) { this.attrs[n] = v; },
    append(...items) { this.children.push(...items); },
    classList: {
      add(...classes) { this.owner.classes ??= new Set(); classes.forEach(c => this.owner.classes.add(c)); },
      toggle(c, value) { if (value) this.owner.classes.add(c); else this.owner.classes.delete(c); },
    },
    style: { setProperty(name, value) { this.owner.custom[name] = value; } },
  });
  function createElement() {
    const node = element();
    node.classList.owner = node;
    node.style.owner = node;
    return node;
  }
  const context = vm.createContext({
    document: { createElement },
    fmt: number => number.toLocaleString("en-US"),
  });
  vm.runInContext(app.slice(app.indexOf("const firstClassAirports"), app.indexOf("function renderVaultDrawer")), context);
  return (index, name, award, reveal = false) => {
    const button = createElement();
    context.renderFirstClassCase(button, index, name, award, reveal);
    return button;
  };
}

test("all six destination labels sit on distinct existing case artwork", () => {
  const render = cases();
  const names = ["Paris", "Dubai", "Monaco", "Maldives", "Milan", "St. Barts"];
  const airports = ["CDG", "DXB", "NCE", "MLE", "MXP", "SBH"];
  for (const [i, name] of names.entries()) {
    const button = render(i, name);
    const [art, tag] = button.children;
    assert.equal(art.children[3].textContent, airports[i]);
    assert.equal(art.custom["--case-position"], (i % 3) * 50 + "% " + Math.floor(i / 3) * 100 + "%");
    assert.equal(tag.textContent, name);
    assert.equal(button.attrs["aria-label"], "Choose " + name);
    assert.equal(art.children.length, 4);
  }
});

test("zero and positive server awards reveal without making old reveals animate again", () => {
  const render = cases();
  const fresh = render(0, "Paris", 0, true);
  assert.equal(fresh.children[0].children[4].textContent, "+0");
  assert.equal(fresh.classes.has("first-class-reveal"), true);
  const restored = render(5, "St. Barts", 1250);
  assert.equal(restored.attrs["aria-label"], "St. Barts, 1,250 KillaCoins");
  assert.equal(restored.children[0].children[4].textContent, "+1,250");
  assert.equal(restored.classes.has("first-class-reveal"), false);
});

test("the belt uses CSS motion, a pause control, and system reduced motion", () => {
  assert.match(css, /animation:first-baggage-treads/);
  assert.match(css, /first-belt-paused::before/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)[\s\S]*?#bonusChoices::before/);
  assert.match(app, /api\([\s\S]*?"\/api\/themed\/bonus\/pick"[\s\S]*?\{ id: bonus\.id, choice \}/);
});
