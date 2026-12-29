// Cloudflare Pages Function for /api/* — forwards each request to the President Louie AI
// API Worker through the API service binding (see cloudflare/api/worker.mjs).
export async function onRequest(context) {
  if (!context.env.API) {
    return new Response(JSON.stringify({ error: 'The API service is not connected.' }), {
      status: 503,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
  try {
    return await context.env.API.fetch(context.request);
  } catch (err) {
    // The Worker can be stopped before it answers (for example when it runs out of CPU time).
    console.error('[pages-api] API Worker failed:', err?.message || err);
    return new Response(JSON.stringify({ error: 'The API is unavailable right now. Please try again in a moment.' }), {
      status: 503,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
}
