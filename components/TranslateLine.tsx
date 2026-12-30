"use client";

import { useEffect, useState } from "react";
import { callApi } from "@/lib/api";
import { LANGUAGES } from "@/lib/languages";

const KEY = "chatLang";

// "Translate" under a message you received. Shows the translation below the original.
export default function TranslateLine({ text }: { text: string }) {
  const [lang, setLang] = useState("English");
  const [out, setOut] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { try { const v = localStorage.getItem(KEY); if (v) setLang(v); } catch { /* ignore */ } }, []);
  async function go(l = lang) {
    setBusy(true); setErr("");
    const r = await callApi<{ translation?: string }>("/api/translate", { text, target: l });
    setBusy(false);
    if (r.ok && r.data.translation) setOut(r.data.translation); else setErr(r.data.error ?? "Couldn't translate.");
  }
  return (
    <div className="mt-1 text-[12px] text-[#5B6B5F]">
      {out ? (
        <>
          <p className="whitespace-pre-wrap break-words rounded-lg bg-[#F1F5F1] px-2 py-1 text-sm text-[#26332B]">{out}</p>
          <button type="button" className="mt-0.5 font-semibold underline" onClick={() => setOut("")}>Hide translation</button>
        </>
      ) : (
        <span className="inline-flex items-center gap-1.5">
          <button type="button" disabled={busy} className="font-semibold underline" onClick={() => go()}>{busy ? "Translating..." : `Translate to ${lang}`}</button>
          <select aria-label="Translate into" value={lang} onChange={(e) => { setLang(e.target.value); try { localStorage.setItem(KEY, e.target.value); } catch { /* ignore */ } }} className="rounded border border-[#C9D6CC] bg-white px-1 py-0.5 text-[12px]">
            {LANGUAGES.map((l) => <option key={l}>{l}</option>)}
          </select>
        </span>
      )}
      {err && <span role="alert" className="ml-2 text-red-700">{err}</span>}
    </div>
  );
}
