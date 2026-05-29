'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

/**
 * Global guard against stale state from the browser's Back/Forward Cache (bfcache)
 * and the Next.js App Router client-side cache.
 *
 * Browsers restore the full JS state when navigating via Back/Forward, which
 * leaves React state, contexts, and in-flight fetches frozen. Combined with
 * the App Router's RSC cache, that can show a page whose layout/auth state
 * belongs to a previous session.
 *
 * On every restore (`pageshow` with `event.persisted === true`) we call
 * `router.refresh()` to:
 *  - re-run server components and middleware (so auth is re-validated)
 *  - invalidate the App Router cache for the current URL
 *  - trigger client effects (auth listeners, context providers) to re-init
 */
export default function BFCacheGuard() {
  const router = useRouter()

  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) router.refresh()
    }

    window.addEventListener('pageshow', onPageShow)
    return () => {
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [router])

  return null
}
