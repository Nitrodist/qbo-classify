console.log("[classify] background.js running");

const POPUP_URL = browser.runtime.getURL("popup/popup.html");
const POPUP_WIDTH = 360;
const POPUP_HEIGHT = 640;

let popupWindowId = null;

browser.windows.onRemoved.addListener((windowId) => {
  if (windowId === popupWindowId) popupWindowId = null;
});

// A toolbar popup closes as soon as it loses focus, including when the file
// dialog opens. A separate window stays open, so the chosen file can stick.
async function openClassifyWindow() {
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

browser.action.onClicked.addListener(() => {
  openClassifyWindow().catch((error) => {
    console.error("[classify] could not open the form", error);
  });
});
