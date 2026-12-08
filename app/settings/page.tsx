"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useSettings } from "./ctx";

const input = "h-12 w-full rounded-[10px] border border-[#C9D6CC] bg-white px-3.5 text-base text-[#26332B]";

export default function Account() {
  const { uid, email } = useSettings();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [msg, setMsg] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: p } = await supabase.from("profiles").select("full_name, phone").eq("id", uid).maybeSingle();
      setName(p?.full_name ?? ""); setPhone(p?.phone ?? "");
      setReady(true);
    })();
  }, [uid]);

  async function save() {
    setMsg("");
    if (!name.trim()) return setMsg("Please enter your name.");
    const { error } = await supabase.from("profiles").update({ full_name: name.trim(), phone: phone.trim() || null }).eq("id", uid);
    setMsg(error ? "Could not save. Please try again." : "Saved.");
  }

  return (
    <div className="rounded-2xl border border-[#E3E8D8] bg-white p-6 sm:p-9">
      <h1 className="text-2xl font-bold">Account</h1>
      <p className="mt-1.5 text-[#5B6B5F]">How you appear to caregivers you message or book.</p>
      {!ready ? <p className="mt-6 text-[#5B6B5F]">Loading...</p> : (
        <div className="mt-6 grid gap-6">
          <label className="grid gap-2 text-[15px] font-semibold">Name<input className={input} value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="grid gap-2 text-[15px] font-semibold"><span>Phone <span className="font-normal text-[#5B6B5F]">Optional</span></span><input className={input} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
          <div className="grid gap-2 text-[15px] font-semibold">Email
            <div className="flex h-12 items-center rounded-[10px] bg-[#F3F1EA] px-3.5 text-base font-normal text-[#5B6B5F]">{email}</div>
            <span className="text-sm font-normal text-[#5B6B5F]">This is how you log in.</span>
          </div>
          <div className="flex items-center gap-4 border-t border-[#EEF0E6] pt-5">
            <button onClick={save} className="h-12 rounded-full bg-[#107C65] px-7 text-base font-bold text-white">Save changes</button>
            {msg && <span role="status" className="text-[15px] font-semibold text-[#107C65]">{msg}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
