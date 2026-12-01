console.log("[classify] background.js running");

// The toolbar button lives in the background page. That page has its own
// document, so the click is forwarded to the content script in the QBO tab.
browser.action.onClicked.addListener(async (tab) => {
  console.log("[classify] toolbar button clicked", tab.id, tab.url);
  if (tab.id == null) {
    console.error("[classify] no active tab");
    return;
  }

  try {
    const response = await browser.tabs.sendMessage(tab.id, { type: "classify" });
    console.log("[classify] content script replied", response);
  } catch (error) {
    console.error(
      "[classify] Could not reach the QBO page. Reload the bill after reloading the extension.",
      error,
    );
  }
});
