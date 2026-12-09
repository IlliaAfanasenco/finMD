import { readRegulatoryOriginal } from '@/features/regulatory-library/catalog.server';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const original = await readRegulatoryOriginal((await params).id);
  if (!original) return new Response(null, { status: 404 });
  const disposition = original.mediaType === 'application/pdf' ? 'inline' : 'attachment';
  return new Response(new Uint8Array(original.bytes), {
    headers: {
      'Content-Type': original.mediaType,
      'Content-Disposition':
        disposition + "; filename*=UTF-8''" + encodeURIComponent(original.filename),
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; script-src 'none'",
    },
  });
}
