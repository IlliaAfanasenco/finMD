import { AuthFailure } from './policy';
// Commands are small. A caller that carries many lines passes a larger limit.
export async function readInput(request: Request, limit = 8192) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json' || !request.body)
    throw new AuthFailure(400, 'invalid');
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body.getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new AuthFailure(413, 'invalid');
    }
    chunks.push(value);
  }
  try {
    const data: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error();
    return data;
  } catch {
    throw new AuthFailure(400, 'invalid');
  }
}
