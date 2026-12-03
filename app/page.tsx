import Link from "next/link";
import fs from "fs";
import path from "path";
import SiteNav from "./SiteNav";
import SiteFooter from "./SiteFooter";
import WaitlistForm from "./WaitlistForm";
import HeroBanners, { type Banner } from "./HeroBanners";

const serif = { fontFamily: "var(--font-display), serif" };
const GOLD = "#B85530";

// Drop real photos into /public/photos (hero, pet, house, child, elderly .jpg)
// and they appear automatically; until then a soft illustrated panel is shown.
function photo(name: string) {
  const file = path.join(process.cwd(), "public", "photos", `${name}.jpg`);
  return fs.existsSync(file) ? `/photos/${name}.jpg` : null;
}

const goldStroke = {
  fill: "none",
  stroke: "#2F4F43",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

const SERVICES = [
  {
    key: "elderly",
    service: "senior",
    name: "Elderly Care",
    text: "Compassionate support for seniors, from companionship to daily living assistance.",
    soon: false,
    tint: "linear-gradient(135deg,#E3EAD6,#E3EAD6)",
    icon: <path d="M12 20s-8-4.8-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.2 12 20 12 20z" />,
  },
  {
    key: "child",
    service: "child",
    name: "Child Care",
    text: "Trusted childcare for infants to school-age, focused on safety and learning.",
    soon: false,
    tint: "linear-gradient(135deg,#E3EAD6,#E3EAD6)",
    icon: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7" />
      </>
    ),
  },
  {
    key: "pet",
    service: "pet",
    name: "Pet Care",
    text: "Loving care for your pets including walking, feeding and companionship.",
    soon: false,
    tint: "linear-gradient(135deg,#E3EAD6,#E3EAD6)",
    icon: (
      <>
        <circle cx="6" cy="10" r="1.8" />
        <circle cx="10" cy="6" r="1.8" />
        <circle cx="14.5" cy="6" r="1.8" />
        <circle cx="18" cy="10" r="1.8" />
        <path d="M12 12c-3 0-5.5 2.8-5.5 4.8 0 1.5 1.3 2.2 2.8 2.2 1 0 1.8-.4 2.7-.4s1.7.4 2.7.4c1.5 0 2.8-.7 2.8-2.2 0-2-2.5-4.8-5.5-4.8z" />
      </>
    ),
  },
  {
    key: "house",
    service: "house",
    name: "House Care",
    text: "Reliable cleaning and home upkeep for a tidy, healthy space you can relax in.",
    soon: false,
    tint: "linear-gradient(135deg,#E3EAD6,#E3EAD6)",
    icon: (
      <>
        <path d="M3 11l9-8 9 8v10H3z" />
        <path d="M9 21v-6h6v6" />
      </>
    ),
  },
];


export default function Home() {
  const BANNERS: Banner[] = [
    {
      title: "Right when you need it.",
      text: "Pet care, house care, child care and elderly care. Book a trusted neighbour in minutes.",
      image: photo("hero"),
      pills: ["Book in 2 minutes", "ID-verified caregivers"],
      bg: "#F1EDE4", fg: "#2F4F43", btn: "#2F4F43",
    },
    { title: "Pet care, handled.", text: "Walks, feeding and company for the pets who are family.", cta: "Find pet care", href: "/providers?service=pet", image: photo("pet"), bg: "#F6E9DC", fg: "#6B4226", btn: "#8A5A3B", flip: true },
    { title: "A home that is looked after.", text: "Tidy, reliable help around the house, when you need it.", cta: "Find house care", href: "/providers?service=house", image: photo("house"), bg: "#E6EEEA", fg: "#2F4F43", btn: "#3F7D6B" },
    { title: "Little ones, in safe hands.", text: "Trusted child care from neighbours who live nearby.", cta: "Find child care", href: "/providers?service=child", image: photo("child"), bg: "#EDE9F2", fg: "#4A4170", btn: "#6A5FA0", flip: true },
    { title: "Kindness for those you love.", text: "Companionship and everyday support for seniors.", cta: "Find elderly care", href: "/providers?service=senior", image: photo("elderly"), bg: "#F4E6E2", fg: "#6B3A32", btn: "#A0594C" },
  ];
  return (
    <main className="min-h-screen bg-white text-[#26332B]">
      <SiteNav />

      {/* Hero */}
      <section
        className="relative overflow-hidden"
        style={{ background: "linear-gradient(180deg,#EEF1E6,#E6EBDA)" }}
      >
        <svg
          className="pointer-events-none absolute bottom-0 left-0 w-full"
          height="120"
          viewBox="0 0 1200 120"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M0 90C200 40 360 120 560 80s360-70 640 0" fill="none" stroke="#E0956E" strokeOpacity=".55" strokeWidth="1.5" />
          <path d="M0 105C220 60 380 128 580 96s340-60 620-6" fill="none" stroke="#E0956E" strokeOpacity=".35" strokeWidth="1.5" />
        </svg>

        <HeroBanners banners={BANNERS} />
      </section>

      {/* Services */}
      <section className="relative z-10 mx-auto -mt-24 max-w-6xl px-5 pb-16 sm:px-16">
        <h2 className="mb-5 text-center text-[28px] font-medium text-[#2F4F43] sm:text-[32px]" style={serif}>
          Choose the service you need now
        </h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {SERVICES.map((s) => {
            const img = photo(s.key);
            return (
              <Link
                key={s.key}
                href={`/providers?service=${s.service}`}
                aria-label={`Find ${s.name} caregivers`}
                className="group block cursor-pointer rounded-3xl border-2 border-[#E0956E]/60 bg-white p-3 shadow-[0_16px_30px_-18px_rgba(138,60,20,.55)] transition duration-200 hover:-translate-y-1.5 hover:border-[#B85530] hover:shadow-[0_26px_40px_-18px_rgba(138,60,20,.7)] focus-visible:outline focus-visible:outline-4 focus-visible:outline-[#B85530]"
              >
                <div className="h-[170px] overflow-hidden rounded-2xl">
                  <div
                    className="h-full w-full transition duration-300 group-hover:scale-105"
                    style={{ background: img ? `url(${img}) center/cover` : s.tint }}
                  />
                </div>
                <div className="relative -mt-8 flex justify-center">
                  <span className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-[#F6E3D8]">
                    <svg viewBox="0 0 24 24" width="30" height="30" {...goldStroke} aria-hidden="true">
                      {s.icon}
                    </svg>
                  </span>
                </div>
                <div className="px-2 pb-2 pt-2 text-center">
                  <h3 className="text-[24px] font-medium text-[#2F4F43]" style={serif}>
                    {s.name}
                  </h3>
                  <span
                    className="mt-3 flex items-center justify-center gap-2 rounded-full py-3 text-[16px] font-semibold text-white shadow-[0_8px_16px_-8px_rgba(120,50,20,.7)] transition group-hover:brightness-110"
                    style={{ background: GOLD }}
                  >
                    Choose
                    <span aria-hidden="true" className="transition group-hover:translate-x-1">→</span>
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Trust strip */}
      <section className="bg-[#2F4F43] text-[#EFE8D8]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-center gap-3 px-5 py-5 text-[15px] font-medium sm:flex-row sm:gap-12">
          <span>• Verified &amp; background-checked</span>
          <span>• Honest ratings &amp; reply times</span>
        </div>
      </section>

      {/* Waitlist */}
      <section className="bg-[#EEF1E6] text-[#26332B]">
        <div className="mx-auto max-w-3xl px-5 py-16 text-center sm:px-16">
          <h2 className="text-[34px] font-medium text-[#2F4F43] sm:text-[40px]" style={serif}>
            Be first in line
          </h2>
          <p className="mx-auto mt-3 max-w-md text-[#3E4D43]">
            We are opening neighbourhood by neighbourhood. Join the waitlist
            and we will tell you when care is available near you.
          </p>
          <div className="mx-auto mt-8 max-w-md text-left">
            <WaitlistForm />
          </div>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
