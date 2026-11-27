// طبقة التخزين: مفتاح/قيمة على الخادم مع ذاكرة مؤقتة في الذاكرة
const raw = window.__API_BASE__ || '';
const API = raw.startsWith('__PORT_') ? '' : raw.replace(/\/$/, '');

const cache = new Map();
const timers = new Map();
export const storeState = { online: true, lastError: null };

async function req(method, path, body) {
  const opts = { method, headers: {} };
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const res = await fetch(API + path, opts);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const t = await res.text();
  return t ? JSON.parse(t) : null;
}

const enc = (k) => k.split('/').map(encodeURIComponent).join('/');

export const store = {
  async ping() {
    try { await req('GET', '/api/health'); storeState.online = true; }
    catch (e) { storeState.online = false; storeState.lastError = e; }
    return storeState.online;
  },
  async get(key, fallback = null) {
    if (cache.has(key)) return cache.get(key);
    if (!storeState.online) return fallback;
    try {
      const v = await req('GET', '/api/kv/' + enc(key));
      const val = v === null ? fallback : v;
      if (v !== null) cache.set(key, v);
      return val;
    } catch (e) { storeState.lastError = e; return fallback; }
  },
  async getMany(keys) {
    const out = {};
    const missing = keys.filter((k) => { if (cache.has(k)) { out[k] = cache.get(k); return false; } return true; });
    if (missing.length && storeState.online) {
      try {
        const r = await req('POST', '/api/batch-get', { keys: missing });
        for (const [k, v] of Object.entries(r || {})) { const p = JSON.parse(v); cache.set(k, p); out[k] = p; }
      } catch (e) { storeState.lastError = e; }
    }
    return out;
  },
  peek(key) { return cache.get(key); },
  async set(key, val) {
    cache.set(key, val);
    if (!storeState.online) return;
    try { await req('PUT', '/api/kv/' + enc(key), JSON.stringify(val)); }
    catch (e) { storeState.lastError = e; }
  },
  // حفظ مؤجّل لتقليل الطلبات أثناء القراءة
  setLater(key, val, ms = 800) {
    cache.set(key, val);
    clearTimeout(timers.get(key));
    timers.set(key, setTimeout(() => { timers.delete(key); this.set(key, cache.get(key)); }, ms));
  },
  async flush() {
    const ps = [];
    for (const [k, t] of timers) { clearTimeout(t); timers.delete(k); ps.push(this.set(k, cache.get(k))); }
    await Promise.all(ps);
  },
  async del(key) {
    cache.delete(key);
    if (!storeState.online) return;
    try { await req('DELETE', '/api/kv/' + enc(key)); } catch (e) { storeState.lastError = e; }
  },
  async usage() {
    if (!storeState.online) {
      let b = 0; for (const v of cache.values()) b += JSON.stringify(v).length; return { bytes: b, keys: cache.size };
    }
    try { return await req('GET', '/api/usage'); } catch { return { bytes: 0, keys: 0 }; }
  },
};

window.addEventListener('pagehide', () => { store.flush(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) store.flush(); });
