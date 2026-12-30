/* Shared list storage: Firebase Realtime Database over its REST API.
   The list's private key is in the link after #, never in this repository. */
const DB = '';
{
 const KEY = 'tagamoa-key';
 let key = /^#[\w-]{16,}$/.test(location.hash) ? location.hash.slice(1) : '';
 try { if (key) localStorage.setItem(KEY, key); else key = localStorage.getItem(KEY) || ''; } catch (e) {}
 /* an iPhone keeps the whole link when the page is added to the home screen; with a manifest it would drop the key */
 const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform == 'MacIntel' && navigator.maxTouchPoints > 1);
 if (!ios) { const l = document.createElement('link'); l.rel = 'manifest'; l.href = 'manifest.webmanifest'; document.head.append(l); }
 if (key && !location.hash) history.replaceState(null, '', '#' + key);

 const url = p => `${DB}/${key}/${p}.json`;
 const send = async (method, p, body) => {
  const r = await fetch(url(p) + '?print=silent', { method, body: body && JSON.stringify(body) });
  if (!r.ok) throw new Error('store ' + r.status);
 };
 /* first opening only: the starting items, encrypted with the key */
 const seed = async () => {
  try {
   const b = await (await fetch('seed.bin')).arrayBuffer();
   const k = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)), 'AES-GCM', false, ['decrypt']);
   const t = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, k, b.slice(12));
   const items = JSON.parse(new TextDecoder().decode(t));
   await Promise.all(Object.entries(items).map(([id, v]) => send('PUT', 'items/' + id, v)));
   await send('PUT', 'started', true);
  } catch (e) { console.warn('seed', e); }
 };
 const db = {
  collection: name => ({
   onSnapshot(next, fail) {
    let all = {}, es, shown = false;
    const tell = () => { shown = true; next({ metadata: { fromCache: false }, docs: Object.entries(all).filter(([, v]) => v && v.b && v.text).map(([id, v]) => ({ id, data: () => v })) }); };
    const put = (path, data, merge) => {
     const p = path.split('/').filter(Boolean);
     if (!p.length) { all = merge ? { ...all, ...data } : data || {}; }
     else {
      let o = all; for (const k of p.slice(0, -1)) o = o[k] = { ...(o[k] || {}) };
      const k = p[p.length - 1];
      if (data === null) delete o[k]; else o[k] = merge ? { ...(o[k] || {}), ...data } : data;
     }
     for (const k in all) if (all[k] === null) delete all[k];
    };
    const open = () => {
     es = new EventSource(url(name));
     const on = merge => async e => {
      const { path, data } = JSON.parse(e.data); put(path, data, merge);
      if (!shown && !Object.keys(all).length) {
       const s = await fetch(url('started')).then(r => r.json()).catch(() => true);
       if (!s) { await seed(); if (Object.keys(all).length) return tell(); }
      }
      tell();
     };
     es.addEventListener('put', on(false)); es.addEventListener('patch', on(true));
     es.addEventListener('cancel', () => fail?.());
     es.onerror = () => { if (es.readyState == 2) { if (shown) setTimeout(open, 5000); else { fail?.(); setTimeout(open, 15000); } } };
    };
    open();
    /* a phone that slept may hold a dead connection */
    document.addEventListener('visibilitychange', () => { if (!document.hidden && es) { es.close(); open(); } });
   }
  }),
  doc: p => ({ set: v => send('PUT', p, v), update: v => send('PATCH', p, v), delete: () => send('DELETE', p) })
 };
 window.store = {
  use: async n => n == 'db' && DB && key ? db : null,
  why: !DB ? 'اللستة لسه بتتوصل. جرب تفتحها بعد شوية.' : 'اللينك ده ناقص. افتح اللستة من اللينك الكامل اللي بعته كريم.'
 };
}
