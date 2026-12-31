"use client";

import { useSyncExternalStore } from "react";

const KEY = "translateTo";
const EVT = "translate-lang-change";

function subscribe(cb: () => void) {
  window.addEventListener(EVT, cb);
  window.addEventListener("storage", cb);
  return () => { window.removeEventListener(EVT, cb); window.removeEventListener("storage", cb); };
}
function read() { try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; } }

// The person's one chat-translation setting. "" means off.
export function useTranslateLang(): [string, (v: string) => void] {
  const lang = useSyncExternalStore(subscribe, read, () => "");
  function set(v: string) {
    try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch { /* ignore */ }
    window.dispatchEvent(new Event(EVT));
  }
  return [lang, set];
}
