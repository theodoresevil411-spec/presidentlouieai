// Cloudflare Pages Function for /api/* — forwards each request to the President Louie AI
// API server (Railway) through the API_ORIGIN variable in wrangler.toml.
export async function onRequest(context) {
  const origin = context.env.API_ORIGIN;
  if (!origin) {
    return new Response(JSON.stringify({ error: 'The API address is not set.' }), {
      status: 503,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
  const incoming = new URL(context.request.url);
  const target = new URL(incoming.pathname + incoming.search, origin);
  const method = context.request.method.toUpperCase();
  const headers = new Headers(context.request.headers);
  headers.delete('host');
  const init = { method, headers, redirect: 'manual' };
  if (method !== 'GET' && method !== 'HEAD') init.body = await context.request.arrayBuffer();
  try {
    return await fetch(target.toString(), init);
  } catch (err) {
    console.error('[pages-api] API request failed:', err?.message || err);
    return new Response(JSON.stringify({ error: 'The API is unavailable right now. Please try again in a moment.' }), {
      status: 503,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
}
