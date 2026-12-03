"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";

export type Banner = {
  title: string;
  text: string;
  cta?: string;
  href?: string;
  image: string | null;
  pills?: string[];
};

const serif = { fontFamily: "var(--font-display), serif" };
const GOLD = "#B85530";
const AUTO_MS = 5500;

// Auto-rotating hero banners. Pauses while the visitor hovers or touches, and can be moved with dots, arrows or a swipe.
export default function HeroBanners({ banners }: { banners: Banner[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchX = useRef<number | null>(null);
  const n = banners.length;

  const go = useCallback((to: number) => setI(((to % n) + n) % n), [n]);

  useEffect(() => {
    if (paused || n < 2) return;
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
          {banners.map((b, k) => (
            <div
              key={b.title}
              className="grid w-full shrink-0 items-center gap-8 md:grid-cols-[1.1fr_1fr] md:gap-10"
              aria-hidden={k !== i}
              role="group"
              aria-label={`${k + 1} of ${n}`}
            >
              <div>
                <h1 className="text-[40px] font-medium leading-[1.05] tracking-tight text-[#2F4F43] sm:text-[58px]" style={serif}>
                  {b.title}
                </h1>
                <p className="mt-5 max-w-[520px] text-[17px] leading-relaxed text-[#3E4D43]">{b.text}</p>
                {b.pills && (
                  <div className="mt-5 flex flex-wrap gap-2.5 text-[13px] font-medium text-[#3E4D43]">
                    {b.pills.map((t) => (
                      <span key={t} className="rounded-full border border-[#D9DFCB] bg-white/70 px-3.5 py-1.5">{t}</span>
                    ))}
                  </div>
                )}
                {b.cta && b.href && (
                  <div className="mt-7">
                    <Link
                      href={b.href}
                      tabIndex={k === i ? 0 : -1}
                      className="inline-block rounded-xl px-8 py-3.5 text-[16px] font-semibold text-white shadow-[0_6px_14px_-6px_rgba(120,50,20,.6)]"
                      style={{ background: GOLD }}
                    >
                      {b.cta}
                    </Link>
                  </div>
                )}
              </div>
              <div
                className="h-[220px] overflow-hidden rounded-3xl border-4 border-white shadow-[0_24px_44px_-24px_rgba(18,65,63,.5)] sm:h-[290px]"
                style={{ background: b.image ? `url(${b.image}) center/cover` : "linear-gradient(135deg,#E3EAD6,#D3DEC6 60%,#C8D8C5)" }}
              />
            </div>
          ))}
        </div>
      </div>

      {n > 1 && (
        <div className="mt-6 flex items-center justify-center gap-3">
          <button onClick={() => go(i - 1)} aria-label="Previous banner" className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D9DFCB] bg-white/80 text-[#2F4F43]">‹</button>
          <div className="flex gap-2">
            {banners.map((b, k) => (
              <button
                key={b.title}
                onClick={() => go(k)}
                aria-label={`Show banner ${k + 1}`}
                aria-current={k === i}
                className={`h-2.5 rounded-full transition-all ${k === i ? "w-7 bg-[#B85530]" : "w-2.5 bg-[#C9D3BD]"}`}
              />
            ))}
          </div>
          <button onClick={() => go(i + 1)} aria-label="Next banner" className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D9DFCB] bg-white/80 text-[#2F4F43]">›</button>
        </div>
      )}
    </div>
  );
}
