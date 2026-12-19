// The extension acts only on a real click of the CRM WhatsApp link.
const crmOrigins = new Set([
  "https://vistaexpressbusiness.com",
  "http://localhost:5173", "http://127.0.0.1:5173",
  "http://localhost:5273", "http://127.0.0.1:5273",
]);

if (crmOrigins.has(location.origin)) {
  document.addEventListener("click", (event) => {
    if (!event.isTrusted || event.defaultPrevented || event.button !== 0 ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        !chrome.runtime?.id || !(event.target instanceof Element)) return;
    const link = event.target.closest("a[data-optical-whatsapp-chat]");
    if (!link) return;
    const url = new URL(link.href);
    if (url.origin !== "https://web.whatsapp.com" || url.pathname !== "/send" ||
        !/^[1-9]\d{6,14}$/.test(url.searchParams.get("phone") ?? "")) return;

    let reply;
    try {
      reply = chrome.runtime.sendMessage({ type: "optical-whatsapp-open", url: url.href });
    } catch {
      return; // Extension context may have been reloaded; let the CRM handle it.
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    reply.then((result) => {
      if (result?.ok === false) window.open(url.href, "_blank", "noopener,noreferrer");
    }).catch(() => {
      // On an ambiguous response, opening again could duplicate a tab.
      console.warn("Optical Shop could not confirm the WhatsApp tab handoff. Reload the CRM before retrying.");
    });
  }, true);
}
