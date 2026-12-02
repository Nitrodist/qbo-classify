import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { JSDOM } from "jsdom";

const root = path.resolve(import.meta.dirname, "..");

function createStorage() {
  const data = new Map();
  return {
    data,
    async get(key) {
      return { [key]: data.get(key) };
    },
    async set(values) {
      for (const [key, value] of Object.entries(values)) data.set(key, structuredClone(value));
    },
  };
}

function loadPopup(storage) {
  const html = readFileSync(path.join(root, "popup/popup.html"), "utf8").replace(
    '<script src="popup.js"></script>',
    `<script>${readFileSync(path.join(root, "popup/popup.js"), "utf8")}</script>`,
  );
  return new JSDOM(html, {
    runScripts: "dangerously",
    url: "https://example.test/popup.html",
    beforeParse(window) {
      window.browser = { storage: { session: storage } };
    },
  });
}

async function whenReady(read) {
  const started = Date.now();
  while (Date.now() - started < 2000) {
    if (read()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("timed out waiting for the popup form");
}

test("form choices survive a closed popup", async () => {
  const storage = createStorage();
  const first = loadPopup(storage);
  const view = first.window;
  const document = view.document;
  await whenReady(() => document.documentElement.dataset.classifyReady === "true");

  const client = document.querySelector("#client");
  const store = document.querySelector("#store");
  client.value = "RC Foods";
  client.dispatchEvent(new view.Event("change", { bubbles: true }));
  store.value = "7094";
  store.dispatchEvent(new view.Event("change", { bubbles: true }));

  const pst = document.querySelector("#pst");
  pst.value = "PST (MB)";
  pst.dispatchEvent(new view.Event("input", { bubbles: true }));

  const gst = document.querySelector("#gst");
  gst.value = "GST @ 5%";
  gst.dispatchEvent(new view.Event("input", { bubbles: true }));

  await whenReady(() => storage.data.get("classifyForm")?.store === "7094" && storage.data.get("classifyForm")?.gst === "GST @ 5%");

  first.window.close();

  const second = loadPopup(storage);
  const restored = second.window.document;
  await whenReady(() => restored.querySelector("#client").value === "RC Foods");

  assert.equal(restored.querySelector("#store").value, "7094");
  assert.deepEqual(
    [...restored.querySelector("#store").options].map((option) => option.value),
    ["", "1187", "7094", "26056", "26060", "40700"],
  );
  assert.equal(restored.querySelector("#pst").value, "PST (MB)");
  assert.equal(restored.querySelector("#gst").value, "GST @ 5%");
  assert.equal(restored.querySelector("#client").classList.contains("is-blank"), false);
  assert.equal(restored.querySelector("#store").classList.contains("is-blank"), false);
});
