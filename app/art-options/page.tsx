import SiteNav from "../SiteNav";

export const metadata = { title: "Art options", robots: { index: false, follow: false } };

const serif = { fontFamily: "var(--font-display), serif" };
const cards = [
  ["Elderly care", "elderly"],
  ["Child care", "child"],
  ["Pet care", "pet"],
  ["House care", "house"],
] as const;

export default function ArtOptions() {
  return (
    <main className="flex-1 bg-[#FBF8F2] text-[#26332B]">
      <SiteNav />
      <div className="mx-auto max-w-6xl px-5 py-10 sm:px-10">
        <h1 className="text-4xl font-extrabold">Illustration options</h1>
        <p className="mt-2 text-[#5B6B5F]">Four ways to use your new illustrations. Tell me the letter you like (or mix them).</p>

        <h2 className="mt-12 text-2xl font-bold">A. Figures stand out of the service cards</h2>
        <div className="mt-6 grid grid-cols-2 gap-x-5 gap-y-14 pt-10 lg:grid-cols-4">
          {cards.map(([name, key]) => (
            <div key={key} className="relative rounded-3xl border border-[#D9DFCB] bg-white px-4 pb-5 pt-24 text-center shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/photos/art-${key}.webp`} alt="" className="sticker absolute -top-12 left-1/2 max-h-40 w-[88%] -translate-x-1/2 object-contain" />
              <p className="mt-6 text-xl font-bold" style={serif}>{name}</p>
              <span className="mt-3 inline-block rounded-full bg-[#E0662F] px-6 py-2 font-semibold text-white">Choose →</span>
            </div>
          ))}
        </div>

        <h2 className="mt-16 text-2xl font-bold">B. Big illustration banner above the benefits</h2>
        <div className="mt-6 overflow-hidden rounded-3xl bg-[#E3F1EA] px-6 pt-10 text-center">
          <h3 className="text-3xl text-[#107C65] sm:text-4xl" style={serif}>Care from people you can trust</h3>
          <p className="mx-auto mt-2 max-w-md text-[#3E4D43]">Every caregiver verified. Every booking in your control.</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/photos/art-group.webp" alt="" className="sticker mx-auto mt-6 max-h-72 object-contain" />
        </div>

        <h2 className="mt-16 text-2xl font-bold">C. Illustration beside the sign-up form</h2>
        <div className="mt-6 grid items-center gap-8 rounded-3xl border border-[#D9DFCB] bg-white p-8 md:grid-cols-2">
          <div>
            <p className="text-3xl font-extrabold">Create your account</p>
            <p className="mt-2 text-[#5B6B5F]">One account for everything. Book care any time, and become a caregiver later if you want to give care too.</p>
            <div className="mt-4 grid gap-2">
              <div className="h-11 rounded-xl border border-[#D9DFCB]" />
              <div className="h-11 rounded-xl border border-[#D9DFCB]" />
              <div className="h-12 rounded-full bg-[#107C65]" />
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/photos/art-kneel.webp" alt="" className="sticker mx-auto max-h-80 object-contain" />
        </div>

        <h2 className="mt-16 text-2xl font-bold">D. Pictures on each benefit card</h2>
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            ["Verified caregivers", "house", "Every caregiver confirms their identity before going live."],
            ["Pay only when they accept", "pet", "Your card is charged only once the caregiver says yes."],
            ["Honest ratings and replies", "elderly", "Real reviews and reply times on every profile."],
          ].map(([t, k, d]) => (
            <div key={t} className="flex flex-col items-center rounded-3xl border border-[#D9DFCB] bg-white p-6 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/photos/art-${k}.webp`} alt="" className="sticker h-36 object-contain" />
              <h3 className="mt-4 text-[22px] font-medium text-[#107C65]" style={serif}>{t}</h3>
              <p className="mt-2 text-[#3E4D43]">{d}</p>
            </div>
          ))}
        </div>
        <div className="mt-10 flex flex-wrap items-end justify-center gap-8">
          {(["house", "pet", "child", "elderly", "kneel", "group"] as const).map((k) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={k} src={`/photos/art-${k}.webp`} alt="" className="sticker h-24 object-contain" />
          ))}
        </div>
      </div>
    </main>
  );
}
