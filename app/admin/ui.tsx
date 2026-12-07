"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { callApi } from "@/lib/api";

export async function adminApi<T = Record<string, unknown>>(action: string, params: Record<string, unknown> = {}) {
  return callApi<T>("/api/admin", { action, ...params });
}

// Load data from the admin API and reload on demand.
export function useAdminData<T>(action: string, params: Record<string, unknown> = {}) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const key = JSON.stringify(params);
  const load = useCallback(async () => {
    setLoading(true);
    const r = await adminApi<T>(action, JSON.parse(key));
    if (r.ok) { setData(r.data as T); setError(""); } else setError(r.data.error ?? "Could not load.");
    setLoading(false);
  }, [action, key]);
  useEffect(() => { load(); }, [load]);
  return { data, error, loading, reload: load };
}

export const usd = (n: number | null | undefined) => `$${(n ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const cents = (n: number | null | undefined) => usd((n ?? 0) / 100);
export const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) : "—");
export const day = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—");

const TONES: Record<string, string> = {
  green: "bg-[#DDF1E6] text-[#0B5F4D]", amber: "bg-[#FCEBCB] text-[#8A5A00]", red: "bg-[#FADCD4] text-[#9C2F0E]", gray: "bg-[#E8ECE6] text-[#4C5A50]", blue: "bg-[#DCEBFA] text-[#1C4E80]",
};
const STATUS_TONE: Record<string, string> = {
  approved: "green", pending: "amber", suspended: "red", requested: "amber", confirmed: "blue", completed: "green", cancelled: "gray",
  paid: "blue", released: "green", refunded: "gray", none: "gray", failed: "red", clear: "green", not_started: "gray", review: "red",
  new: "amber", printed: "blue", shipped: "green",
};
export function Chip({ children, tone }: { children: React.ReactNode; tone?: string }) {
  const t = tone ?? STATUS_TONE[String(children)] ?? "gray";
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONES[t] ?? TONES.gray}`}>{children}</span>;
}

export function Btn({ children, onClick, tone = "line", disabled, small }: { children: React.ReactNode; onClick?: () => void; tone?: "main" | "line" | "danger" | "warm"; disabled?: boolean; small?: boolean }) {
  const t = { main: "bg-[#107C65] text-white", warm: "bg-[#E0662F] text-white", line: "border border-[#BFD3C7] bg-white text-[#26332B]", danger: "border border-[#E7B4A3] bg-white text-[#B4421A]" }[tone];
  return <button type="button" disabled={disabled} onClick={onClick} className={`rounded-lg font-semibold disabled:opacity-50 ${small ? "px-3 py-1 text-sm" : "px-4 py-2"} ${t}`}>{children}</button>;
}

export function Card({ title, right, children, className = "" }: { title?: string; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-[#D5DFD6] bg-white p-5 ${className}`}>
      {(title || right) && <div className="mb-3 flex items-center justify-between gap-2"><h3 className="font-display text-xl">{title}</h3>{right}</div>}
      {children}
    </div>
  );
}

export function Stat({ label, value, sub, tone, onClick }: { label: string; value: React.ReactNode; sub?: string; tone?: "warn"; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={!onClick} className={`rounded-2xl border p-4 text-left ${tone === "warn" ? "border-[#E7B4A3] bg-[#FFF3EA]" : "border-[#D5DFD6] bg-white"} ${onClick ? "transition hover:shadow-md" : ""}`}>
      <div className="font-display text-3xl text-[#0B4F40]">{value}</div>
      <div className="text-sm font-semibold">{label}</div>
      {sub && <div className="text-xs text-[#5B6B5F]">{sub}</div>}
    </button>
  );
}

export function Loading({ error, loading }: { error?: string; loading?: boolean }) {
  if (error) return <p role="alert" className="rounded-xl bg-[#FADCD4] p-4 font-semibold text-[#9C2F0E]">{error}</p>;
  if (loading) return <p className="p-4 text-[#5B6B5F]">Loading...</p>;
  return null;
}

export type Col<R> = { key: string; label: string; render?: (r: R) => React.ReactNode; value?: (r: R) => string | number; right?: boolean };

// A searchable, sortable, paged table.
export function Table<R extends { id?: string }>({ cols, rows, onRow, searchText, filters, empty = "Nothing here yet.", pageSize = 25 }: {
  cols: Col<R>[]; rows: R[]; onRow?: (r: R) => void; searchText?: (r: R) => string; filters?: { label: string; test: (r: R) => boolean }[]; empty?: string; pageSize?: number;
}) {
  const [q, setQ] = useState("");
  const [f, setF] = useState(0);
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [page, setPage] = useState(0);
  const shown = useMemo(() => {
    let r = rows;
    if (filters && f > 0) r = r.filter(filters[f - 1].test);
    if (q.trim() && searchText) { const t = q.trim().toLowerCase(); r = r.filter((x) => searchText(x).toLowerCase().includes(t)); }
    if (sort) {
      const c = cols.find((x) => x.key === sort.key);
      const val = (x: R) => (c?.value ? c.value(x) : (x as Record<string, unknown>)[sort.key]) as string | number;
      r = [...r].sort((a, b) => { const A = val(a) ?? "", B = val(b) ?? ""; return (A < B ? -1 : A > B ? 1 : 0) * sort.dir; });
    }
    return r;
  }, [rows, q, f, sort, cols, filters, searchText]);
  const pages = Math.max(1, Math.ceil(shown.length / pageSize));
  const cur = Math.min(page, pages - 1);
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {searchText && <input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Search..." className="w-64 rounded-lg border border-[#BFD3C7] bg-white px-3 py-2" />}
        {filters && (
          <div className="flex flex-wrap gap-1">
            {[{ label: "All" }, ...filters].map((x, i) => (
              <button key={x.label} onClick={() => { setF(i); setPage(0); }} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${f === i ? "bg-[#0B4F40] text-white" : "border border-[#BFD3C7] bg-white"}`}>{x.label}</button>
            ))}
          </div>
        )}
        <span className="ml-auto text-sm text-[#5B6B5F]">{shown.length} result{shown.length === 1 ? "" : "s"}</span>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-[#D5DFD6] bg-white">
        <table className="w-full text-left text-[15px]">
          <thead className="bg-[#F1F5F1] text-sm text-[#4C5A50]">
            <tr>{cols.map((c) => (
              <th key={c.key} className={`whitespace-nowrap px-4 py-3 font-semibold ${c.right ? "text-right" : ""}`}>
                <button onClick={() => setSort(sort?.key === c.key ? { key: c.key, dir: (sort.dir * -1) as 1 | -1 } : { key: c.key, dir: 1 })}>{c.label}{sort?.key === c.key ? (sort.dir === 1 ? " ▲" : " ▼") : ""}</button>
              </th>
            ))}</tr>
          </thead>
          <tbody>
            {shown.slice(cur * pageSize, cur * pageSize + pageSize).map((r, i) => (
              <tr key={r.id ?? i} onClick={() => onRow?.(r)} className={`border-t border-[#EEF0E6] ${onRow ? "cursor-pointer hover:bg-[#F6FAF6]" : ""}`}>
                {cols.map((c) => <td key={c.key} className={`px-4 py-3 align-top ${c.right ? "text-right" : ""}`}>{c.render ? c.render(r) : String((r as Record<string, unknown>)[c.key] ?? "—")}</td>)}
              </tr>
            ))}
            {shown.length === 0 && <tr><td colSpan={cols.length} className="px-4 py-8 text-center text-[#5B6B5F]">{empty}</td></tr>}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="mt-3 flex items-center justify-center gap-3">
          <Btn small disabled={cur === 0} onClick={() => setPage(cur - 1)}>← Prev</Btn>
          <span className="text-sm">Page {cur + 1} of {pages}</span>
          <Btn small disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>Next →</Btn>
        </div>
      )}
    </div>
  );
}

export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <div className="h-full w-full max-w-2xl overflow-y-auto bg-[#F4F7F4] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-display text-3xl">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-full bg-white px-3 py-1 text-xl font-bold">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function KV({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-[170px_1fr]">
      {rows.map(([k, v]) => (<div key={k} className="contents"><dt className="text-sm font-semibold text-[#5B6B5F]">{k}</dt><dd className="break-words">{v ?? "—"}</dd></div>))}
    </dl>
  );
}


export function useToast() {
  const [msg, setMsg] = useState("");
  useEffect(() => { if (msg) { const t = setTimeout(() => setMsg(""), 3500); return () => clearTimeout(t); } }, [msg]);
  const el = msg ? <div role="status" className="fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-[#0B4F40] px-6 py-3 font-semibold text-white shadow-xl">{msg}</div> : null;
  return { toast: setMsg, el };
}

export const field = "w-full rounded-lg border border-[#BFD3C7] bg-white px-3 py-2";
