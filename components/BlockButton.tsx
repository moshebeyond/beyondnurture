"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

// Block or unblock one person. Blocked people cannot message you or send you new booking requests.
export function BlockButton({ blockedId, name, className }: { blockedId: string; name: string; className?: string }) {
  const [blocked, setBlocked] = useState<boolean | null>(null);
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    let live = true;
    supabase.from("user_blocks").select("blocked_id").eq("blocked_id", blockedId).maybeSingle().then(({ data }) => { if (live) setBlocked(!!data); });
    return () => { live = false; };
  }, [blockedId]);

  async function toggle() {
    setBusy(true); setErr("");
    const { data: s } = await supabase.auth.getSession();
    const me = s.session?.user.id;
    if (!me) { setBusy(false); return; }
    const res = blocked
      ? await supabase.from("user_blocks").delete().eq("blocker_id", me).eq("blocked_id", blockedId)
      : await supabase.from("user_blocks").insert({ blocker_id: me, blocked_id: blockedId });
    setBusy(false);
    if (res.error) return setErr("Something went wrong. Please try again.");
    setBlocked(!blocked); setAsk(false);
  }

  if (blocked === null) return null;
  const link = className ?? "text-sm font-semibold text-[#B4421A] underline";
  if (ask) {
    return (
      <span className="inline-flex max-w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-[#FDF1EC] px-3 py-2 text-sm">
        <span className="font-semibold">Block {name.split(" ")[0]}? They can&apos;t message you or send new booking requests. Existing bookings stay.</span>
        <button disabled={busy} onClick={toggle} className="rounded-full bg-[#B4421A] px-4 py-1.5 font-bold text-white disabled:opacity-60">Yes, block</button>
        <button onClick={() => setAsk(false)} className="font-semibold underline">Cancel</button>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" disabled={busy} onClick={() => (blocked ? toggle() : setAsk(true))} className={link}>{blocked ? "Unblock" : "Block"}</button>
      {err && <span role="alert" className="text-sm text-[#B4421A]">{err}</span>}
    </span>
  );
}
