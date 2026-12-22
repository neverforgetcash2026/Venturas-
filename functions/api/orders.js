/* GET /api/orders: all orders for the owner, newest first. The admin key goes in the x-admin-key header; only its SHA-256 is stored here
   (or set an ADMIN_KEY secret in Cloudflare to use another key). */
const ADMIN_HASH = 'df7f9de0ee8aeab1c6ca8494a6fe11fb9a46a1e5a821dab0c39782360bc732c8';
export async function onRequestGet({ request, env }){
  const given = request.headers.get('x-admin-key') || '';
  const hex = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(given)))].map(b => b.toString(16).padStart(2, '0')).join('');
  if (!given || (hex !== ADMIN_HASH && given !== env.ADMIN_KEY)) return Response.json({ ok:false, error:'unauthorized' }, { status:401 });
  if (!env.ORDERS) return Response.json({ ok:false, error:'store_not_configured' }, { status:503 });
  const keys = []; let cursor;
  do { const r = await env.ORDERS.list({ prefix:'order:', cursor }); keys.push(...r.keys.map(k => k.name)); cursor = r.list_complete ? null : r.cursor; } while (cursor && keys.length < 2000);
  const latest = keys.sort().reverse().slice(0, 300);
  const orders = (await Promise.all(latest.map(k => env.ORDERS.get(k, { type:'json' })))).filter(Boolean);
  const subs = []; cursor = undefined;
  do { const r = await env.ORDERS.list({ prefix:'sub:', cursor }); subs.push(...r.keys.map(k => k.name.slice(4))); cursor = r.list_complete ? null : r.cursor; } while (cursor && subs.length < 5000);
  return Response.json({ ok:true, count:keys.length, orders, subscribers:subs }, { headers:{ 'cache-control':'no-store' } });
}
