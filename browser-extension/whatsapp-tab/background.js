const whatsappOrigin = "https://web.whatsapp.com";
const crmOrigins = new Set([
  "https://vistaexpressbusiness.com",
  "http://localhost:5173", "http://127.0.0.1:5173",
  "http://localhost:5273", "http://127.0.0.1:5273",
]);
let pending = Promise.resolve();
const openingTabs = new Map();

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type !== "optical-whatsapp-open" || sender.id !== chrome.runtime.id ||
      sender.frameId !== 0 || !sender.tab || !sender.url) return;
  let source, url;
  try {
    source = new URL(sender.url);
    if (typeof message.url !== "string" || message.url.length > 4096) return;
    url = new URL(message.url);
  } catch { return; }

  const recipient = url.searchParams.get("phone") ?? "";
  if (!crmOrigins.has(source.origin) || url.origin !== whatsappOrigin ||
      url.pathname !== "/send" || url.username || url.password ||
      !/^[1-9]\d{6,14}$/.test(recipient)) return;

  // Rebuild the destination so only the phone and existing unsent greeting pass through.
  const destination = new URL("/send", whatsappOrigin);
  destination.searchParams.set("phone", recipient);
  const text = url.searchParams.get("text");
  if (text) destination.searchParams.set("text", text);

  const navigate = async () => {
    const tabs = (await chrome.tabs.query({ url: whatsappOrigin + "/*" }))
      .filter(tab => tab.incognito === sender.tab.incognito && tab.id !== undefined);
    // The tab URL can still be pending when a second click follows creation.
    const opening = openingTabs.get(sender.tab.incognito);
    if (opening && Date.now() - opening.at < 10000 && !tabs.some(tab => tab.id === opening.id)) {
      const tab = await chrome.tabs.get(opening.id).catch(() => null);
      if (tab && tab.incognito === sender.tab.incognito &&
          (tab.pendingUrl?.startsWith(whatsappOrigin + "/") || tab.url === "about:blank" || !tab.url)) tabs.push(tab);
    }
    tabs.sort((a, b) =>
      Number(b.windowId === sender.tab.windowId) - Number(a.windowId === sender.tab.windowId) ||
      (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0));
    for (const tab of tabs) {
      try {
        // No intermediate blank page or interstitial, even for an isolated tab.
        await chrome.tabs.update(tab.id, { url: destination.href, active: true });
        if (tab.windowId !== sender.tab.windowId) {
          await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
        }
        return;
      } catch { /* It may have been closed after the query. Try the next candidate. */ }
    }
    const created = await chrome.tabs.create({ url: destination.href, windowId: sender.tab.windowId, active: true });
    if (created.id !== undefined) openingTabs.set(sender.tab.incognito, { id: created.id, at: Date.now() });
  };

  // Serialize quick successive clicks; the second request can reuse the first tab.
  const result = pending.then(navigate);
  pending = result.catch(() => {});
  result.then(() => respond({ ok: true }), () => respond({ ok: false }));
  return true;
});
