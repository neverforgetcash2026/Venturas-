/* GET /api/orders: all orders for the owner, newest first. Needs the ADMIN_KEY secret in the x-admin-key header. */
export async function onRequestGet({ request, env }){
  if (!env.ADMIN_KEY || request.headers.get('x-admin-key') !== env.ADMIN_KEY) return Response.json({ ok:false, error:'unauthorized' }, { status:401 });
  if (!env.ORDERS) return Response.json({ ok:false, error:'store_not_configured' }, { status:503 });
  const keys = []; let cursor;
  do { const r = await env.ORDERS.list({ prefix:'order:', cursor }); keys.push(...r.keys.map(k => k.name)); cursor = r.list_complete ? null : r.cursor; } while (cursor && keys.length < 2000);
  const latest = keys.sort().reverse().slice(0, 300);
  const orders = (await Promise.all(latest.map(k => env.ORDERS.get(k, { type:'json' })))).filter(Boolean);
  const subs = []; cursor = undefined;
  do { const r = await env.ORDERS.list({ prefix:'sub:', cursor }); subs.push(...r.keys.map(k => k.name.slice(4))); cursor = r.list_complete ? null : r.cursor; } while (cursor && subs.length < 5000);
  return Response.json({ ok:true, count:keys.length, orders, subscribers:subs }, { headers:{ 'cache-control':'no-store' } });
}
