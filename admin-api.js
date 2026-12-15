/* ===== الهرم — الاتصال بالسيرفر (مكان واحد للإعداد) ===== */
const ADMIN_API = {
  url: 'https://cxkmmbunfbqsxdhvqwix.supabase.co',
  anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN4a21tYnVuZmJxc3hkaHZxd2l4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM3NTg4NDQsImV4cCI6MjEwOTMzNDg0NH0.S2YLzs8tL2OvsFtAbszk6rciABqS-rz3Ln94VkKRG8M',
  configured: function () { return !!(this.url && this.anonKey); },
};

const AdminApi = (function () {
  let session = null;

  function lsKey(k) { return 'alharam.api.' + k; }
  function loadSession() {
    if (session) return session;
    try { session = JSON.parse(localStorage.getItem(lsKey('session')) || 'null'); } catch (e) { session = null; }
    return session;
  }
  function saveSession(s) {
    session = s;
    try {
      if (s) localStorage.setItem(lsKey('session'), JSON.stringify(s));
      else localStorage.removeItem(lsKey('session'));
    } catch (e) {}
  }
  function headers(token) {
    const h = { 'apikey': ADMIN_API.anonKey, 'Content-Type': 'application/json' };
    if (token) h['Authorization'] = 'Bearer ' + token;
    else h['Authorization'] = 'Bearer ' + ADMIN_API.anonKey;
    return h;
  }
  async function req(path, opts) {
    const r = await fetch(ADMIN_API.url + path, opts);
    const text = await r.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch (e) { body = text; }
    if (!r.ok) {
      const msg = (body && (body.message || body.error_description || body.msg)) || ('HTTP ' + r.status);
      const err = new Error(msg);
      err.status = r.status;
      err.body = body;
      throw err;
    }
    return body;
  }

  async function signInAnonymously() {
    const s = loadSession();
    if (s && s.access_token) return s;
    const body = await req('/auth/v1/signup', { method: 'POST', headers: headers(null), body: '{}' });
    const sess = { access_token: body.access_token, refresh_token: body.refresh_token, user_id: body.user && body.user.id };
    saveSession(sess);
    return sess;
  }
  async function signInPassword(email, password) {
    const body = await req('/auth/v1/token?grant_type=password', {
      method: 'POST', headers: headers(null), body: JSON.stringify({ email: email, password: password }),
    });
    const sess = { access_token: body.access_token, refresh_token: body.refresh_token, user_id: body.user && body.user.id };
    saveSession(sess);
    return sess;
  }
  function signOut() { saveSession(null); }
  function currentUser() { const s = loadSession(); return s && s.user_id; }

  async function rpc(name, args) {
    const s = loadSession();
    return req('/rest/v1/rpc/' + name, { method: 'POST', headers: headers(s && s.access_token), body: JSON.stringify(args || {}) });
  }
  async function select(table, query) {
    const s = loadSession();
    return req('/rest/v1/' + table + (query ? '?' + query : ''), { method: 'GET', headers: headers(s && s.access_token) });
  }

  return {
    configured: () => ADMIN_API.configured(),
    signInAnonymously, signInPassword, signOut, currentUser, rpc, select,
    registerDevice: (name, phone, version) => rpc('register_device', { p_name: name, p_phone: phone, p_app_version: version }),
    myDevice: (version) => rpc('my_device', { p_app_version: version }),
    activate: (id, amount, days) => rpc('admin_activate', { p_device: id, p_amount: amount, p_days: days }),
  renew: (id, amount, days) => rpc('admin_renew', { p_device: id, p_amount: amount, p_days: days }),
  suspend: (id) => rpc('admin_suspend', { p_device: id }),
  enable: (id) => rpc('admin_enable', { p_device: id }),
  setEnd: (id, iso) => rpc('admin_set_end', { p_device: id, p_end: iso }),
  activateLifetime: (id) => rpc('admin_activate_lifetime', { p_device_id: id }),
  clearLifetime: (id) => rpc('admin_clear_lifetime', { p_device_id: id }),
  switchToDated: (id, days, amount) => rpc('admin_switch_to_dated', { p_device: id, p_days: days, p_amount: amount }),
  logFor: (id) => select('admin_log', 'device_id=eq.' + id + '&order=at.desc&limit=6&select=action,detail,at'),
  };
})();

/* licence rules, shared by the app and mirrored on the server */
const LICENCE = { days: 30, graceDays: 1 };
function licenceStateFrom(device, now) {
  const t = now || Date.now();
  if (!device) return { mode: 'unknown' };
  if (device.status === 'suspended') return { mode: 'suspended', reason: 'suspended' };
  if (device.status === 'pending') return { mode: 'pending' };
  const end = device.subscription_end ? new Date(device.subscription_end).getTime() : 0;
  const grace = device.grace_end ? new Date(device.grace_end).getTime() : end + LICENCE.graceDays * 86400000;
  if (!end) return { mode: 'pending' };
  if (t <= end) return { mode: 'active', end: end, grace: grace };
  if (t <= grace) return { mode: 'grace', end: end, grace: grace };
  return { mode: 'expired', end: end, grace: grace };
}
