import Link from "next/link";

export default function SiteFooter() {
  return (
    <footer className="bg-[#1F3A30] px-5 py-8 text-sm text-white/80 sm:px-16">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 sm:flex-row">
        <span style={{ fontFamily: "var(--font-display), serif" }} className="text-lg text-white">
          Beyond Nurture
        </span>
        <div className="flex flex-wrap justify-center gap-x-6 gap-y-2">
          <Link href="/providers">Find care</Link>
          <Link href="/become-caregiver">Become a caregiver</Link>
          <Link href="/about">About</Link>
          <Link href="/faq">FAQ</Link>
          <Link href="/contact">Contact</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </div>
        <span>© 2026 Beyond Nurture</span>
      </div>
    </footer>
  );
}
