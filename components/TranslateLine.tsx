"use client";

import { useEffect, useState } from "react";
import { callApi } from "@/lib/api";
import { useTranslateLang } from "@/lib/useTranslateLang";

const cache = new Map<string, string>();

// Shows the translation under a message you received, when the chat's translate setting is on.
export default function TranslateLine({ text }: { text: string }) {
  const [lang] = useTranslateLang();
  const [out, setOut] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => {
    setOut(""); setErr("");
    if (!lang) return;
    const k = `${lang}|${text}`;
    const hit = cache.get(k);
    if (hit !== undefined) { setOut(hit); return; }
    let dead = false;
    callApi<{ translation?: string }>("/api/translate", { text, target: lang }).then((r) => {
      if (dead) return;
      if (r.ok && r.data.translation) { cache.set(k, r.data.translation); setOut(r.data.translation); }
      else setErr(r.data.error ?? "Couldn't translate.");
    });
    return () => { dead = true; };
  }, [lang, text]);
  if (!lang) return null;
  if (err) return <p role="alert" className="mt-1 text-[12px] text-red-700">{err}</p>;
  if (!out) return <p className="mt-1 text-[12px] text-[#5B6B5F]">Translating...</p>;
  if (out.trim() === text.trim()) return null;
  return <p className="mt-1 whitespace-pre-wrap break-words rounded-lg bg-[#F1F5F1] px-2 py-1 text-sm text-[#26332B]">{out}</p>;
}
