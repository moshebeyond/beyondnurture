import fs from "fs";
import path from "path";
import SiteNav from "./SiteNav";
import SiteFooter from "./SiteFooter";
import WaitlistForm from "./WaitlistForm";

const serif = { fontFamily: "var(--font-fraunces), serif" };
const GOLD = "linear-gradient(180deg,#D9B968,#B8913A)";

// Drop real photos into /public/photos (hero, pet, house, child, elderly .jpg)
// and they appear automatically; until then a soft illustrated panel is shown.
function photo(name: string) {
  const file = path.join(process.cwd(), "public", "photos", `${name}.jpg`);
  return fs.existsSync(file) ? `/photos/${name}.jpg` : null;
}

const goldStroke = {
  fill: "none",
  stroke: "#B8913A",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

const SERVICES = [
  {
    key: "elderly",
    name: "Elderly Care",
    text: "Compassionate support for seniors, from companionship to daily living assistance.",
    soon: true,
    tint: "linear-gradient(135deg,#EFE3C8,#E3D2AC)",
    icon: <path d="M12 20s-8-4.8-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.2 12 20 12 20z" />,
  },
  {
    key: "child",
    name: "Nanny / Child Care",
    text: "Trusted childcare for infants to school-age, focused on safety and learning.",
    soon: true,
    tint: "linear-gradient(135deg,#F1E6CF,#E6D6B2)",
    icon: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7" />
      </>
    ),
  },
  {
    key: "pet",
    name: "Pet Care",
    text: "Loving care for your pets including walking, feeding and companionship.",
    soon: false,
    tint: "linear-gradient(135deg,#EDE2C6,#DFCDA2)",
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
    name: "House Care",
    text: "Reliable cleaning and home upkeep for a tidy, healthy space you can relax in.",
    soon: false,
    tint: "linear-gradient(135deg,#F0E5CC,#E4D3AE)",
    icon: (
      <>
        <path d="M3 11l9-8 9 8v10H3z" />
        <path d="M9 21v-6h6v6" />
      </>
    ),
  },
];

const field =
  "flex-1 px-4 py-2 text-left md:border-r md:border-[#EADFC6] md:last:border-r-0";
const label = "block text-[11px] font-semibold text-[#7A6A3E]";
const input =
  "w-full bg-transparent text-[15px] font-medium text-[#14302F] outline-none";

export default function Home() {
  const hero = photo("hero");
  return (
    <main className="min-h-screen bg-white text-[#14302F]">
      <SiteNav />

      {/* Hero */}
      <section
        className="relative overflow-hidden"
        style={{ background: "linear-gradient(180deg,#F6EFE1,#F2E9D6)" }}
      >
        <svg
          className="pointer-events-none absolute bottom-0 left-0 w-full"
          height="120"
          viewBox="0 0 1200 120"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M0 90C200 40 360 120 560 80s360-70 640 0" fill="none" stroke="#D9B968" strokeOpacity=".55" strokeWidth="1.5" />
          <path d="M0 105C220 60 380 128 580 96s340-60 620-6" fill="none" stroke="#D9B968" strokeOpacity=".35" strokeWidth="1.5" />
        </svg>

        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 pb-28 pt-10 sm:px-16 md:grid-cols-[1.1fr_1fr] md:pb-32 md:pt-14">
          <div>
            <h1
              className="text-[42px] font-medium leading-[1.05] tracking-tight text-[#12413F] sm:text-[60px]"
              style={serif}
            >
              Care When You Need It. Right Now.
            </h1>
            <p className="mt-5 max-w-[520px] text-[17px] leading-relaxed text-[#2B4A48]">
              Pet care and house care today, with child care and elderly care
              coming soon. Book a trusted neighbour in minutes.
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5 text-[13px] font-medium text-[#2B4A48]">
              {["Book in 2 minutes", "ID-verified caregivers", "Free cancel up to 5 hrs before"].map((t) => (
                <span
                  key={t}
                  className="rounded-full border border-[#E3D3AA] bg-white/70 px-3.5 py-1.5"
                >
                  {t}
                </span>
              ))}
            </div>
            <div className="mt-7 flex flex-wrap gap-3">
              <a
                href="/providers"
                className="rounded-xl px-8 py-3.5 text-[16px] font-semibold text-[#14302F] shadow-[0_6px_14px_-6px_rgba(138,104,30,.6)]"
                style={{ background: GOLD }}
              >
                Book Now
              </a>
              <a
                href="/signup"
                className="rounded-xl border border-[#D9B968] bg-white/60 px-8 py-3.5 text-[16px] font-semibold text-[#12413F]"
              >
                Become a caregiver
              </a>
            </div>
          </div>

          <div
            className="relative h-[260px] overflow-hidden rounded-3xl border-4 border-white shadow-[0_24px_44px_-24px_rgba(18,65,63,.5)] sm:h-[340px]"
            style={{
              background: hero
                ? `url(${hero}) center/cover`
                : "linear-gradient(135deg,#EADBB5,#D9C490 60%,#C8D8C5)",
            }}
          >
            {!hero && (
              <svg viewBox="0 0 24 24" className="absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 opacity-60" {...goldStroke} stroke="#fff" aria-hidden="true">
                <path d="M12 20s-8-4.8-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.2 12 20 12 20z" />
              </svg>
            )}
          </div>
        </div>
      </section>

      {/* Search card overlapping the hero */}
      <div className="relative z-10 mx-auto -mt-14 max-w-[900px] px-5">
        <form
          action="/providers"
          method="get"
          className="grid gap-1 rounded-3xl border border-[#EADFC6] bg-white p-3 shadow-[0_24px_44px_-26px_rgba(18,65,63,.45)] md:flex md:items-center md:rounded-full md:py-2.5 md:pl-6 md:pr-2.5"
        >
          <label className={field}>
            <span className={label}>Service</span>
            <select name="service" className={input} defaultValue="pet">
              <option value="pet">Pet care</option>
              <option value="house">House care</option>
            </select>
          </label>
          <label className={field}>
            <span className={label}>Where</span>
            <input name="where" placeholder="City or ZIP" className={input} />
          </label>
          <label className={field}>
            <span className={label}>Date</span>
            <input type="date" name="date" className={input} />
          </label>
          <label className={field}>
            <span className={label}>Time</span>
            <input type="time" name="time" className={input} />
          </label>
          <button
            type="submit"
            className="mt-1 rounded-full px-8 py-3.5 text-[15px] font-semibold text-[#14302F] md:mt-0"
            style={{ background: GOLD }}
          >
            Search
          </button>
        </form>
      </div>

      {/* Services */}
      <section className="mx-auto max-w-6xl px-5 pb-16 pt-14 sm:px-16">
        <h2 className="text-center text-[34px] font-medium text-[#12413F]" style={serif}>
          Our Services
        </h2>
        <p className="mt-2 text-center text-[#4A6462]">
          Reliable care solutions tailored to your needs
        </p>
        <div className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {SERVICES.map((s) => {
            const img = photo(s.key);
            return (
              <div
                key={s.key}
                className="rounded-3xl border border-[#E3D3AA] bg-white p-3 shadow-[0_14px_28px_-20px_rgba(138,104,30,.6)]"
              >
                <div
                  className="h-[150px] rounded-2xl"
                  style={{
                    background: img ? `url(${img}) center/cover` : s.tint,
                  }}
                />
                <div className="relative -mt-7 flex justify-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full border-4 border-white bg-[#F6EBCF]">
                    <svg viewBox="0 0 24 24" width="26" height="26" {...goldStroke} aria-hidden="true">
                      {s.icon}
                    </svg>
                  </span>
                </div>
                <div className="px-3 pb-4 pt-2 text-center">
                  <h3 className="text-[22px] font-medium text-[#12413F]" style={serif}>
                    {s.name}
                  </h3>
                  {s.soon && (
                    <span className="mt-1 inline-block rounded-full bg-[#F6EBCF] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A6A1E]">
                      Coming soon
                    </span>
                  )}
                  <p className="mt-2 text-[14px] leading-relaxed text-[#4A6462]">
                    {s.text}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Trust strip */}
      <section className="bg-[#12413F] text-[#F3E6C4]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-center gap-3 px-5 py-5 text-[15px] font-medium sm:flex-row sm:gap-12">
          <span>• Verified &amp; background-checked</span>
          <span>• Honest ratings &amp; reply times</span>
          <span>• Free cancellation up to 5 hours before</span>
        </div>
      </section>

      {/* Waitlist */}
      <section className="bg-[#F6EFE1] text-[#14302F]">
        <div className="mx-auto max-w-3xl px-5 py-16 text-center sm:px-16">
          <h2 className="text-[34px] font-medium text-[#12413F] sm:text-[40px]" style={serif}>
            Be first in line
          </h2>
          <p className="mx-auto mt-3 max-w-md text-[#2B4A48]">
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
