"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";

type Photos = Record<string, string | null>;

const serif = { fontFamily: "var(--font-display), serif" };
const AUTO_MS = 6000;
const shell = "min-h-[360px] overflow-hidden rounded-[32px] sm:min-h-[360px]";
const cover = (u: string | null | undefined, fallback = "#cfd8c4") => ({ background: u ? `url(${u}) center/cover` : fallback });

const TINT: Record<string, string> = { pet: "#FFE1D2", house: "#DDEBD9", child: "#FBEBC4", elderly: "#D6E9E2" };
const POS: Record<string, string> = { house: "68% 50%", pet: "50% 40%", child: "50% 55%", elderly: "50% 40%" };
const Check = ({ c }: { c: string }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke={c} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
);

// Each slide is its own small ad with a different layout and a real benefit of the site.
function slides(p: Photos, tab: (k: number) => number): React.ReactNode[] {
  return [
    // 1. Speed — bold dark type, big number
    <div key="speed" className={`${shell} grid items-center gap-6 bg-[#0F6E59] p-7 text-white sm:p-12 md:grid-cols-[1.3fr_1fr]`}>
      <div>
        <p className="text-[13px] font-semibold uppercase tracking-[.2em] text-[#FFB38A]">Beyond Nurture</p>
        <h1 className="mt-3 text-[40px] font-medium leading-[1.02] tracking-tight sm:text-[64px]" style={serif}>Right when you need it.</h1>
        <p className="mt-4 max-w-[460px] text-[17px] leading-relaxed text-white/80">Pet, house, child and elderly care from trusted people nearby.</p>
      </div>
      <div className="flex items-center gap-5 md:justify-center">
        <div className="text-[88px] font-medium leading-none text-[#FFB38A] sm:text-[120px]" style={serif}>2</div>
        <div className="text-[22px] font-medium leading-tight sm:text-[26px]">minutes<br />to book a<br />caregiver</div>
      </div>
    </div>,

    // 2. Pay only when they say yes — 3 steps
    <div key="pay" className={`${shell} flex flex-col justify-center bg-[#FBF3E6] p-7 sm:p-12`}>
      <h2 className="text-[34px] font-medium leading-[1.05] text-[#7A3E12] sm:text-[54px]" style={serif}>Pay only when they say yes.</h2>
      <div className="mt-7 grid gap-4 sm:grid-cols-3">
        {[
          ["1", "Request", "Pick a caregiver and a time. No charge yet."],
          ["2", "They accept", "Your card is charged only now."],
          ["3", "Job done", "Your caregiver is paid after you confirm."],
        ].map(([n, t, d]) => (
          <div key={n} className="flex items-center gap-4 rounded-2xl bg-white p-4 shadow-[0_10px_24px_-16px_rgba(120,60,20,.5)] sm:block sm:p-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E0662F] text-[18px] font-semibold text-white">{n}</div>
            <div>
              <div className="text-[18px] font-semibold text-[#7A3E12] sm:mt-3 sm:text-[19px]">{t}</div>
              <p className="mt-0.5 text-[14px] leading-snug text-[#6B4226] sm:mt-1 sm:text-[15px]">{d}</p>
            </div>
          </div>
        ))}
      </div>
    </div>,

    // 3. Trust — cut-out family on a soft panel
    <div key="trust" className={`${shell} grid items-center gap-4 bg-[#E3F0E8] p-7 sm:p-12 md:grid-cols-2`}>
      <div>
        <h2 className="max-w-[460px] text-[34px] font-medium leading-[1.05] text-[#0F6E59] sm:text-[54px]" style={serif}>Neighbours you can trust.</h2>
        <ul className="mt-5 flex flex-col gap-2.5 text-[16px] font-medium text-[#0F6E59]">
          {["ID-verified caregivers", "Honest ratings and reviews", "Message before you book"].map((t) => (
            <li key={t} className="flex items-center gap-2"><Check c="#E0662F" />{t}</li>
          ))}
        </ul>
      </div>
      <div className="h-[190px] w-full mix-blend-multiply sm:h-[300px]" style={{ background: "url(/photos/cut-family.jpg) center/cover no-repeat" }} />
    </div>,

    // 4. Cancellation — big badge
    <div key="cancel" className={`${shell} grid items-center gap-7 bg-[#E0662F] p-7 text-white sm:p-12 md:grid-cols-[auto_1fr]`}>
      <div className="mx-auto flex h-[120px] w-[120px] flex-col items-center justify-center rounded-full border-[6px] border-white/90 bg-[#C2531F] text-center sm:h-[210px] sm:w-[210px]">
        <span className="text-[40px] font-medium leading-none sm:text-[68px]" style={serif}>Free</span>
        <span className="mt-1 text-[9px] font-semibold uppercase tracking-[.08em] sm:text-[13px] sm:tracking-[.18em]">cancellation</span>
      </div>
      <div>
        <h2 className="text-[34px] font-medium leading-[1.05] sm:text-[52px]" style={serif}>Plans change. We get it.</h2>
        <p className="mt-4 max-w-[480px] text-[17px] leading-relaxed text-white/90">Every caregiver shows their free-cancellation window on their profile, so you know before you book.</p>
        <Link href="/providers" tabIndex={tab(3)} className="mt-6 inline-block rounded-xl bg-white px-7 py-3.5 text-[16px] font-semibold text-[#C2531F]">See caregivers</Link>
      </div>
    </div>,

    // 5. Four services, one account — photo mosaic
    <div key="mosaic" className={`${shell} grid items-center gap-6 bg-[#E9E4F3] p-6 sm:p-10 md:grid-cols-2`}>
      <div className="order-2 md:order-1">
        <h2 className="text-[34px] font-medium leading-[1.05] text-[#3E3475] sm:text-[50px]" style={serif}>Four kinds of care. One account.</h2>
        <p className="mt-4 max-w-[440px] text-[17px] leading-relaxed text-[#4A4170]">Book care for the people and pets you love, and offer care yourself, all from one profile.</p>
      </div>
      <div className="order-1 grid grid-cols-4 gap-2 sm:grid-cols-2 sm:gap-3 md:order-2">
        {["pet", "house", "child", "elderly"].map((k, n) => (
          <div key={k} className={`h-[130px] overflow-hidden rounded-xl border-[3px] border-white shadow-md sm:h-[140px] sm:rounded-2xl ${n % 2 ? "sm:mt-4" : ""}`} style={{ background: TINT[k] }}>
            <div className="h-full w-full mix-blend-multiply" style={{ background: `url(/photos/cut-${k}.jpg) ${POS[k]}/cover no-repeat` }} />
          </div>
        ))}
      </div>
    </div>,
  ];
}

// Auto-rotating ad banners. Pauses on hover/touch; move with dots, arrows or a swipe.
export default function HeroBanners({ photos }: { photos: Photos }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchX = useRef<number | null>(null);
  const list = slides(photos, (k) => (k === i ? 0 : -1));
  const n = list.length;

  const go = useCallback((to: number) => setI(((to % n) + n) % n), [n]);

  useEffect(() => {
    if (paused) return;
    const t = setTimeout(() => setI((cur) => (cur + 1) % n), AUTO_MS);
    return () => clearTimeout(t);
  }, [i, paused, n]);

  function onTouchEnd(e: React.TouchEvent) {
    if (touchX.current == null) return;
    const dx = e.changedTouches[0].clientX - touchX.current;
    touchX.current = null;
    if (Math.abs(dx) > 40) go(i + (dx < 0 ? 1 : -1));
  }

  return (
    <div
      className="relative mx-auto max-w-6xl px-5 pb-28 pt-8 sm:px-16 md:pb-28 md:pt-10"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={(e) => { touchX.current = e.touches[0].clientX; setPaused(true); }}
      onTouchEnd={(e) => { onTouchEnd(e); setPaused(false); }}
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured banners"
    >
      <div className="overflow-hidden">
        <div className="flex transition-transform duration-700 ease-out" style={{ transform: `translateX(-${i * 100}%)` }}>
          {list.map((node, k) => (
            <div key={k} className="w-full shrink-0 px-1 [&>div]:h-full" aria-hidden={k !== i} role="group" aria-label={`${k + 1} of ${n}`}>
              {node}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-6 flex items-center justify-center gap-3">
        <button onClick={() => go(i - 1)} aria-label="Previous banner" className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D9DFCB] bg-white/80 text-[#0F6E59]">‹</button>
        <div className="flex gap-2">
          {list.map((_, k) => (
            <button
              key={k}
              onClick={() => go(k)}
              aria-label={`Show banner ${k + 1}`}
              aria-current={k === i}
              className={`h-2.5 rounded-full transition-all ${k === i ? "w-7 bg-[#E0662F]" : "w-2.5 bg-[#C9D3BD]"}`}
            />
          ))}
        </div>
        <button onClick={() => go(i + 1)} aria-label="Next banner" className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D9DFCB] bg-white/80 text-[#0F6E59]">›</button>
      </div>
    </div>
  );
}
