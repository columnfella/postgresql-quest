// The private gate's form. Posts to /api/unlock, which sets an httpOnly cookie when the code is right.
export const metadata = { title: 'PostgreSQL Quest: locked', robots: { index: false, follow: false } };

export default async function Unlock({ searchParams }: { searchParams: Promise<{ wrong?: string }> }) {
  const { wrong } = await searchParams;
  return (
    <main className="unlock">
      <form method="post" action="/api/unlock" className="unlock-card">
        <img src="/icon.svg" alt="" width={56} height={56} />
        <h1>PostgreSQL Quest</h1>
        <p>This site is private. Enter the access code.</p>
        <input name="code" type="password" autoFocus autoComplete="current-password" aria-label="Access code" placeholder="Access code" />
        {wrong && <p className="unlock-bad">Wrong code.</p>}
        <button type="submit">Unlock</button>
      </form>
    </main>
  );
}
