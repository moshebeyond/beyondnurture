import Link from "next/link";
import fs from "fs";
import path from "path";
import SiteNav from "./SiteNav";
import HeroBanners from "./HeroBanners";

const serif = { fontFamily: "var(--font-display), serif" };
const GOLD = "#E0662F";

// Drop real photos into /public/photos (hero, pet, house, child, elderly .jpg)
// and they appear automatically; until then a soft illustrated panel is shown.
function photo(name: string) {
  const file = path.join(process.cwd(), "public", "photos", `${name}.jpg`);
  return fs.existsSync(file) ? `/photos/${name}.jpg` : null;
}


const goldStroke = {
  fill: "none",
  stroke: "#107C65",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

const SERVICES = [
  {
    key: "elderly",
    service: "senior",
    name: "Senior Assistance",
    text: "Compassionate support for seniors, from companionship to daily living assistance.",
    soon: false,
    tint: "linear-gradient(135deg,#E3EAD6,#E3EAD6)",
    icon: <path d="M12 20s-8-4.8-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.2 12 20 12 20z" />,
  },
  {
    key: "child",
    service: "child",
    name: "Babysitting",
    text: "Childcare for infants to school-age, from caregivers in your neighbourhood.",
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
    name: "Pet Sitting",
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
    name: "Housekeeping",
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
  return (
    <main className="flex-1 bg-white text-[#26332B]">
      <SiteNav />

      {/* Hero */}
      <section
        className="relative overflow-hidden"
        style={{ background: "linear-gradient(180deg,#EAF4EE,#DCEDE4)" }}
      >
        <svg
          className="pointer-events-none absolute bottom-0 left-0 w-full"
          height="120"
          viewBox="0 0 1200 120"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M0 90C200 40 360 120 560 80s360-70 640 0" fill="none" stroke="#FF9B6B" strokeOpacity=".55" strokeWidth="1.5" />
          <path d="M0 105C220 60 380 128 580 96s340-60 620-6" fill="none" stroke="#FF9B6B" strokeOpacity=".35" strokeWidth="1.5" />
        </svg>

        <HeroBanners photos={{ hero: photo("hero"), pet: photo("pet"), house: photo("house"), child: photo("child"), elderly: photo("elderly") }} />
      </section>

      {/* Services */}
      <section className="relative z-10 mx-auto -mt-24 max-w-6xl px-5 pb-16 sm:px-16">
        <h2 className="mb-5 text-center text-[28px] font-medium text-[#107C65] sm:text-[32px]" style={serif}>
          Choose the service you need now
        </h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {SERVICES.map((s) => {
                        return (
              <Link
                key={s.key}
                href={`/providers?service=${s.service}`}
                aria-label={`Find caregivers for ${s.name}`}
                className="group block cursor-pointer rounded-3xl border-2 border-[#FF9B6B]/60 bg-white p-3 shadow-[0_16px_30px_-18px_rgba(138,60,20,.55)] transition duration-200 hover:-translate-y-1.5 hover:border-[#E0662F] hover:shadow-[0_26px_40px_-18px_rgba(138,60,20,.7)] focus-visible:outline focus-visible:outline-4 focus-visible:outline-[#E0662F]"
              >
                <div className="flex h-[170px] items-center justify-center rounded-2xl bg-[#FBF8F2] p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/photos/art-${s.key}.webp`}
                    alt=""
                    className="max-h-full max-w-full object-contain transition duration-300 group-hover:scale-[1.05]"
                  />
                </div>
                <div className="relative mt-3 flex justify-center">
                  <span className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-[#F6E3D8]">
                    <svg viewBox="0 0 24 24" width="30" height="30" {...goldStroke} aria-hidden="true">
                      {s.icon}
                    </svg>
                  </span>
                </div>
                <div className="px-2 pb-2 pt-2 text-center">
                  <h3 className="text-[24px] font-medium text-[#107C65]" style={serif}>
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
      <section className="bg-[#107C65] text-[#EFE8D8]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-center gap-3 px-5 py-5 text-[15px] font-medium sm:flex-row sm:gap-12">
          <span>• No subscription, pay when they accept</span>
          <span>• Payments held until the job is done</span>
        </div>
      </section>

      {/* Key benefits */}
      <section className="bg-[#FBF8F2] text-[#26332B]">
        <div className="mx-auto max-w-6xl px-5 py-16 sm:px-16">
          <h2 className="text-center text-[34px] font-medium text-[#107C65] sm:text-[40px]" style={serif}>
            Why families choose Nurtche
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-center text-[#3E4D43]">
            Care from people in your neighbourhood, with tools that help you choose.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-5">
            {[
              ["Pay only when they accept", "No subscription and no booking fee up front. Your card is charged only once a caregiver says yes.", "M3 7h18v10H3z M3 11h18 M7 15h3"],
              ["One place for all your care", "Senior care, babysitting, pet sitting and housekeeping on one account, with one set of saved addresses.", "M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z"],
              ["Your money is protected", "Caregivers are paid after the job. If something goes wrong, report a problem and we pause the payout while we review it.", "M12 3l8 3v6c0 4.5-3.2 8.2-8 9-4.8-.8-8-4.5-8-9V6l8-3z M8.5 12.5l2.5 2.5 4.5-5"],
              ["Clear prices for more than one", "See what the hourly rate includes and exactly what each additional child, pet or person costs, before you book.", "M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6 M9 12h6"],
              ["Your address stays private", "Caregivers see where to go only after they accept, and it is hidden again once the job is done.", "M5 11l7-6 7 6v8H5z M10 19v-5h4v5"],
              ["Caregiver profiles", "Caregivers create their own profiles and we review them before they appear. Where available, background-check status shows as a badge. We do not guarantee any caregiver's conduct, so please read reviews and message before you book.", "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z"],
            ].map(([title, text, d]) => (
              <div key={title} className="w-full rounded-3xl border border-[#D9DFCB] bg-white p-6 sm:w-[calc(50%-10px)] lg:w-[calc(33.333%-14px)] shadow-[0_12px_24px_-18px_rgba(18,65,63,.5)] transition hover:-translate-y-1 hover:border-[#107C65]">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#E3F1EA]">
                  <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#107C65" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
                </span>
                <h3 className="mt-4 text-[22px] font-medium text-[#107C65]" style={serif}>{title}</h3>
                <p className="mt-2 text-[#3E4D43]">{text}</p>
              </div>
            ))}
          </div>
          <div className="mt-10 text-center">
            <Link href="/providers" className="inline-block rounded-full px-8 py-3.5 text-[17px] font-semibold text-white shadow-[0_8px_16px_-8px_rgba(120,50,20,.7)]" style={{ background: GOLD }}>
              Find care near you
            </Link>
          </div>
        </div>
      </section>

    </main>
  );
}
