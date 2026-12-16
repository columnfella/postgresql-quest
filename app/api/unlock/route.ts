import { NextResponse, type NextRequest } from 'next/server';
import { GATE_COOKIE, gateToken, sameToken } from '@/lib/gate';

export const runtime = 'edge';

export async function POST(req: NextRequest) {
  const code = process.env.SITE_CODE ?? '';
  const form = await req.formData().catch(() => null);
  const tried = String(form?.get('code') ?? '').trim();
  const ok = !!code && sameToken(await gateToken(tried), await gateToken(code));
  // small delay against guessing
  await new Promise((r) => setTimeout(r, ok ? 0 : 600));
  const res = NextResponse.redirect(new URL(ok ? '/' : '/unlock?wrong=1', req.url), 303);
  if (ok) res.cookies.set(GATE_COOKIE, await gateToken(code), { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 90 });
  return res;
}
