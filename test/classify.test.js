import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { JSDOM, VirtualConsole } from "jsdom";
import "../classify.js";

const { DESIRED_STORE, classifyLineItems, listClassFields } = globalThis.Classify;

const root = path.resolve(import.meta.dirname, "..");
const fullPagePath = path.join(root, "full_page_clean.html");
const popupPath = path.join(root, "popup_data_clean.html");

function assertFixturePresent(filePath) {
  assert.ok(
    existsSync(filePath),
    `Missing ${filePath}. Save this QBO HTML locally before running tests. It is gitignored and is not committed.`,
  );
}

test("saved QBO HTML fixtures are present", () => {
  assertFixturePresent(fullPagePath);
  assertFixturePresent(popupPath);
});

test("classifies every line item except the blank row", { timeout: 180_000 }, async () => {
  assertFixturePresent(fullPagePath);
  assertFixturePresent(popupPath);

  const popupHtml = readFileSync(popupPath, "utf8");
  const storeTitles = readStoreTitles(popupHtml);
  assert.ok(
    storeTitles.includes(DESIRED_STORE),
    `Hardcoded store "${DESIRED_STORE}" is not in ${popupPath}`,
  );

  const dom = loadBill(readFileSync(fullPagePath, "utf8"));
  const document = dom.window.document;
  const fields = listClassFields(document);
  const testIds = fields.map((field) => field.getAttribute("data-testid"));
  assert.deepEqual(testIds, [
    "lazy_klass-value-quickfill_ACCOUNT_1__textField",
    "lazy_klass-value-quickfill_ACCOUNT_2__textField",
    "lazy_klass-value-quickfill_ACCOUNT_3__textField",
    "klass-value-quickfill_ACCOUNT_4__textField",
    "klass-value-quickfill_ACCOUNT_5__textField",
    "lazy_klass-value-quickfill_ACCOUNT_6__textField",
  ]);

  const blank = fields.at(-1);
  const blankTestId = blank.getAttribute("data-testid");
  assert.equal(blank.value, "");

  const log = installClassPopover(document, popupHtml);
  const result = await classifyLineItems(document);

  const classifiedFields = fields.slice(0, -1);
  const classifiedTestIds = classifiedFields.map((field) => field.getAttribute("data-testid"));
  assert.deepEqual(result.classified, classifiedTestIds);
  assert.equal(result.storeName, DESIRED_STORE);
  assert.equal(log.some((entry) => entry.testId === blankTestId), false);
  assert.equal(blank.value, "");
  assertSequence(log, classifiedTestIds, storeTitles);

  for (const field of classifiedFields) {
    assert.equal(field.value, DESIRED_STORE);
    assert.equal(field.getAttribute("aria-expanded"), "false");
  }
  assert.equal(document.querySelector("span.rowTextLabel"), null);
});

function readStoreTitles(popupHtml) {
  const popup = new JSDOM(popupHtml);
  return [...popup.window.document.querySelectorAll("span.rowTextLabel")].map((label) =>
    label.getAttribute("title"),
  );
}

function loadBill(html) {
  const virtualConsole = new VirtualConsole();
  virtualConsole.on("jsdomError", () => {});
  return new JSDOM(stripScriptsAndStyles(html), {
    virtualConsole,
    url: "https://qbo.intuit.com/app/bill",
  });
}

function stripScriptsAndStyles(html) {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");
}

// QBO is not running. A click on a class field opens popup_data_clean.html a
// moment later, and choosing a row writes that store back into the field.
function installClassPopover(document, popupHtml, openDelayMs = 40) {
  const template = new JSDOM(popupHtml).window.document.querySelector("ul[role='listbox']");
  assert.ok(template, "popup HTML has no class listbox");
  const menuHtml = template.outerHTML;
  const log = [];
  let openTimer = null;

  document.addEventListener("click", (event) => {
    const field = classFieldFrom(event.target);
    if (field) {
      const testId = field.getAttribute("data-testid");
      log.push({ type: "click-field", testId });
      clearTimeout(openTimer);
      openTimer = setTimeout(() => {
        removeClassMenus(document);
        const menu = menuFromHtml(document, menuHtml);
        const menuId = field.getAttribute("aria-controls");
        if (menuId) menu.id = menuId;
        if (field.id) menu.setAttribute("aria-labelledby", field.id);
        field.setAttribute("aria-expanded", "true");
        document.body.appendChild(menu);
        log.push({
          type: "open",
          testId,
          labels: [...menu.querySelectorAll("span.rowTextLabel")].map((label) =>
            label.getAttribute("title"),
          ),
        });
      }, openDelayMs);
      return;
    }

    const chosen = chosenStore(event.target);
    if (!chosen || !chosen.option.isConnected) return;
    const { option, title } = chosen;
    const menu = option.closest("ul[role='listbox']");
    const fieldId = menu?.getAttribute("aria-labelledby");
    const openField = fieldId ? document.getElementById(fieldId) : null;
    if (openField) {
      openField.value = title;
      openField.setAttribute("aria-expanded", "false");
    }
    menu?.remove();
    log.push({ type: "select", testId: openField?.getAttribute("data-testid") ?? null, title });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    for (const menu of classMenus(document)) {
      const fieldId = menu.getAttribute("aria-labelledby");
      const field = fieldId ? document.getElementById(fieldId) : null;
      field?.setAttribute("aria-expanded", "false");
      menu.remove();
      log.push({ type: "dismiss", testId: field?.getAttribute("data-testid") ?? null });
    }
  });

  return log;
}

function classFieldFrom(target) {
  const field = target?.closest?.("input[data-testid]");
  if (!field) return null;
  const testId = field.getAttribute("data-testid") || "";
  if (!/^(?:lazy_)?klass-value-quickfill_ACCOUNT_\d+__textField$/.test(testId)) return null;
  return field;
}

function chosenStore(target) {
  const option = target?.closest?.("ul[role='listbox'] [role='option']");
  const label = option?.querySelector("span.rowTextLabel");
  const title = label?.getAttribute("title");
  if (!option || !title) return null;
  return { option, title };
}

function classMenus(document) {
  return [...document.querySelectorAll("ul[role='listbox']")].filter((menu) =>
    menu.querySelector("span.rowTextLabel"),
  );
}

function removeClassMenus(document) {
  for (const menu of classMenus(document)) menu.remove();
}

function menuFromHtml(document, menuHtml) {
  const holder = document.createElement("div");
  holder.innerHTML = menuHtml;
  const menu = holder.firstElementChild;
  assert.ok(menu, "could not rebuild the class popover");
  return menu;
}

function assertSequence(log, testIds, storeTitles) {
  let cursor = 0;
  for (const testId of testIds) {
    const clicked = log.findIndex(
      (entry, index) => index >= cursor && entry.type === "click-field" && entry.testId === testId,
    );
    const opened = log.findIndex(
      (entry, index) => index > clicked && entry.type === "open" && entry.testId === testId,
    );
    const selected = log.findIndex(
      (entry, index) =>
        index > opened &&
        entry.type === "select" &&
        entry.testId === testId &&
        entry.title === DESIRED_STORE,
    );
    assert.ok(clicked !== -1, `class field was not clicked: ${testId}`);
    assert.ok(opened > clicked, `popover did not open after clicking ${testId}`);
    assert.ok(selected > opened, `store was not chosen after the popover opened for ${testId}`);
    assert.deepEqual(log[opened].labels, storeTitles);
    cursor = selected + 1;
  }
}
