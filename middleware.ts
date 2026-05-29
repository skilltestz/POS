import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

const PUBLIC_PATHS = ['/login', '/api/auth']
const SESSION_MAX_DAYS = 30

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()
  const path = request.nextUrl.pathname
  const isPublic = PUBLIC_PATHS.some((p) => path.startsWith(p))

  if (!user && !isPublic) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  if (user && !isPublic) {
    // Check 30-day session expiry via last_login_at
    const { data: userData } = await supabase
      .from('users')
      .select('last_login_at')
      .eq('id', user.id)
      .single()

    if (userData?.last_login_at) {
      const daysSinceLogin =
        (Date.now() - new Date(userData.last_login_at).getTime()) /
        (1000 * 60 * 60 * 24)

      if (daysSinceLogin > SESSION_MAX_DAYS) {
        await supabase.auth.signOut()
        return NextResponse.redirect(new URL('/login?expired=1', request.url))
      }
    }
  }

  if (user && path === '/login') {
    return NextResponse.redirect(new URL('/select-portal', request.url))
  }

  // Prevent browser bfcache from serving stale authenticated pages.
  // Without this, Back/Forward can restore a layout whose React state
  // points at a different portal/session and freezes the auth guard.
  if (!isPublic) {
    response.headers.set('Cache-Control', 'no-store, must-revalidate')
  }

  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
