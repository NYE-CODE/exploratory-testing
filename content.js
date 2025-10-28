// content.js
// Provide current URL for popup via request

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message && message.type === 'get-current-url') {
    sendResponse({ ok: true, url: location.href });
    return true;
  }
  
});


