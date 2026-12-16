// Private access gate: the whole site needs a code. The code lives only in the SITE_CODE environment
// variable (Vercel project settings), never in the repo. The cookie holds a hash of it, not the code.
export const GATE_COOKIE = 'pgq_gate';

export async function gateToken(code: string): Promise<string> {
  const data = new TextEncoder().encode(`pgq-gate:v1:${code}`);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Constant-time-ish string compare (both are fixed-length hex hashes). */
export function sameToken(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
