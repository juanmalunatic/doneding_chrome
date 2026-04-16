// background.js (MV3 service worker)

const runtimeApi = typeof browser !== "undefined" ? browser : chrome;

runtimeApi.runtime.onMessage.addListener(async (msg, sender) => {
  if (!msg || msg.type !== "CHATGPT_DONE") return;

  const tabId = sender?.tab?.id;
  if (!tabId) return;

  // If that tab is currently active, skip the notification.
  // If it's not active, notify.
  const activeTabs = await runtimeApi.tabs.query({ active: true, currentWindow: true });
  const activeTabId = activeTabs?.[0]?.id;

  if (activeTabId === tabId) return;

  await runtimeApi.notifications.create({
    type: "basic",
    iconUrl: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" width="128" height="128">
        <rect width="128" height="128" rx="24" fill="#111"/>
        <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle"
              font-size="72" fill="#fff">✓</text>
      </svg>
    `),
    title: "ChatGPT finished",
    message: "Generation is done on your ChatGPT tab."
  });
});
