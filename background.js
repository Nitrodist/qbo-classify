console.log("[classify] background.js running");

const POPUP_URL = browser.runtime.getURL("popup/popup.html");
const POPUP_WIDTH = 360;
const POPUP_HEIGHT = 640;

const SOURCE_TAB_KEY = "classifySourceTabId";

let popupWindowId = null;
let sourceTabId = null;

browser.windows.onRemoved.addListener((windowId) => {
  if (windowId === popupWindowId) popupWindowId = null;
});

async function rememberSourceTab(tab) {
  if (tab?.id == null) return;
  sourceTabId = tab.id;
  await browser.storage.session.set({ [SOURCE_TAB_KEY]: tab.id });
}

async function rememberedTabId() {
  if (sourceTabId != null) return sourceTabId;
  const stored = await browser.storage.session.get(SOURCE_TAB_KEY);
  sourceTabId = stored[SOURCE_TAB_KEY] ?? null;
  return sourceTabId;
}

browser.runtime.onMessage.addListener((message) => {
  if (message?.type !== "classify-target") return;
  return rememberedTabId().then((tabId) => ({ tabId }));
});

// A toolbar popup closes as soon as it loses focus, including when the file
// dialog opens. A separate window stays open, so the chosen file can stick.
async function openClassifyWindow(tab) {
  await rememberSourceTab(tab);
  if (popupWindowId != null) {
    try {
      await browser.windows.update(popupWindowId, { focused: true, state: "normal" });
      return;
    } catch {
      popupWindowId = null;
    }
  }

  const existing = await browser.windows.getAll({ populate: true, windowTypes: ["popup"] });
  const found = existing.find((win) => win.tabs?.some((tab) => tab.url === POPUP_URL));
  if (found) {
    popupWindowId = found.id;
    await browser.windows.update(found.id, { focused: true, state: "normal" });
    return;
  }

  const created = await browser.windows.create({
    url: POPUP_URL,
    type: "popup",
    width: POPUP_WIDTH,
    height: POPUP_HEIGHT,
    focused: true,
  });
  popupWindowId = created.id;
}

browser.action.onClicked.addListener((tab) => {
  openClassifyWindow(tab).catch((error) => {
    console.error("[classify] could not open the form", error);
  });
});
