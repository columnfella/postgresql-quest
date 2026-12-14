import { chapterLabs, loadCourse } from '@/lib/content';

// One static JSON file per chapter with its SQL Lab exercises (prompts, setup, reference solutions), built at build
// time. The reference solution has to reach the browser: grading runs PostgreSQL in the player's own tab.
export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return loadCourse().chapters.map((c) => ({ id: c.id }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const labs = chapterLabs(id);
  if (!labs) return new Response('Not found', { status: 404 });
  return Response.json(labs);
}
