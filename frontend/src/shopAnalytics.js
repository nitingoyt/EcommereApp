import { backendUrl } from "./config";

const tracked = new Set();

export function trackShopEvent(type, productId = "") {
  const eventKey = type + ":" + productId;
  if (tracked.has(eventKey) || navigator.globalPrivacyControl || navigator.doNotTrack === "1") return;
  try {
    let visit = sessionStorage.getItem("neverVisit");
    if (!visit) {
      visit = crypto.randomUUID();
      sessionStorage.setItem("neverVisit", visit);
    }
    tracked.add(eventKey);
    void fetch(backendUrl + "/api/storefront/event", {
      method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
      body: JSON.stringify({ type, productId, visit }),
    }).then((response) => {
      if (!response.ok) tracked.delete(eventKey);
    }).catch(() => tracked.delete(eventKey));
  } catch { /* Shopping works when browser storage is restricted. */ }
}
