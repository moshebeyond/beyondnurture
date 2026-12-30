export default function CountBadge({ n, className = "" }: { n: number; className?: string }) {
  if (!n) return null;
  return <span aria-label={`${n} new`} className={`ml-1.5 inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#E0662F] px-1.5 text-[12px] font-bold leading-5 text-white ${className}`}>{n > 99 ? "99+" : n}</span>;
}
