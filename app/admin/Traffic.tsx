"use client";

import { useState } from "react";
import { Loading, useAdminData } from "./ui";

type Row = { key: string; count: number };
type T = { views: number; visitors: number; signedIn: number; mobile: number; signups: number; daily: { day: string; views: number; visitors: number }[]; pages: Row[]; referrers: Row[] };

function Card({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-2xl border border-[#D9DFCB] bg-white p-4">
      <p className="text-sm font-semibold text-[#5B6B5F]">{label}</p>
      <p className="mt-1 text-3xl font-bold">{value}</p>
      {sub && <p className="text-sm text-[#5B6B5F]">{sub}</p>}
    </div>
  );
}

function List({ title, rows, empty }: { title: string; rows: Row[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="rounded-2xl border border-[#D9DFCB] bg-white p-5">
      <h2 className="text-lg font-bold">{title}</h2>
      {rows.length === 0 ? <p className="mt-2 text-[#5B6B5F]">{empty}</p> : (
        <ul className="mt-3 grid gap-2">
          {rows.map((r) => (
            <li key={r.key} className="text-sm">
              <div className="flex justify-between gap-3"><span className="truncate font-semibold">{r.key}</span><span>{r.count}</span></div>
              <div className="mt-1 h-1.5 rounded-full bg-[#EEF3EE]"><div className="h-1.5 rounded-full bg-[#107C65]" style={{ width: `${(r.count / max) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Traffic() {
  const [days, setDays] = useState(7);
  const { data, error, loading } = useAdminData<T>("traffic", { days });
  const max = Math.max(1, ...(data?.daily.map((d) => d.views) ?? [1]));
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl">Traffic</h1>
        <div className="flex gap-2">
          {[1, 7, 30, 90].map((d) => (
            <button key={d} onClick={() => setDays(d)} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${days === d ? "bg-[#107C65] text-white" : "border border-[#C9D6CC] bg-white"}`}>{d === 1 ? "Today" : `${d} days`}</button>
          ))}
        </div>
      </div>
      <Loading error={error} loading={loading && !data} />
      {data && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card label="Visitors" value={data.visitors} sub="unique people" />
            <Card label="Page views" value={data.views} />
            <Card label="New sign-ups" value={data.signups} />
            <Card label="On a phone" value={data.views ? `${Math.round((data.mobile / data.views) * 100)}%` : "0%"} sub={`${data.signedIn} signed-in visitors`} />
          </div>
          <div className="rounded-2xl border border-[#D9DFCB] bg-white p-5">
            <h2 className="text-lg font-bold">Views per day</h2>
            <div className="mt-4 flex h-40 items-end gap-1" role="img" aria-label="Views per day">
              {data.daily.map((d) => (
                <div key={d.day} className="flex min-w-0 flex-1 flex-col items-center justify-end" title={`${d.day}: ${d.views} views, ${d.visitors} visitors`}>
                  <div className="w-full rounded-t bg-[#107C65]" style={{ height: `${Math.max(2, (d.views / max) * 100)}%` }} />
                </div>
              ))}
            </div>
            <div className="mt-1 flex justify-between text-xs text-[#5B6B5F]"><span>{data.daily[0]?.day}</span><span>{data.daily[data.daily.length - 1]?.day}</span></div>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <List title="Top pages" rows={data.pages} empty="No visits yet." />
            <List title="Where visitors come from" rows={data.referrers} empty="No outside referrers yet. Mostly direct visits." />
          </div>
          <p className="text-sm text-[#5B6B5F]">Counts start from today. No cookies or IP addresses are stored. Bots and admin pages are not counted.</p>
        </>
      )}
    </div>
  );
}
