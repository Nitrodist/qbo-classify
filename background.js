import "./classify.js";

console.log("[classify] background.js running");

const { processPage } = globalThis.Classify;

browser.action.onClicked.addListener(processPage);

console.log("[classify] browser.browserAction.onClicked.addListener(processPage) ran");
