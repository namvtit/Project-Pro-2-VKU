/* global globalThis */
// Model bytes are cached by the inference worker, outside the service worker
// lifecycle, so large downloads can finish even if its event handler expires.
const cacheName = 'chefone-onnx-117302d';

export async function loadModelBytes(url) {
  const cache = await globalThis.caches?.open(cacheName).catch(() => null);
  const hit = await cache?.match(url);
  if (hit) return new Uint8Array(await hit.arrayBuffer());
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok || response.headers.get('content-type')?.includes('text/html')) {
    throw new Error(`Model file unavailable: ${new URL(url).pathname}`);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (cache) await cache.put(url, new Response(bytes)).catch(() => {});
  return bytes;
}
