/**
 * CineVerse — Manifest V3 Background Service Worker
 * Opens the extension popup when the floating "Compare on CineVerse" pill is clicked.
 */

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.action !== "OPEN_CINEVERSE_POPUP") {
    return false;
  }

  const windowId = sender && sender.tab ? sender.tab.windowId : undefined;
  const openOptions = typeof windowId === "number" ? { windowId } : undefined;

  if (typeof chrome.action.openPopup !== "function") {
    sendResponse({ ok: false, error: "chrome.action.openPopup is not supported in this browser version." });
    return false;
  }

  Promise.resolve()
    .then(() => (openOptions ? chrome.action.openPopup(openOptions) : chrome.action.openPopup()))
    .then(() => {
      sendResponse({ ok: true });
    })
    .catch((err) => {
      sendResponse({
        ok: false,
        error: err && err.message ? err.message : "Unable to open popup programmatically.",
      });
    });

  return true;
});
