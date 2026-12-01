// My Khata Shop - everyone can sell and buy. Needs backend.sql (shop_* functions) and window.__ks (cloud.js).
(function () {
  'use strict';
  const CATS = ['Grocery', 'Clothes', 'Electronics', 'Home', 'Beauty', 'Food', 'Mobile', 'Other'];
  const EMO = ['📦', '🛒', '👕', '👟', '📱', '💻', '🎧', '🍚', '🥛', '🍞', '🧴', '🏠', '🔧', '📚', '🎁'];
  const S = { tab: 'browse', q: '', cat: '', items: null, mine: null, orders: null, me: null, cart: {}, err: '', busy: false, form: null };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const R = n => 'Rs ' + Math.round(+n || 0).toLocaleString('en-US');
  const ks = () => window.__ks && window.__ks.rpc ? window.__ks : null;
  let root = null;

  function toast(t) {
    document.querySelector('.shop-toast') && document.querySelector('.shop-toast').remove();
    const d = document.createElement('div'); d.className = 'shop-toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2600);
  }
  async function call(fn, args) {
    const k = ks(); if (!k || !navigator.onLine) throw new Error('Internet is needed for the shop');
    const r = await k.rpc(fn, args || {}); if (r.error) throw new Error((r.error.message || 'Error').replace(/^.*?exception:?\s*/i, '')); return r.data;
  }
  async function load(what) {
    S.err = ''; S.busy = true; paint();
    try {
      if (!S.me) S.me = await call('shop_me');
      if (what === 'browse') S.items = await call('shop_list', { p_q: S.q, p_cat: S.cat });
      if (what === 'mine') S.mine = await call('shop_my_items');
      if (what === 'orders') S.orders = await call('shop_my_orders');
    } catch (e) { S.err = e.message; }
    S.busy = false; paint();
  }
  const cartCount = () => Object.values(S.cart).reduce((a, b) => a + b.qty, 0);
  const cartTotal = () => Object.values(S.cart).reduce((a, b) => a + b.qty * b.price, 0);

  function addCart(it) {
    const c = S.cart[it.id] || (S.cart[it.id] = { id: it.id, title: it.title, price: +it.price, emoji: it.emoji, max: it.qty, qty: 0 });
    if (c.qty >= it.qty) return toast('Only ' + it.qty + ' in stock');
    c.qty++; c.max = it.qty; paint(); toast('Added: ' + it.title);
  }
  async function checkout(note) {
    const lines = Object.values(S.cart).map(c => ({ id: c.id, qty: c.qty }));
    if (!lines.length) return;
    S.busy = true; paint();
    try { const r = await call('shop_place_order', { p_lines: lines, p_note: note || '' }); S.cart = {}; S.tab = 'orders'; S.form = null; toast('Order placed - ' + R(r.total)); load('orders'); }
    catch (e) { S.busy = false; toast(e.message); paint(); }
  }
  async function saveForm() {
    const rows = [...root.querySelectorAll('.sf-row')].map(r => ({
      id: r.dataset.id || '', title: r.querySelector('[name=t]').value, price: r.querySelector('[name=p]').value,
      qty: r.querySelector('[name=q]').value, category: r.querySelector('[name=c]').value, emoji: r.querySelector('[name=e]').value,
      descr: r.querySelector('[name=d]').value
    })).filter(x => x.title.trim() || x.price || x.qty);
    if (!rows.length) return toast('Add at least one item');
    for (const x of rows) { if (!x.title.trim()) return toast('Item name is required'); if (x.price === '' || +x.price < 0) return toast('Price? ' + x.title); if (x.qty === '' || +x.qty < 0) return toast('Quantity? ' + x.title); x.price = +x.price; x.qty = parseInt(x.qty, 10); }
    S.busy = true; paint();
    try { const n = await call('shop_save_items', { p_items: rows }); S.form = null; S.tab = 'mine'; toast(n + ' item(s) saved'); load('mine'); }
    catch (e) { S.busy = false; toast(e.message); paint(); }
  }
  const rowHTML = it => `<div class="sf-row" data-id="${it.id || ''}">
    <div class="sf-top"><select name="e">${EMO.map(e => `<option ${e === it.emoji ? 'selected' : ''}>${e}</option>`).join('')}</select>
    <input name="t" placeholder="Item name" maxlength="80" value="${esc(it.title)}"><button class="sf-x" title="Remove row">✕</button></div>
    <div class="sf-grid"><input name="p" type="number" min="0" step="any" inputmode="decimal" placeholder="Price (Rs)" value="${it.price ?? ''}">
    <input name="q" type="number" min="0" step="1" inputmode="numeric" placeholder="Stock" value="${it.qty ?? ''}">
    <select name="c">${CATS.map(c => `<option ${c === it.category ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
    <input name="d" placeholder="Details (optional)" maxlength="400" value="${esc(it.descr)}"></div>`;

  function card(it) {
    const inCart = S.cart[it.id] ? S.cart[it.id].qty : 0;
    return `<div class="sh-card"><div class="sh-em">${esc(it.emoji)}</div><div class="sh-b"><div class="sh-t">${esc(it.title)}</div>
      <div class="sh-s">${esc(it.seller || 'Seller')} · ${esc(it.category)}</div>${it.descr ? `<div class="sh-d">${esc(it.descr)}</div>` : ''}
      <div class="sh-r"><b>${R(it.price)}</b><span class="${it.qty < 4 ? 'low' : ''}">${it.qty} left</span></div></div>
      ${it.mine ? '<div class="sh-mine">Your item</div>' : `<button class="sh-add" data-add="${it.id}">${inCart ? 'In cart (' + inCart + ') +' : 'Add to cart'}</button>`}</div>`;
  }
  function body() {
    if (S.form) {
      return `<div class="sh-form"><h3>${S.form.length === 1 && S.form[0].id ? 'Edit item' : 'Sell items'}</h3>
        <p class="sh-hint">Add as many items as you want, then save once.</p><div id="sf-rows">${S.form.map(rowHTML).join('')}</div>
        <button class="sh-ghost" id="sf-more">+ Add another item</button>
        <div class="sh-actions"><button class="sh-ghost" id="sf-cancel">Cancel</button><button class="sh-main" id="sf-save" ${S.busy ? 'disabled' : ''}>Save all</button></div></div>`;
    }
    if (S.tab === 'cart') {
      const L = Object.values(S.cart);
      if (!L.length) return '<div class="sh-empty">🛒<br>Your cart is empty</div>';
      return `<div class="sh-form">${L.map(c => `<div class="sh-line"><span>${esc(c.emoji)} ${esc(c.title)}<small>${R(c.price)} each</small></span>
        <span class="sh-qty"><button data-dec="${c.id}">−</button><b>${c.qty}</b><button data-inc="${c.id}">+</button></span><b>${R(c.price * c.qty)}</b></div>`).join('')}
        <input id="sh-note" placeholder="Note for seller (optional)" maxlength="300">
        <div class="sh-total"><span>Total</span><b>${R(cartTotal())}</b></div>
        <button class="sh-main" id="sh-buy" ${S.busy ? 'disabled' : ''}>Place order</button></div>`;
    }
    if (S.tab === 'mine') {
      if (!S.mine) return '';
      if (!S.mine.length) return '<div class="sh-empty">🏷️<br>You are not selling anything yet.<br>Tap “Sell” to list many items at once.</div>';
      return S.mine.map(it => `<div class="sh-card"><div class="sh-em">${esc(it.emoji)}</div><div class="sh-b"><div class="sh-t">${esc(it.title)}</div>
        <div class="sh-s">${esc(it.category)}${it.qty === 0 ? ' · <b class="low">Sold out</b>' : ''}</div><div class="sh-r"><b>${R(it.price)}</b><span>${it.qty} in stock</span></div></div>
        <div class="sh-btns"><button class="sh-ghost" data-edit="${it.id}">Edit</button><button class="sh-ghost red" data-del="${it.id}">Delete</button></div></div>`).join('');
    }
    if (S.tab === 'orders') {
      if (!S.orders) return '';
      if (!S.orders.length) return '<div class="sh-empty">📋<br>No orders yet</div>';
      return S.orders.map(o => `<div class="sh-card col"><div class="sh-r"><b>${o.role === 'buy' ? 'Bought from' : 'Sold to'} ${esc(o.other)}</b><span class="st ${o.status}">${o.status}</span></div>
        ${(o.lines || []).map(l => `<div class="sh-s">${l.qty} × ${esc(l.title)} — ${R(l.price * l.qty)}</div>`).join('')}
        ${o.note ? `<div class="sh-d">“${esc(o.note)}”</div>` : ''}<div class="sh-r"><b>${R(o.total)}</b><span>${new Date(o.created_at).toLocaleDateString('en-GB')}</span></div>
        <div class="sh-btns">${o.role === 'sell' && o.status === 'pending' ? `<button class="sh-main sm" data-st="${o.id}:accepted">Accept</button>` : ''}
        ${o.role === 'sell' && o.status === 'accepted' ? `<button class="sh-main sm" data-st="${o.id}:delivered">Mark delivered</button>` : ''}
        ${(o.status === 'pending' || (o.role === 'sell' && o.status === 'accepted')) ? `<button class="sh-ghost red" data-st="${o.id}:cancelled">Cancel</button>` : ''}</div></div>`).join('');
    }
    if (!S.items) return '';
    return S.items.length ? `<div class="sh-grid">${S.items.map(card).join('')}</div>` : '<div class="sh-empty">🔍<br>No items found</div>';
  }
  function paint() {
    if (!root) return;
    const keep = root.querySelector('#sh-q'), focus = document.activeElement === keep;
    root.innerHTML = `<div class="sh-head"><div><h2>Shop</h2><button class="sh-nick" id="sh-nick">${esc(S.me ? S.me.nick : '…')} ✎</button></div>
      <button class="sh-main" id="sh-sell">+ Sell</button></div>
      <div class="sh-tabs">${[['browse', 'Browse'], ['mine', 'My items'], ['orders', 'Orders'], ['cart', 'Cart' + (cartCount() ? ' (' + cartCount() + ')' : '')]].map(t => `<button class="${S.tab === t[0] && !S.form ? 'on' : ''}" data-tab="${t[0]}">${t[1]}</button>`).join('')}</div>
      ${S.tab === 'browse' && !S.form ? `<input id="sh-q" class="sh-search" placeholder="Search items…" value="${esc(S.q)}"><div class="sh-chips"><button class="${S.cat ? '' : 'on'}" data-cat="">All</button>${CATS.map(c => `<button class="${S.cat === c ? 'on' : ''}" data-cat="${c}">${c}</button>`).join('')}</div>` : ''}
      ${S.err ? `<div class="sh-err">${esc(S.err)} <button data-retry="1">Retry</button></div>` : ''}
      ${S.busy && !S.form && S.tab !== 'cart' ? '<div class="sh-skel"></div><div class="sh-skel"></div>' : body()}`;
    if (focus) { const n = root.querySelector('#sh-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
  }
  function onClick(e) {
    const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
    if (d.tab) { S.form = null; S.tab = d.tab; if (d.tab !== 'cart') load(d.tab); else paint(); }
    else if (d.cat !== undefined) { S.cat = d.cat; load('browse'); }
    else if (d.add) addCart(S.items.find(i => i.id == d.add));
    else if (d.inc) { const c = S.cart[d.inc]; if (c.qty < c.max) c.qty++; else toast('Only ' + c.max + ' in stock'); paint(); }
    else if (d.dec) { const c = S.cart[d.dec]; if (--c.qty <= 0) delete S.cart[d.dec]; paint(); }
    else if (t.id === 'sh-sell') { S.form = [{}, {}, {}]; paint(); }
    else if (t.id === 'sf-more') { if (root.querySelectorAll('.sf-row').length >= 50) return toast('Max 50 at a time'); root.querySelector('#sf-rows').insertAdjacentHTML('beforeend', rowHTML({})); }
    else if (t.classList.contains('sf-x')) { const r = t.closest('.sf-row'); if (root.querySelectorAll('.sf-row').length > 1) r.remove(); }
    else if (t.id === 'sf-cancel') { S.form = null; paint(); }
    else if (t.id === 'sf-save') saveForm();
    else if (t.id === 'sh-buy') checkout((root.querySelector('#sh-note') || {}).value);
    else if (d.edit) { S.form = [S.mine.find(i => i.id == d.edit)]; paint(); }
    else if (d.del) { if (confirm('Delete this item?')) call('shop_delete_item', { p_id: +d.del }).then(() => { toast('Deleted'); load('mine'); }).catch(x => toast(x.message)); }
    else if (d.st) { const [id, st] = d.st.split(':'); if (st === 'cancelled' && !confirm('Cancel this order?')) return; call('shop_order_status', { p_id: +id, p_status: st }).then(() => load('orders')).catch(x => toast(x.message)); }
    else if (t.id === 'sh-nick') { const n = prompt('Your shop name', S.me && S.me.nick); if (n && n.trim()) call('shop_set_nick', { p_nick: n }).then(r => { S.me.nick = r.nick; paint(); }).catch(x => toast(x.message)); }
    else if (d.retry) load(S.tab === 'cart' ? 'browse' : S.tab);
  }
  let tmr = null;
  function onInput(e) { if (e.target.id === 'sh-q') { S.q = e.target.value; clearTimeout(tmr); tmr = setTimeout(() => load('browse'), 350); } }

  const CSS = `.sh{padding-bottom:30px}.sh *{box-sizing:border-box}.sh-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}.sh-head h2{margin:0;font-size:26px;color:var(--ledger-red)}
.sh-nick{background:none;border:0;padding:0;color:var(--ink-soft);font:600 12px Inter,sans-serif;cursor:pointer}
.sh button{font-family:inherit;cursor:pointer;transition:transform .12s,opacity .2s}.sh button:active{transform:scale(.97)}.sh button:disabled{opacity:.5}
.sh-main{background:var(--ledger-red);color:#fff;border:0;border-radius:12px;padding:11px 18px;font-weight:700;font-size:14px}.sh-main.sm{padding:8px 12px;font-size:12px}
.sh-ghost{background:transparent;color:var(--ink);border:1px solid var(--gold-line);border-radius:10px;padding:9px 12px;font-weight:600;font-size:13px}.sh-ghost.red{color:var(--ledger-red)}
.sh-tabs,.sh-chips{display:flex;gap:6px;overflow-x:auto;margin-bottom:12px;padding-bottom:2px}.sh-tabs button{flex:1;white-space:nowrap;padding:9px 8px;border-radius:10px;border:1px solid var(--gold-line);background:var(--paper-dark);color:var(--ink-soft);font-weight:600;font-size:13px}
.sh-chips button{white-space:nowrap;padding:6px 12px;border-radius:99px;border:1px solid var(--gold-line);background:transparent;color:var(--ink-soft);font-size:12px;font-weight:600}
.sh-tabs button.on,.sh-chips button.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.sh input,.sh select{width:100%;padding:11px 12px;border:1px solid var(--gold-line);border-radius:10px;background:#fff;color:var(--ink);font:inherit;font-size:14px}
.sh-search{margin-bottom:10px}.sh-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px}
.sh-card{display:flex;gap:12px;background:#fffdf7;border:1px solid var(--gold-line);border-radius:14px;padding:12px;box-shadow:var(--card-shadow);margin-bottom:10px;align-items:center;flex-wrap:wrap}.sh-grid .sh-card{margin:0}.sh-card.col{flex-direction:column;align-items:stretch}
.sh-em{font-size:34px;width:52px;height:52px;display:flex;align-items:center;justify-content:center;background:var(--paper-dark);border-radius:12px;flex:none}.sh-b{flex:1;min-width:130px}
.sh-t{font-weight:700;font-size:15px}.sh-s,.sh-d{font-size:12px;color:var(--ink-soft);margin-top:2px}.sh-r{display:flex;justify-content:space-between;align-items:center;margin-top:6px;font-size:13px}.sh-r b{color:var(--paid-green);font-size:15px}.low{color:var(--ledger-red)}
.sh-add{width:100%;background:var(--paid-green);color:#fff;border:0;border-radius:10px;padding:10px;font-weight:700;font-size:13px}.sh-mine{width:100%;text-align:center;font-size:12px;color:var(--ink-soft);font-weight:600}.sh-btns{display:flex;gap:8px;flex-wrap:wrap}
.sh-form{background:#fffdf7;border:1px solid var(--gold-line);border-radius:14px;padding:14px;box-shadow:var(--card-shadow)}.sh-form h3{margin:0 0 4px}.sh-hint{margin:0 0 12px;font-size:12px;color:var(--ink-soft)}
.sf-row{border:1px dashed var(--gold-line);border-radius:12px;padding:10px;margin-bottom:10px;display:grid;gap:8px}.sf-top{display:flex;gap:8px}.sf-top select{width:70px;flex:none}.sf-x{background:none;border:0;color:var(--ledger-red);font-size:16px}.sf-grid{display:grid;grid-template-columns:1.2fr 1fr 1.2fr;gap:8px}
.sh-actions{display:flex;gap:8px;margin-top:12px}.sh-actions .sh-main{flex:1}.sh-line{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid var(--gold-line);font-size:14px}.sh-line small{display:block;color:var(--ink-soft);font-size:11px}
.sh-qty{display:flex;align-items:center;gap:8px}.sh-qty button{width:28px;height:28px;border-radius:8px;border:1px solid var(--gold-line);background:#fff;font-size:16px}.sh-total{display:flex;justify-content:space-between;font-size:17px;margin:12px 0}.sh-total b{color:var(--paid-green)}#sh-note{margin-top:10px}
.sh-empty{text-align:center;padding:40px 10px;color:var(--ink-soft);font-size:14px;line-height:1.7}.sh-err{background:#fbe9e9;color:var(--ledger-red);padding:10px;border-radius:10px;font-size:13px;margin-bottom:10px}.sh-err button{border:0;background:none;text-decoration:underline;font-weight:700;color:inherit}
.st{font-size:11px;font-weight:800;text-transform:uppercase;padding:3px 9px;border-radius:99px;background:var(--paper-dark)}.st.accepted{background:#e3edf8;color:var(--blue)}.st.delivered{background:#e1efe6;color:var(--paid-green)}.st.cancelled{background:#f3dede;color:var(--ledger-red)}
.sh-skel{height:78px;border-radius:14px;margin-bottom:10px;background:linear-gradient(90deg,var(--paper-dark),#f6eedd,var(--paper-dark));background-size:200% 100%;animation:shk 1.2s infinite}@keyframes shk{to{background-position:-200% 0}}
.shop-toast{position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);background:var(--ink);color:#fff;padding:11px 18px;border-radius:99px;font:600 13px Inter,sans-serif;z-index:9998;max-width:90vw}`;

  window.KShop = {
    screen() {
      if (!document.getElementById('sh-css')) { const s = document.createElement('style'); s.id = 'sh-css'; s.textContent = CSS; document.head.appendChild(s); }
      root = document.createElement('div'); root.className = 'sh';
      root.addEventListener('click', onClick); root.addEventListener('input', onInput);
      S.form = null; paint(); load(S.tab === 'cart' ? 'browse' : S.tab); return root;
    }
  };
})();
