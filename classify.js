// First iteration: every filled line item is set to this class.
// Change this name to match a span.rowTextLabel title in the class popover.
const DESIRED_STORE = "Pembina South 7094";

// QBO renders two variants of the same class combobox:
// - lazy_klass-value-quickfill_ACCOUNT_N__textField before the widget hydrates
// - klass-value-quickfill_ACCOUNT_N__textField after it hydrates
const CLASS_FIELD_TESTID =
  /^(?:lazy_)?klass-value-quickfill_ACCOUNT_(\d+)__textField$/;

const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_INTERVAL_MS = 25;

function listClassFields(doc) {
  const fields = [
    ...doc.querySelectorAll(
      '[data-testid*="klass-value-quickfill_ACCOUNT_"][data-testid$="__textField"]',
    ),
  ];
  return fields
    .filter((field) => CLASS_FIELD_TESTID.test(field.getAttribute("data-testid") || ""))
    .sort((a, b) => classFieldIndex(a) - classFieldIndex(b));
}

// The last class combobox is the empty "add a line" row. Count the rows and skip it.
function classFieldsToClassify(doc) {
  const fields = listClassFields(doc);
  return fields.slice(0, -1);
}

function findOpenClassMenu(doc, field) {
  const menuId = field.getAttribute("aria-controls");
  if (!menuId) return null;
  const menu = doc.getElementById(menuId);
  if (!menu) return null;
  if (!menu.querySelector("span.rowTextLabel[data-id][title]")) return null;
  return menu;
}

function findStoreOption(menu, storeName) {
  for (const label of menu.querySelectorAll("[role='option']")) {
    const title = label.getAttribute("title") || "";
    const text = (label.textContent || "").replace(/\s+/g, " ").trim();
    console.log(`[classify] title: ${title} text: ${text}`);
    if (title === storeName || text === storeName) {
      return label.closest("[role='option']") || label;
    }
  }
  return null;
}

async function classifyLineItems(doc, options = {}) {
  console.log("[classify] Starting main code - classifyLineItems");
  const storeName = options.storeName ?? DESIRED_STORE;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const intervalMs = options.intervalMs ?? DEFAULT_INTERVAL_MS;
  const fields = classFieldsToClassify(doc);
  const classified = [];

  console.log("[classify] about to iterate through rows (from within classifyLineItems)");

  for (const field of fields) {
    if (false) {
      field.click();
    } else {
      console.log("[classify] clicking on a row's class name entry -- skipping it, though.")
    }
    const menu = await waitFor(
      () => findOpenClassMenu(doc, field),
      timeoutMs,
      intervalMs,
      `Class popover did not open for ${fieldTestId(field)}`,
    );
    const option = findStoreOption(menu, storeName);
    if (!option) {
      const available = [...menu.querySelectorAll("span.rowTextLabel")]
        .map((label) => label.getAttribute("title"))
        .filter(Boolean);
      throw new Error(
        `Store "${storeName}" was not in the class list for ${fieldTestId(field)}. Found: ${available.join(", ")}`,
      );
    }
    clickOption(option);
    await dismissClassMenu(doc, field, timeoutMs, intervalMs);
    classified.push(fieldTestId(field));
  }

  return { storeName, classified };
}

function classFieldIndex(field) {
  const match = CLASS_FIELD_TESTID.exec(field.getAttribute("data-testid") || "");
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

function fieldTestId(field) {
  return field.getAttribute("data-testid") || "(unknown class field)";
}

function clickOption(option) {
  console.log(`[classify] option being clicked -- skipping it, though. option: ${option}`); 
  return false;
  const view = option.ownerDocument.defaultView;
  const init = { bubbles: true, cancelable: true, view, button: 0 };
  for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
    const usePointer = type.startsWith("pointer") && typeof view.PointerEvent === "function";
    const EventCtor = usePointer ? view.PointerEvent : view.MouseEvent;
    option.dispatchEvent(new EventCtor(type, init));
  }
}

async function dismissClassMenu(doc, field, timeoutMs, intervalMs) {
  console.log(`[classify] dismissClassMenu being done -- skipping it, though`);
  return false;
  if (!findOpenClassMenu(doc, field)) return;
  const view = doc.defaultView;
  field.dispatchEvent(
    new view.KeyboardEvent("keydown", {
      key: "Escape",
      code: "Escape",
      bubbles: true,
      cancelable: true,
    }),
  );
  await waitFor(
    () => !findOpenClassMenu(doc, field),
    timeoutMs,
    intervalMs,
    `Class popover did not close for ${fieldTestId(field)}`,
  );
}

function waitFor(read, timeoutMs, intervalMs, timeoutMessage) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      let value;
      try {
        value = read();
      } catch (error) {
        reject(error);
        return;
      }
      if (value) {
        resolve(value);
        return;
      }
      if (Date.now() - started >= timeoutMs) {
        reject(new Error(timeoutMessage));
        return;
      }
      setTimeout(tick, intervalMs);
    };
    tick();
  });
}

function whenLineItemsReady(doc) {
  let started = false;
  const tryStart = () => {
    if (started) return true;
    if (listClassFields(doc).length === 0) return false;
    started = true;
    classifyLineItems(doc).catch((error) => {
      console.error("[Classify]", error);
    });
    return true;
  };

  if (tryStart() || !doc.body) return;

  const observer = new MutationObserver(() => {
    if (tryStart()) observer.disconnect();
  });
  observer.observe(doc.body, { childList: true, subtree: true });
}

globalThis.Classify = {
  DESIRED_STORE,
  listClassFields,
  classFieldsToClassify,
  findOpenClassMenu,
  findStoreOption,
  classifyLineItems,
	processPage,
};

console.log("[classify] Running classify.js");

async function processPage() {
  console.log("[classify] processPage is running");
  const doc = document;
  if (listClassFields(doc).length === 0) {
    console.error("[classify] no items found to process, are you on the right page?");
    return { ok: false, reason: "no-line-items" };
  }

  console.log("[classify] running the main code");
  try {
    const result = await classifyLineItems(doc);
    console.log("[classify] finished", result);
    return { ok: true, classified: result.classified };
  } catch (error) {
    console.error("[classify]", error);
    return { ok: false, reason: String(error) };
  }
}

// Runs in the content script, where document is the QBO tab.
if (typeof browser !== "undefined" && browser.runtime?.onMessage) {
  browser.runtime.onMessage.addListener((message) => {
    if (!message || message.type !== "classify") return;

    console.log(`[classify] received message! message: ${message}`, { "message": message })
    return processPage();
  });
}

// test('test', async ({ page }) => {
//   await page.getByRole('button', { name: 'BDPQ Services Ltd.' }).click();
//   await page.locator('a').filter({ hasText: 'Chason Foods Inc.' }).click();
//   await page.getByRole('searchbox', { name: 'Search' }).click();
//   await page.getByRole('searchbox', { name: 'Search' }).fill('31567010');
//   await page.getByRole('button', { name: 'Transactions, Bill 31567010,' }).click();
//   await page.getByTestId('klass-value-quickfill_ACCOUNT_1__textField').click();
//   await page.getByRole('option', { name: 'Albert North' }).click();
// });
