import { useEffect, useState } from "react";
import type { Notice } from "./data";
import { migrateStorageKey } from "./storage";

const KEY = "rail-relay-last-alert";
const supported = () =>
  typeof window !== "undefined" && "Notification" in window;

/** Browser permission for alerts, and a way to ask for it from a click. */
export function useBrowserAlerts() {
  const [permission, setPermission] = useState<
    NotificationPermission | "unsupported"
  >(supported() ? Notification.permission : "unsupported");
  async function ask() {
    if (!supported()) return;
    setPermission(await Notification.requestPermission());
  }
  return { permission, ask };
}

/** Show a system notification for each new unread alert while the page is open. */
export function useAlertPopups(alerts: Notice[] | undefined) {
  useEffect(() => {
    if (!alerts?.length || !supported()) return;
    const newest = alerts[0];
    const seen = Number(migrateStorageKey("fog-last-alert", KEY) ?? 0);
    if (!seen) {
      // First visit on this device: don't replay older alerts.
      localStorage.setItem(KEY, String(newest.at));
      return;
    }
    const fresh = alerts.filter((a) => !a.read && a.at > seen).slice(0, 3);
    if (!fresh.length) return;
    localStorage.setItem(KEY, String(newest.at));
    if (Notification.permission !== "granted") return;
    for (const a of fresh.reverse())
      try {
        new Notification("Rail Relay · " + a.reason, {
          body: a.message,
          tag: a.id,
          icon: "/app-192.png",
        });
      } catch {
        // Some mobile browsers only allow notifications from a service worker.
      }
  }, [alerts]);
}
