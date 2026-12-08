"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { useSettings } from "../ctx";

export default function Security() {
  const { email } = useSettings();
  const [msg, setMsg] = useState("");
  async function reset() {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
    setMsg(error ? "Could not send the email. Please try again." : `We sent a link to ${email}.`);
  }
  return (
    <div className="rounded-2xl border border-[#E3E8D8] bg-white p-6 sm:p-9">
      <h1 className="text-2xl font-bold">Security</h1>
      <p className="mt-1.5 text-[#5B6B5F]">Keep your account safe.</p>
      <div className="mt-6 grid gap-3">
        <div><p className="font-semibold">Password</p><p className="mt-0.5 text-[15px] text-[#5B6B5F]">We email you a link to choose a new one.</p></div>
        <div><button onClick={reset} className="h-12 rounded-full border border-[#107C65] px-6 text-base font-bold text-[#107C65]">Email me a reset link</button></div>
        {msg && <p role="status" className="text-[15px] font-semibold text-[#107C65]">{msg}</p>}
      </div>
    </div>
  );
}
