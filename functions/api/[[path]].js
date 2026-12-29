// Cloudflare Pages Function for /api/* — forwards each request to the President Louie AI
// API Worker through the API service binding (see cloudflare/api/worker.mjs).
export async function onRequest(context) {
  if (!context.env.API) {
    return new Response(JSON.stringify({ error: 'The API service is not connected.' }), {
      status: 503,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
  return context.env.API.fetch(context.request);
}
