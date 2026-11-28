/** Hero product visual from approved design reference (01-hero). */
export function HeroProductShowcase() {
  return (
    <figure className="relative mx-auto w-full max-w-[640px] lg:max-w-none">
      <div className="pointer-events-none absolute -inset-3 -z-10 rounded-[1.75rem] bg-muted-gold/10 blur-2xl" aria-hidden />
      <img
        src="/marketing/hero/dashboard-reference.jpg"
        width={1200}
        height={900}
        alt="CounselOne firm workspace preview showing matters, billing trends, and activity charts (demonstration data)"
        className="w-full rounded-2xl border border-midnight-navy/10 shadow-(--shadow-elevated)"
        loading="eager"
        fetchPriority="high"
      />
      <figcaption className="mt-2 text-center text-[11px] text-muted">
        Demonstration preview — not live client data
      </figcaption>
    </figure>
  )
}