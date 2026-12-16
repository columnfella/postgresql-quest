import { NextResponse, type NextRequest } from 'next/server';
import { GATE_COOKIE, gateToken, sameToken } from './lib/gate';

// Everything except the unlock page and its form handler needs the access cookie.
export async function middleware(req: NextRequest) {
  const code = process.env.SITE_CODE;
  if (!code) {
    // fail closed in production; local development stays open
    if (process.env.NODE_ENV === 'production') return new NextResponse('Site locked: SITE_CODE is not configured.', { status: 503 });
    return NextResponse.next();
  }
  const got = req.cookies.get(GATE_COOKIE)?.value ?? '';
  if (got && sameToken(got, await gateToken(code))) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith('/api/')) return new NextResponse('Locked', { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = '/unlock';
  url.search = '';
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/((?!unlock|api/unlock|_next/static|_next/image|icon.svg|favicon.ico).*)'],
};
