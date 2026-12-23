"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { useSettings } from "../ctx";
import { useRouter } from "next/navigation";

export default function Security() {
  const { email } = useSettings();
  const [msg, setMsg] = useState("");
  const router = useRouter();
  const [del, setDel] = useState(false);
  const [delMsg, setDelMsg] = useState("");
  async function reset() {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
    setMsg(error ? "Could not send the email. Please try again." : `We sent a link to ${email}.`);
  }
  async function removeAccount() {
    setDelMsg("");
    const { data } = await supabase.auth.getSession();
    const res = await fetch("/api/account/delete", { method: "POST", headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` } });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return setDelMsg(j.error ?? "Something went wrong.");
    await supabase.auth.signOut();
    router.push("/");
  }
  return (
    <div className="rounded-2xl border border-[#E3E8D8] bg-white p-6 sm:p-9">
      <h1 className="text-2xl font-bold">Security</h1>
      <p className="mt-1.5 text-[#5B6B5F]">Keep your account safe.</p>
      <div className="mt-6 grid gap-3">
        <div><p className="font-semibold">Password</p><p className="mt-0.5 text-[15px] text-[#5B6B5F]">We email you a link to choose a new one.</p></div>
        <div><button onClick={reset} className="h-12 rounded-full border border-[#107C65] px-6 text-base font-bold text-[#107C65]">Email me a reset link</button></div>
        {msg && <p role="status" className="text-[15px] font-semibold text-[#107C65]">{msg}</p>}
        <div className="mt-6 border-t border-[#E3E8D8] pt-6">
          <p className="font-semibold">Delete account</p>
          <p className="mt-0.5 text-[15px] text-[#5B6B5F]">Erases your profile, cards and messages. This can't be undone.</p>
          {!del ? (
            <button onClick={() => setDel(true)} className="mt-3 h-12 rounded-full border border-[#B3261E] px-6 text-base font-bold text-[#B3261E]">Delete my account</button>
          ) : (
            <div className="mt-3 flex flex-wrap gap-3">
              <button onClick={removeAccount} className="h-12 rounded-full bg-[#B3261E] px-6 text-base font-bold text-white">Yes, delete everything</button>
              <button onClick={() => setDel(false)} className="h-12 rounded-full border border-[#E3E8D8] px-6 text-base font-bold">Keep my account</button>
            </div>
          )}
          {delMsg && <p role="alert" className="mt-3 text-[15px] font-semibold text-[#B3261E]">{delMsg}</p>}
        </div>
      </div>
    </div>
  );
}
