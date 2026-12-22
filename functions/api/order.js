/* POST /api/order: a customer's order from the shop. Saved in KV (binding ORDERS) and, if TG_TOKEN + TG_CHAT are set,
   sent to the owner's Telegram. Prices are re-checked here against the price list, so a changed page can't set its own total. */
const PRICES = { 'Full set':{ ngn:40000, usd:29 }, 'Top':{ ngn:18000, usd:13 }, 'Joggers':{ ngn:22000, usd:16 } };
const ESSENTIALS = new Set(['ess-black', 'ess-white', 'ess-mix']);
const SIGNATURE = new Set(['sig-otv-mono', 'sig-otv-black', 'sig-crown-white']);
const SIZES = new Set(['XS', 'S', 'M', 'L', 'XL', 'XXL']);
const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n);
const bad = (m, s = 400) => Response.json({ ok:false, error:m }, { status:s });

export async function onRequestPost({ request, env }){
  let o; try { o = await request.json(); } catch (e) { return bad('bad_json'); }
  const c = o.customer || {};
  const email = clean(c.email, 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad('bad_email');
  const customer = { email, name:clean(c.name, 80), phone:clean(c.phone, 40), address:clean(c.address, 240) };
  if (!customer.name || !customer.phone || !customer.address) return bad('missing_fields');
  const items = [];
  for (const i of (Array.isArray(o.items) ? o.items : []).slice(0, 30)) {
    const id = clean(i.id, 40), piece = clean(i.piece, 20), size = clean(i.size, 5), qty = Math.max(1, Math.min(20, parseInt(i.qty, 10) || 1));
    if (!(ESSENTIALS.has(id) || SIGNATURE.has(id)) || !PRICES[piece] || !SIZES.has(size)) return bad('bad_item');
    const pr = ESSENTIALS.has(id) ? PRICES[piece] : null;                 // Signature prices: confirmed by email
    items.push({ id, name:clean(i.name, 60), piece, size, qty, ngn:pr ? pr.ngn * qty : null, usd:pr ? pr.usd * qty : null });
  }
  if (!items.length) return bad('empty');
  const total = items.reduce((s, i) => ({ ngn:s.ngn + (i.ngn || 0), usd:s.usd + (i.usd || 0) }), { ngn:0, usd:0 });
  const id = 'OSAS-' + Date.now().toString(36).toUpperCase().slice(-6) + Math.random().toString(36).slice(2, 4).toUpperCase();
  const order = { id, at:new Date().toISOString(), status:'new', currency:o.currency === 'usd' ? 'usd' : 'ngn', customer, items, total,
    priceToConfirm:items.some(i => i.ngn == null), ua:clean(request.headers.get('user-agent'), 160), country:(request.cf && request.cf.country) || '' };
  if (!env.ORDERS) return bad('store_not_configured', 503);
  await env.ORDERS.put('order:' + order.at + ':' + id, JSON.stringify(order));
  if (env.TG_TOKEN && env.TG_CHAT) {
    const n = v => '₦' + v.toLocaleString('en-NG'), u = v => '$' + v;
    const text = `🛍 <b>New order ${id}</b>\n` + items.map(i => `• ${i.name} · ${i.piece} · ${i.size} × ${i.qty}` + (i.ngn != null ? ` = ${n(i.ngn)}` : ' (price to confirm)')).join('\n')
      + `\n<b>Total: ${n(total.ngn)} / ${u(total.usd)}</b>${order.priceToConfirm ? ' + Signature' : ''}\n\n👤 ${customer.name}\n✉️ ${customer.email}\n📞 ${customer.phone}\n📍 ${customer.address}`;
    try { await fetch(`https://api.telegram.org/bot${env.TG_TOKEN}/sendMessage`, { method:'POST', headers:{ 'content-type':'application/json' },
      body:JSON.stringify({ chat_id:env.TG_CHAT, text:text.replace(/&/g, '&amp;').replace(/<(?!\/?b>)/g, '&lt;'), parse_mode:'HTML' }) }); } catch (e) {}
  }
  return Response.json({ ok:true, id });
}
