import { useLayoutEffect, useRef } from 'react'

/** Largest whole-pixel font size between min and max at which the element's content fits. */
function fit(el: HTMLElement, max: number, min: number): void {
  let lo = min
  let hi = max
  // Binary search: about 6 layouts instead of one per pixel step.
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    el.style.fontSize = `${mid}px`
    const fits = el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1
    if (fits) lo = mid
    else hi = mid - 1
  }
  el.style.fontSize = `${lo}px`
}

/**
 * Shrinks text until it fits its box. Re-runs when `key` changes and once the
 * bundled fonts have loaded, since the fallback font measures differently.
 */
export function useFitText<T extends HTMLElement>(key: string, max: number, min: number) {
  const ref = useRef<T>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    fit(el, max, min)
    let cancelled = false
    void document.fonts.ready.then(() => {
      if (!cancelled && ref.current) fit(ref.current, max, min)
    })
    return () => {
      cancelled = true
    }
  }, [key, max, min])

  return { ref }
}
