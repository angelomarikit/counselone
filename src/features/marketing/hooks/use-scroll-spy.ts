import { useEffect, useState } from 'react'

export function useScrollSpy(sectionIds: string[], offset = 96) {
  const [active, setActive] = useState(sectionIds[0] ?? '')

  useEffect(() => {
    const onScroll = () => {
      let current = sectionIds[0] ?? ''
      for (const id of sectionIds) {
        const el = document.getElementById(id)
        if (!el) continue
        if (el.getBoundingClientRect().top - offset <= 0) current = id
      }
      setActive(current)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [sectionIds, offset])

  return active
}

export function scrollToSection(id: string, offset = 88) {
  const el = document.getElementById(id)
  if (!el) return
  const top = el.getBoundingClientRect().top + window.scrollY - offset
  window.scrollTo({ top, behavior: 'smooth' })
}