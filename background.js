chrome.action.onClicked.addListener(async (tab) => {
    if (!tab.id || !tab.url || !tab.url.startsWith('http')) return;

    await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['bot.js']
    });
});