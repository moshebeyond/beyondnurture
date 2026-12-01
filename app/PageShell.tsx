import SiteNav from "./SiteNav";
import SiteFooter from "./SiteFooter";

export default function PageShell({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-[#E9F6EE] text-[#10331F]">
      <SiteNav />
      <section className="mx-auto max-w-3xl px-6 py-10">
        <h1 className="text-4xl font-medium sm:text-5xl" style={{ fontFamily: "var(--font-fraunces), serif" }}>{title}</h1>
        {intro && <p className="mt-3 text-lg text-[#4F6B58]">{intro}</p>}
        <div className="mt-8 space-y-4 leading-relaxed [&_h2]:mt-8 [&_h2]:text-2xl [&_h2]:font-semibold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-6 [&_a]:underline">
          {children}
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}
