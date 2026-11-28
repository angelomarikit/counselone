/** Hero product visual from approved design reference (01-hero). */
export function HeroProductShowcase() {
  return (
    <figure className="relative mx-auto w-full max-w-[min(100%,24rem)] min-w-0 sm:mx-0 sm:mr-auto sm:max-w-[28rem] lg:max-w-[32rem] xl:max-w-[36rem]">
      <div className="pointer-events-none absolute -inset-2.5 -z-10 rounded-[1.5rem] bg-muted-gold/10 blur-xl" aria-hidden />
      <img
        src="/marketing/hero/dashboard-showcase.gif"
        width={1200}
        height={900}
        alt="CounselOne firm workspace preview showing matters, billing trends, and activity charts (demonstration data)"
        className="w-full rounded-xl border border-midnight-navy/10 shadow-(--shadow-elevated) sm:rounded-2xl"
        loading="eager"
        fetchPriority="high"
        decoding="async"
      />
      <figcaption className="mt-2 text-center text-[11px] text-muted">
        Demonstration preview — not live client data
      </figcaption>
    </figure>
  )
}