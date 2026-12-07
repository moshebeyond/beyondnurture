const serif = { fontFamily: "var(--font-display), serif" };

type B = { n: number; h: string; s: string; bg: string; fg: string; accent: string; img?: string; layout?: "split" | "center" | "row" };
const L: B[] = [
  { n: 1, h: "Care you can trust, from people you can see.", s: "Every caregiver is ID-verified and reviewed by real families.", bg: "#E3F0E8", fg: "#107C65", accent: "#E0662F", img: "group" },
  { n: 2, h: "Know who walks through your door.", s: "Verified identities, real photos, honest reviews.", bg: "#107C65", fg: "#FFFFFF", accent: "#FFB38A", img: "kneel" },
  { n: 3, h: "Neighbors you can trust.", s: "Caregivers near you, checked before they're listed.", bg: "#FCEFD2", fg: "#107C65", accent: "#E0662F", img: "group" },
  { n: 4, h: "Peace of mind, built in.", s: "Message first, read reviews, book only when you're ready.", bg: "#DCEBE3", fg: "#0B4F40", accent: "#E0662F", img: "elderly" },
  { n: 5, h: "Real people. Real reviews. Real peace of mind.", s: "See what other families say before you book.", bg: "#F6E3D8", fg: "#8A3A12", accent: "#107C65", img: "child" },
  { n: 6, h: "Book trusted care in minutes.", s: "Pick a service, pick a time, send your request.", bg: "#107C65", fg: "#FFFFFF", accent: "#FFB38A", layout: "row" },
  { n: 7, h: "Need help today? Find it today.", s: "See who's open right now, near you.", bg: "#FCEFD2", fg: "#107C65", accent: "#E0662F", img: "kneel" },
  { n: 8, h: "From \"I need help\" to \"booked\" in three clicks.", s: "Choose a service, a time, and a caregiver.", bg: "#E3F0E8", fg: "#0B4F40", accent: "#E0662F", layout: "center" },
  { n: 9, h: "See open times. Choose yours.", s: "No phone tag, no waiting for replies.", bg: "#14201B", fg: "#FFFFFF", accent: "#F2A641", img: "group" },
  { n: 10, h: "You're charged only when they accept.", s: "No surprises. No pre-payment for a maybe.", bg: "#FCEFD2", fg: "#107C65", accent: "#E0662F", layout: "center" },
  { n: 11, h: "Pay securely, release when it's done.", s: "Your money moves only after the job is complete.", bg: "#DCEBE3", fg: "#0B4F40", accent: "#E0662F", img: "house" },
  { n: 12, h: "Fair pay for caregivers, clear prices for families.", s: "You see the full price before you send a request.", bg: "#107C65", fg: "#FFFFFF", accent: "#FFB38A", img: "elderly" },
  { n: 13, h: "Set your hours. Set your rate. Get paid directly.", s: "For caregivers: keep control of your work.", bg: "#F6E3D8", fg: "#8A3A12", accent: "#107C65", img: "kneel" },
  { n: 14, h: "Senior assistance with heart.", s: "Companionship, errands, and a helping hand at home.", bg: "#E3F0E8", fg: "#107C65", accent: "#E0662F", img: "elderly" },
  { n: 15, h: "Babysitters your kids will ask for again.", s: "Warm, patient, and checked by real families.", bg: "#FCEFD2", fg: "#107C65", accent: "#E0662F", img: "child" },
  { n: 16, h: "Pet sitting that feels like family.", s: "Walks, feeding, and cuddles while you're away.", bg: "#DCEBE3", fg: "#0B4F40", accent: "#E0662F", img: "pet" },
  { n: 17, h: "A cleaner home, without the chore.", s: "Housekeepers who show up on time and do it right.", bg: "#F6E3D8", fg: "#8A3A12", accent: "#107C65", img: "house" },
  { n: 18, h: "Four ways to lighten your week.", s: "Seniors, kids, pets, and home, all in one place.", bg: "#107C65", fg: "#FFFFFF", accent: "#FFB38A", layout: "row" },
  { n: 19, h: "Care that begins with your community.", s: "Local caregivers, trusted by the families around them.", bg: "#E3F0E8", fg: "#107C65", accent: "#E0662F", img: "group" },
  { n: 20, h: "Families helping families.", s: "Find care, or become the caregiver someone's looking for.", bg: "#FCEFD2", fg: "#107C65", accent: "#E0662F", img: "group" },
  { n: 21, h: "Built for our community.", s: "Modest, reliable, and respectful care close to home.", bg: "#14201B", fg: "#FFFFFF", accent: "#F2A641", img: "elderly" },
  { n: 22, h: "Turn your free time into income.", s: "Create a listing in minutes and set your own schedule.", bg: "#F6E3D8", fg: "#8A3A12", accent: "#107C65", img: "kneel" },
  { n: 23, h: "Be your own boss, on your own hours.", s: "Choose your services, your rate, and how far you'll travel.", bg: "#DCEBE3", fg: "#0B4F40", accent: "#E0662F", img: "house" },
  { n: 24, h: "Earn more by sharing more.", s: "Refer a friend and earn 20% of our fee on their bookings.", bg: "#107C65", fg: "#FFFFFF", accent: "#FFB38A", layout: "center" },
  { n: 25, h: "Care, close to home.", s: "Find someone you trust, near you.", bg: "#E3F0E8", fg: "#107C65", accent: "#E0662F", layout: "row" },
];

function Banner({ b }: { b: B }) {
  const lay = b.layout ?? "split";
  return (
    <div className="relative overflow-hidden rounded-[28px] p-8 sm:p-10" style={{ background: b.bg, color: b.fg, minHeight: 300 }}>
      <span className="absolute right-5 top-4 rounded-full px-3 py-1 text-sm font-semibold" style={{ background: b.accent, color: "#fff" }}>#{b.n}</span>
      {lay === "split" && (
        <div className="grid items-center gap-4 md:grid-cols-[1.2fr_1fr]">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[.2em]" style={{ color: b.accent }}>Beyond Nurture</p>
            <h2 className="mt-3 text-[36px] font-medium leading-[1.04] sm:text-[48px]" style={serif}>{b.h}</h2>
            <p className="mt-3 max-w-[460px] text-[17px] leading-relaxed" style={{ opacity: 0.85 }}>{b.s}</p>
            <span className="mt-5 inline-block rounded-full px-6 py-3 font-semibold text-white" style={{ background: b.accent }}>Find care near you</span>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/photos/art-${b.img}.webp`} alt="" className="sticker mx-auto h-[220px] w-auto object-contain sm:h-[250px]" />
        </div>
      )}
      {lay === "center" && (
        <div className="mx-auto max-w-3xl py-6 text-center">
          <p className="text-[12px] font-semibold uppercase tracking-[.2em]" style={{ color: b.accent }}>Beyond Nurture</p>
          <h2 className="mt-3 text-[38px] font-medium leading-[1.04] sm:text-[56px]" style={serif}>{b.h}</h2>
          <p className="mx-auto mt-3 max-w-[520px] text-[18px] leading-relaxed" style={{ opacity: 0.85 }}>{b.s}</p>
          <span className="mt-6 inline-block rounded-full px-7 py-3 font-semibold text-white" style={{ background: b.accent }}>Get started</span>
        </div>
      )}
      {lay === "row" && (
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-[.2em]" style={{ color: b.accent }}>Beyond Nurture</p>
          <h2 className="mt-3 max-w-2xl text-[36px] font-medium leading-[1.04] sm:text-[52px]" style={serif}>{b.h}</h2>
          <p className="mt-2 max-w-xl text-[17px]" style={{ opacity: 0.85 }}>{b.s}</p>
          <div className="mt-5 grid grid-cols-4 items-end gap-3">
            {["pet", "house", "child", "elderly"].map((k) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={k} src={`/photos/cut-${k}.webp`} alt="" className="sticker mx-auto h-[110px] w-full object-contain" />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function BannerOptions() {
  return (
    <main className="mx-auto max-w-5xl bg-[#FBF8F2] p-6">
      <h1 className="mb-6 text-4xl" style={serif}>25 banner options</h1>
      <div className="grid gap-5">{L.map((b) => <Banner key={b.n} b={b} />)}</div>
    </main>
  );
}
