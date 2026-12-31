"use client";

import { LANGUAGES } from "@/lib/languages";
import { useTranslateLang } from "@/lib/useTranslateLang";

// One switch for the whole chat: pick a language and every message you receive is translated under the original.
export default function TranslateSetting() {
  const [lang, setLang] = useTranslateLang();
  return (
    <label className="mt-2 inline-flex items-center gap-2 text-sm text-[#5B6B5F]">
      Translate messages to
      <select value={lang} onChange={(e) => setLang(e.target.value)} className="rounded border border-[#C9D6CC] bg-white px-2 py-1 text-sm text-[#26332B]">
        <option value="">Off</option>
        {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
      </select>
    </label>
  );
}
