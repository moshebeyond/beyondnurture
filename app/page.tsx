import Link from "next/link";
import SiteNav from "./SiteNav";
import WaitlistForm from "./WaitlistForm";

const serif = { fontFamily: "var(--font-fraunces), serif" };

const SERVICES = [
  {
    name: "Pet care",
    text: "Walks, sitting and overnight stays.",
    soon: false,
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="#0B7A48" aria-hidden="true">
        <circle cx="6" cy="10" r="2.2" />
        <circle cx="10.5" cy="6" r="2.2" />
        <circle cx="15.5" cy="6" r="2.2" />
        <circle cx="19" cy="10" r="2.2" />
        <path d="M12.5 12c-3 0-6 3-6 5.2 0 1.6 1.4 2.3 3 2.3 1 0 2-.4 3-.4s2 .4 3 .4c1.6 0 3-.7 3-2.3 0-2.2-3-4.8-6-4.8z" />
      </svg>
    ),
  },
  {
    name: "House care",
    text: "Cleaning, laundry and home upkeep.",
    soon: false,
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#0B7A48" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 11l9-8 9 8v10H3z" />
        <path d="M9 21v-6h6v6" />
      </svg>
    ),
  },
  {
    name: "Child care",
    text: "Nannies and after-school help.",
    soon: true,
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#0B7A48" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7" />
      </svg>
    ),
  },
  {
    name: "Elderly care",
    text: "Companionship and daily support.",
    soon: true,
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#0B7A48" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 20s-8-4.8-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.2 12 20 12 20z" />
      </svg>
    ),
  },
];

const field =
  "flex-1 px-4 py-2 text-left md:border-r md:border-[#F0E2C4] md:last:border-r-0";
const label = "block text-[11px] font-semibold text-[#5E6B5A]";
const input =
  "w-full bg-transparent text-[15px] font-medium text-[#1F2A1E] outline-none";

export default function Home() {
  return (
    <main className="min-h-screen bg-[#E9F6EE] text-[#10331F]">
      {/* Top band */}
      <section
        className="relative overflow-hidden text-white"
        style={{ background: "linear-gradient(160deg,#14A062,#0B7A48)" }}
      >
        <svg
          className="pointer-events-none absolute -left-32 -top-44 hidden sm:block"
          width="560"
          height="480"
          viewBox="0 0 520 460"
          aria-hidden="true"
        >
          <path
            d="M60 40c120-60 300-40 380 60s20 220-80 280S110 440 40 320 -60 100 60 40z"
            fill="#fff"
            fillOpacity=".10"
          />
        </svg>
        <svg
          className="pointer-events-none absolute -right-36 top-8 hidden sm:block"
          width="500"
          height="430"
          viewBox="0 0 480 420"
          aria-hidden="true"
        >
          <path
            d="M120 30c130-50 300 20 330 150s-60 230-190 230S20 330 30 210 20 70 120 30z"
            fill="#FFD84D"
            fillOpacity=".22"
          />
        </svg>

        <div className="relative">
          <SiteNav variant="band" />
          <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-5 pb-14 pt-6 text-center sm:px-16">
            <h1
              className="max-w-[860px] text-[40px] font-medium leading-[1.08] tracking-tight sm:text-[60px]"
              style={serif}
            >
              Welcome to the neighbourhood that looks after{" "}
              <span className="text-[#FFD84D]">each other.</span>
            </h1>
            <p className="max-w-[560px] text-[17px] leading-relaxed text-white/90 sm:text-[18px]">
              Book a trusted, verified neighbour for pets, home, kids or
              elders.
            </p>

            <form
              action="/providers"
              method="get"
              className="mt-2 grid w-full max-w-[880px] gap-1 rounded-3xl bg-white p-3 text-[#1F2A1E] shadow-[0_24px_44px_-24px_rgba(0,0,0,0.55)] md:flex md:items-center md:rounded-full md:py-2.5 md:pl-6 md:pr-2.5"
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
                <input
                  name="where"
                  placeholder="City or ZIP"
                  className={input}
                />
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
                className="mt-1 rounded-full bg-[#FF6B3D] px-8 py-3.5 text-[15px] font-semibold text-white md:mt-0"
              >
                Search
              </button>
            </form>
            <p className="text-sm font-semibold text-[#FFD84D]">
              Send a booking request in under 2 minutes.
            </p>
          </div>
        </div>
      </section>

      {/* Bottom section */}
      <section className="mx-auto max-w-6xl px-5 pb-16 pt-9 sm:px-16">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SERVICES.map((s) => (
            <div
              key={s.name}
              className="flex flex-col gap-2.5 rounded-xl border border-[#CDE8D7] bg-white p-[22px]"
            >
              {s.icon}
              <div className="flex items-center gap-2">
                <h3 className="text-[22px] font-semibold" style={serif}>
                  {s.name}
                </h3>
                {s.soon && (
                  <span className="rounded-full bg-[#E9F6EE] px-2 py-0.5 text-[11px] font-semibold text-[#0B7A48]">
                    Coming soon
                  </span>
                )}
              </div>
              <p className="text-sm leading-relaxed text-[#4F6B58]">{s.text}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 grid gap-5 border-t border-[#CDE8D7] pt-6 text-[15px] sm:grid-cols-3">
          <div>
            <b>Verified identity</b>
            <p className="mt-1 text-[#4F6B58]">
              Government ID checked before any booking.
            </p>
          </div>
          <div>
            <b>Background checked</b>
            <p className="mt-1 text-[#4F6B58]">
              Screened before the first booking.
            </p>
          </div>
          <div>
            <b>Honest ratings</b>
            <p className="mt-1 text-[#4F6B58]">
              Reviews and reply times shown publicly.
            </p>
          </div>
        </div>
      </section>

      {/* Waitlist */}
      <section className="bg-[#0B7A48] text-white">
        <div className="mx-auto max-w-3xl px-5 py-16 text-center sm:px-16">
          <h2 className="text-[34px] font-medium sm:text-[40px]" style={serif}>
            Be first in line
          </h2>
          <p className="mx-auto mt-3 max-w-md text-white/85">
            We are opening neighbourhood by neighbourhood. Join the waitlist
            and we will tell you when care is available near you.
          </p>
          <div className="mx-auto mt-8 max-w-md text-left">
            <WaitlistForm />
          </div>
        </div>
      </section>

      <footer className="bg-[#10331F] px-5 py-8 text-sm text-white/80 sm:px-16">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 sm:flex-row">
          <span style={serif} className="text-lg text-white">
            Beyond Nurture
          </span>
          <div className="flex gap-6">
            <Link href="/providers">Find care</Link>
            <Link href="/signup">Become a caregiver</Link>
            <Link href="/login">Log in</Link>
          </div>
          <span>© 2026 Beyond Nurture</span>
        </div>
      </footer>
    </main>
  );
}
