/* POST /api/notify: email for The Signature launch list, saved in KV (binding ORDERS) under sub:<email>. */
export async function onRequestPost({ request, env }){
  let b; try { b = await request.json(); } catch (e) { return Response.json({ ok:false }, { status:400 }); }
  const email = String(b.email || '').trim().toLowerCase().slice(0, 120);
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) return Response.json({ ok:false, error:'bad_email' }, { status:400 });
  if (!env.ORDERS) return Response.json({ ok:false, error:'store_not_configured' }, { status:503 });
  const k = 'sub:' + email;
  if (!(await env.ORDERS.get(k))) await env.ORDERS.put(k, JSON.stringify({ email, at:new Date().toISOString(), list:'signature' }));
  return Response.json({ ok:true });
}
