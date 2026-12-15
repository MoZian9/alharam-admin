/* ===== الهرم — صفحة الإدارة ===== */
const KEY = 'alharam.admin.v1';
const DAY = 24 * 60 * 60 * 1000;
const GRACE = 1 * DAY;

function load() {
  try { const r = localStorage.getItem(KEY); if (r) return JSON.parse(r); } catch (e) {}
  return { passHash: null, devices: [], log: [] };
}
let S = load();
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
function st() { return S; }

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
function money(n) { return (Math.round((Number(n) || 0) * 100) / 100).toFixed(2); }
function dt(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  let h = d.getHours(); const ap = h < 12 ? 'ص' : 'م'; h = h % 12; if (!h) h = 12;
  return '\u2066' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' · ' + h + ':' + pad(d.getMinutes()) + '\u2069 ' + ap;
}
function monthName(ts) { const d = new Date(ts); return d.getFullYear() + '-' + pad(d.getMonth() + 1); }

async function sha(text) {
  if (window.crypto && crypto.subtle) {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('');
  }
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return 'x' + (h >>> 0).toString(16);
}

/* licence = payment moment + 30 days to the minute, then one grace day */
const CYCLE_DAYS = 30;
function statusOf(dev, now) {
  const t = now || Date.now();
  if (dev.suspended) return 'suspended';
  if (!dev.licenceExpiresAt) return 'expired';
  if (t <= dev.licenceExpiresAt) return 'active';
  if (t <= dev.licenceExpiresAt + GRACE) return 'grace';
  return 'expired';
}
const STATUS_LABEL = { active: 'شغال', grace: 'فترة سماح', expired: 'متوقف', suspended: 'موقوف مؤقتًا' };
const STATUS_CLASS = { active: 'ok', grace: 'grace', expired: 'off', suspended: 'susp' };
function graceEnd(dev) { return dev.licenceExpiresAt ? dev.licenceExpiresAt + GRACE : null; }

function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const p = h.split('/').filter(Boolean);
  return { name: p[0] || 'devices', arg: p[1] || null };
}
function go(p) { location.hash = '#/' + p; }

function logIt(kind, devId, text) {
  st().log.unshift({ at: Date.now(), kind: kind, deviceId: devId, text: text });
  save();
}

/* ---------- screens ---------- */
function loginScreen(first) {
  return '<div class="wrap"><div class="top"><div class="brand">الهرم<small>صفحة الإدارة</small></div></div>' +
    '<div class="card"><h1>' + (first ? 'اعمل كلمة سر للصفحة' : 'الدخول') + '</h1>' +
    '<div class="lbl">' + (first ? 'كلمة السر' : 'كلمة السر') + '</div>' +
    '<input id="pw" class="field" type="password" autocomplete="new-password">' +
    (first ? '<div class="lbl">تاني مرة</div><input id="pw2" class="field" type="password">' : '') +
    '<button class="btn" id="loginGo">' + (first ? 'احفظ وادخل' : 'دخول') + '</button>' +
    '<div id="loginErr" class="err"></div>' +
    (first ? '<div class="hint">الصفحة دي ليك ولبيمبو بس. كلمة السر بتتحفظ مشفرة على الجهاز اللي بتفتح منه الصفحة، ومش بتظهر لحد.</div>' : '') +
    '</div></div>';
}

function deviceCard(dev) {
  const s = statusOf(dev);
  return '<button class="card" style="width:100%;text-align:right;border:0;font:inherit;cursor:pointer" data-go="device/' + dev.id + '">' +
    '<div class="row" style="border:0;padding:0 0 8px"><b>' + esc(dev.name) + '</b><span class="chip ' + STATUS_CLASS[s] + '">' + STATUS_LABEL[s] + '</span></div>' +
    '<div class="row" style="border:0;padding:0;font-size:13px;color:#8B93A1"><span>' + esc(dev.phone || 'بدون رقم') + '</span>' +
    '<span class="num">' + (dev.licenceExpiresAt ? 'لحد ' + dt(dev.licenceExpiresAt) : 'مش مفعّل') + '</span></div>' +
    '</button>';
}

function devicesScreen() {
  const list = st().devices.slice().sort((a, b) => (a.name > b.name ? 1 : -1));
  const active = list.filter((d) => statusOf(d) === 'active').length;
  return '<div class="wrap">' + topBar() +
    '<div class="card"><div class="row"><span>أجهزة مفعّلة</span><b class="num">' + active + ' من ' + list.length + '</b></div>' +
    '<div class="row"><span>محتاج تجديد</span><b class="num">' + list.filter((d) => ['expired', 'grace'].includes(statusOf(d))).length + '</b></div></div>' +
    (list.length ? list.map(deviceCard).join('') : '<div class="empty">مفيش أجهزة لسه. ضيف أول جهاز.</div>') +
    '<button class="btn" data-go="new">أضف جهاز</button>' +
    '</div>';
}

function topBar(back) {
  return '<div class="top"><div class="brand">الهرم<small>صفحة الإدارة</small></div>' +
    '<div class="tools">' +
    (back ? '<button class="out" id="backTop" data-back="1">رجوع للأجهزة</button>' : '') +
    '<button class="out" id="logout">خروج</button></div></div>';
}

function newDeviceScreen() {
  return '<div class="wrap">' + topBar() +
    '<div class="card"><h1>جهاز جديد</h1>' +
    '<div class="lbl">اسم الجهاز</div><input id="dname" class="field" placeholder="جهاز 1">' +
    '<div class="lbl">رقم الموبايل (اختياري)</div><input id="dphone" class="field" inputmode="tel" placeholder="01xxxxxxxxx">' +
    '<div class="lbl">المبلغ المدفوع</div><input id="damount" class="field num" inputmode="decimal" placeholder="0.00">' +
    '<button class="btn" id="createDevice">فعّل الجهاز</button>' +
    '<div class="hint">الاشتراك بيبدأ من لحظة الدفع: 30 يوم بالدقيقة، وبعدهم يوم سماح واحد. بعد كده الجهاز بيقف لوحده.</div>' +
    '<div id="newErr" class="err"></div>' +
    '<div style="height:10px"></div><a class="back" href="#/devices">رجوع للأجهزة</a></div></div>';
}

function deviceScreen(id) {
  const dev = st().devices.find((d) => d.id === id);
  if (!dev) return devicesScreen();
  const s = statusOf(dev);
  const pays = (dev.payments || []).slice().reverse();
  const last = pays[0];
  return '<div class="wrap">' + topBar() +
    '<div class="card"><div class="row" style="border:0;padding:0 0 10px"><b style="font-size:17px">' + esc(dev.name) + '</b>' +
    '<span class="chip ' + STATUS_CLASS[s] + '">' + STATUS_LABEL[s] + '</span></div>' +
    '<div class="row"><span>الموبايل</span><b>' + esc(dev.phone || '—') + '</b></div>' +
    '<div class="row"><span>اتفعّل</span><b class="num">' + dt(dev.activatedAt) + '</b></div>' +
    '<div class="row"><span>الاشتراك لحد</span><b class="num">' + dt(dev.licenceExpiresAt) + '</b></div>' +
    '<div class="row"><span>آخر يوم سماح</span><b class="num">' + dt(graceEnd(dev)) + '</b></div>' +
    (dev.suspended ? '<div class="row"><span>موقوف من</span><b class="num">' + dt(dev.suspendedAt) + '</b></div>' : '') +
    '</div>' +
    '<div class="card"><h1>التجديد</h1>' +
    '<div class="lbl">المبلغ المدفوع</div><input id="rAmount" class="field num" inputmode="decimal" placeholder="0.00">' +
    '<div class="lbl">عدد الأيام</div><input id="rDays" class="field num" inputmode="numeric" value="' + CYCLE_DAYS + '">' +
    '<button class="btn" id="renew">سجّل الدفع وجدّد</button>' +
    '<div class="hint">التجديد بيبدأ من لحظة الدفع لو الاشتراك خلص، أو بيكمّل من آخر يوم لو لسه شغال.</div></div>' +
    '<div class="card"><h1>التحكم</h1>' +
    (dev.suspended
      ? '<button class="btn ghost" id="enable">رجّع الجهاز يشتغل</button>'
      : '<button class="btn danger" id="suspend">وقف الجهاز مؤقتًا</button>') +
    '<div class="hint">الإيقاف المؤقت بيمنع الكاشير من فتح التطبيق على الجهاز ده، والبيانات بتفضل مكانها.</div></div>' +
    '<div class="card"><h1>المدفوعات</h1>' +
    (pays.length ? pays.map((p) => '<div class="row"><span>' + dt(p.at) + '</span><b class="num">' + money(p.amount) + ' ج · ' + p.days + ' يوم</b></div>').join('')
      : '<div class="row"><span>مفيش مدفوعات</span><b>—</b></div>') +
    '</div>' +
    '<div style="height:6px"></div><a class="back" href="#/devices">رجوع للأجهزة</a></div>';
}

/* ---------- actions ---------- */
function renewDevice(dev, amount, days) {
  const now = Date.now();
  const base = dev.licenceExpiresAt && dev.licenceExpiresAt > now ? dev.licenceExpiresAt : now;
  dev.licenceExpiresAt = base + Number(days) * DAY;
  dev.payments = dev.payments || [];
  dev.payments.push({ at: now, amount: Number(amount) || 0, days: Number(days) });
  dev.suspended = false;
  dev.suspendedAt = null;
  logIt('renew', dev.id, 'تجديد ' + days + ' يوم بمبلغ ' + money(amount));
  save();
}


/* ===== remote mode: the same page against the real tables ===== */
const R = { devices: [], loading: false, error: null, me: null };

function remoteReady() { return typeof AdminApi !== 'undefined' && AdminApi.configured(); }

/* الخروج: يمسح الجلسة فعلاً ويرجّع لصفحة الدخول، من أي صفحة */
function remoteLogout() {
  try { AdminApi.signOut(); } catch (e) {}
  try { sessionStorage.removeItem('alharam.admin.in'); } catch (e) {}
  R.devices = []; R.error = null; R.loading = false; R.justSet = null;
  try { location.hash = '#/devices'; } catch (e) {}
  render();
}
function bindChrome() {
  const rl = document.getElementById('reload');
  if (rl) rl.onclick = () => remoteLoad();
}

async function remoteLoad() {
  R.loading = true; R.error = null;
  try {
    R.devices = (await AdminApi.select('devices', 'select=*&order=created_at.desc')) || [];
  } catch (e) { R.error = e.message; R.devices = []; }
  R.loading = false;
  render();
}

function remoteLoginScreen() {
  return '<div class="wrap"><div class="top"><div class="brand">الهرم<small>صفحة الإدارة</small></div></div>' +
    '<div class="card"><h1>الدخول</h1>' +
    '<div class="lbl">الإيميل</div><input id="em" class="field" inputmode="email" autocomplete="username">' +
    '<div class="lbl">كلمة السر</div><input id="pw" class="field" type="password" autocomplete="current-password">' +
    '<button class="btn" id="loginGo">دخول</button><div id="loginErr" class="err"></div></div></div>';
}

function remoteDevicesScreen() {
  const list = R.devices.slice();
  const st2 = (d) => (d.status === 'suspended' ? 'suspended' : (isLifetime(d) ? 'lifetime' : (d.subscription_end && Date.now() <= new Date(d.subscription_end).getTime() ? 'active' : (d.grace_end && Date.now() <= new Date(d.grace_end).getTime() ? 'grace' : (d.subscription_end ? 'expired' : 'pending')))));
  const active = list.filter((d) => st2(d) === 'active').length;
  return '<div class="wrap">' + topBar() +
    '<div class="card"><div class="row"><span>أجهزة مفعّلة</span><b class="num">' + active + ' من ' + list.length + '</b></div>' +
    '<div class="row"><span>مستنية الموافقة</span><b class="num">' + list.filter((d) => st2(d) === 'pending').length + '</b></div></div>' +
    (R.error ? '<div class="card"><div class="row"><span>خطأ</span><b style="color:#B3322B">' + esc(R.error) + '</b></div></div>' : '') +
    (list.length ? list.map((d) => {
      const stt = st2(d);
      const label = STATE_LABEL[stt];
      const cls = STATE_CLASS[stt];
      return '<button class="card" style="width:100%;text-align:right;border:0;font:inherit;cursor:pointer" data-go="device/' + d.id + '">' +
        '<div class="row" style="border:0;padding:0 0 8px"><b>' + esc(d.name) + '</b><span class="chip ' + cls + '">' + label + '</span></div>' +
        '<div class="row" style="border:0;padding:0;font-size:13px;color:#8B93A1"><span>' + esc(d.phone || 'بدون رقم') + '</span>' +
        '<span class="num">' + (isLifetime(d) ? 'مدى الحياة' : (d.subscription_end ? 'لحد ' + dt(d.subscription_end) : 'مش مفعّل')) + '</span></div></button>';
    }).join('') : '<div class="empty">مفيش أجهزة لسه.</div>') +
    '<button class="btn" id="reload">تحديث القايمة</button></div>';
}

const END_LABEL = { activate: 'تفعيل', renew: 'تجديد', set_end: 'تحديد نهاية', suspend: 'إيقاف', enable: 'تشغيل', register: 'تسجيل', lifetime_on: 'تفعيل مدى الحياة', lifetime_off: 'إلغاء مدى الحياة', switch_to_dated: 'تحويل لاشتراك بوقت' };
const STATE_LABEL = { active: 'شغال', grace: 'فترة سماح', expired: 'متوقف', suspended: 'موقوف مؤقتًا', pending: 'مستني الموافقة', lifetime: 'مدى الحياة' };
const STATE_CLASS = { active: 'ok', grace: 'grace', expired: 'off', suspended: 'susp', pending: 'susp', lifetime: 'ok' };

function isLifetime(d) {
  if (!d) return false;
  return d.lifetime === true || d.is_lifetime === true || !!d.lifetime_at;
}
function endText(d) {
  return isLifetime(d) ? 'مدى الحياة' : dt(d.subscription_end);
}

function deviceState(d) {
  const now = Date.now();
  if (d.status === 'suspended') return 'suspended';
  if (isLifetime(d)) return 'lifetime';
  if (!d.subscription_end) return 'pending';
  if (now <= new Date(d.subscription_end).getTime()) return 'active';
  if (d.grace_end && now <= new Date(d.grace_end).getTime()) return 'grace';
  return 'expired';
}
function endInputs(iso) {
  /* بلا نهاية: نبدأ من الدقيقة الجاية، عشان ما يطلعش تحذير إن الوقت فات من أول لحظة */
  const d = iso ? new Date(iso) : new Date(Date.now() + 60000);
  const x = isNaN(d.getTime()) ? new Date(Date.now() + 60000) : d;
  return { date: x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()), time: pad(x.getHours()) + ':' + pad(x.getMinutes()) };
}
function logRow(e) {
  const det = e.detail || {};
  let sub = '';
  if (e.action === 'set_end') sub = 'من ' + (det.previous_end ? dt(det.previous_end) : 'من غير نهاية') + ' لـ ' + dt(det.new_end);
  else if (e.action === 'switch_to_dated') sub = det.days + ' يوم' + (det.amount ? ' · ' + money(det.amount) + ' ج' : '') + (det.new_end ? ' · لحد ' + dt(det.new_end) : '');
  else if (det.days != null) sub = det.days + ' يوم' + (det.amount ? ' · ' + money(det.amount) + ' ج' : '');
  return '<div style="padding:9px 0;border-bottom:1px solid var(--line)">' +
    '<div style="display:flex;align-items:baseline;justify-content:space-between;gap:10px">' +
    '<b style="font-size:14px">' + esc(END_LABEL[e.action] || e.action) + '</b>' +
    '<span class="num" style="font-size:12px;color:#8B93A1;white-space:nowrap">' + dt(e.at) + '</span></div>' +
    (sub ? '<div class="num" style="font-size:12px;color:#8B93A1;line-height:1.6;margin-top:2px">' + esc(sub) + '</div>' : '') +
    '</div>';
}

function setEndCard(d) {
  const ed = endInputs(d.subscription_end);
  const just = (R.justSet && R.justSet.deviceId === d.id) ? R.justSet : null;
  return '<div class="card"><h1>تحديد نهاية الاشتراك</h1>' +
    '<div class="hint" style="margin-top:0">بيحط النهاية على اللحظة اللي تختارها بالظبط، مش بيزوّد أيام، وبيصلّح أي زيادة.' +
    (d.subscription_end ? ' النهاية الحالية <b>' + dt(d.subscription_end) + '</b>.' : ' الجهاز لسه من غير نهاية.') + '</div>' +
    (just ? '<div class="row" style="border:0;padding:6px 0 0"><span style="color:#0B7A4B;font-weight:700">اتحفظ ✓</span><b class="num" style="color:#0B7A4B">لحد ' + dt(just.end) + '</b></div>' : '') +
    '<div class="lbl">التاريخ</div><input id="endDate" class="field num" type="date" value="' + ed.date + '">' +
    '<div class="lbl">الوقت</div><input id="endTime" class="field num" type="time" step="60" value="' + ed.time + '">' +
    '<div id="endHint" class="hint"></div>' +
    '<button class="btn" id="endGo">ثبّت النهاية على الوقت ده</button>' +
    '<div id="endErr" class="err"></div>' +
    '<div class="hint">الوقت بتوقيت الموبايل اللي فاتح منه الصفحة. الجهاز بياخد النهاية دي أول ما يراجع السيرفر، من غير أي خطوة تانية.</div>' +
    '</div>';
}

function renewCard(d) {
  return '<div class="card"><h1>' + (d.subscription_end ? 'التجديد' : 'التفعيل') + '</h1>' +
    '<div class="lbl">المبلغ المدفوع</div><input id="rAmount" class="field num" inputmode="decimal" placeholder="0.00">' +
    '<div class="lbl">عدد الأيام</div><input id="rDays" class="field num" inputmode="numeric" value="30">' +
    '<div style="display:flex;gap:8px">' +
    '<button class="btn" id="rGo" style="flex:1.35;margin-top:10px">' + (d.subscription_end ? 'سجّل الدفع وجدّد' : 'فعّل الجهاز') + '</button>' +
    '<button class="btn ghost" id="rLife" style="flex:1;margin-top:10px;font-size:14px;padding-left:8px;padding-right:8px">تفعيل مدى الحياة</button>' +
    '</div>' +
    '<div id="rErr" class="err"></div>' +
    '<div class="hint">مدى الحياة معناها ترخيص مفتوح بلا تاريخ انتهاء: من غير أيام ومن غير تجديد.</div></div>';
}

function lifetimeCard(d) {
  return '<div class="card"><h1>مدى الحياة</h1>' +
    '<div class="row" style="border:0;padding:0 0 6px"><span>الترخيص</span><b style="color:#0B7A4B">مدى الحياة</b></div>' +
    '<button class="btn" id="swOpen">تحويل لاشتراك مدفوع</button>' +
    '<button class="btn danger" id="rClearLife" style="margin-top:8px">إلغاء مدى الحياة</button>' +
    '<div id="lifeErr" class="err"></div>' +
    '<div class="hint">«تحويل لاشتراك مدفوع» بيسألك عدد الأيام والمبلغ، وبعدها مدى الحياة بيتوقف والاشتراك بيبدأ من دلوقتي في خطوة واحدة، فالجهاز بيفضل شغال ومش بيرجع «مستني الموافقة». «إلغاء مدى الحياة» لوحده بيسيب الجهاز من غير نهاية، فبيفضل واقف لحد ما تفعّله.</div></div>';
}

/* طلب التحويل: شيت صغير فيه عدد الأيام والمبلغ */
function openSwitchSheet(d, done) {
  const susp = (d.status === 'suspended' || !!d.suspended_at);
  const wrap = document.createElement('div');
  wrap.id = 'swSheet';
  wrap.style.cssText = 'position:fixed;inset:0;background:rgba(17,24,39,.45);display:flex;align-items:flex-end;justify-content:center;z-index:50;padding:12px';
  wrap.innerHTML = '<div style="background:#fff;border-radius:20px;padding:16px;width:100%;max-width:520px;max-height:90vh;overflow:auto">' +
    '<h1 style="font-size:16px;margin:0 0 10px">تحويل لاشتراك مدفوع</h1>' +
    '<div style="font-size:14px;line-height:1.75;color:#111827">هيوقف مدى الحياة ويحوّل الجهاز لاشتراك بعدد أيام' +
    (susp ? '<span style="color:#B3322B;display:block">والجهاز الموقوف هيرجع شغال بالتحويل ده</span>' : '') + '</div>' +
    '<div style="display:flex;gap:8px;margin-top:12px">' +
    '<div style="flex:1"><div class="lbl" style="margin:0 0 6px">عدد الأيام</div><input id="swDays" class="field num" inputmode="numeric" value="30"></div>' +
    '<div style="flex:1"><div class="lbl" style="margin:0 0 6px">المبلغ</div><input id="swAmount" class="field num" inputmode="decimal" value="0"></div>' +
    '</div>' +
    '<div id="swErr" class="err"></div>' +
    '<button class="btn" id="swGo">تأكيد التحويل</button>' +
    '<button class="btn ghost" id="swCancel" style="margin-top:8px">إلغاء</button>' +
    '</div>';
  document.body.appendChild(wrap);
  const daysEl = wrap.querySelector('#swDays'), amountEl = wrap.querySelector('#swAmount');
  const err = wrap.querySelector('#swErr'), goBtn = wrap.querySelector('#swGo');
  const close = () => { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); };
  wrap.querySelector('#swCancel').onclick = close;
  wrap.onclick = (e) => { if (e.target === wrap) close(); };
  goBtn.onclick = async () => {
    err.textContent = '';
    const n = Number((daysEl.value || '').trim());
    if (!isFinite(n) || Math.round(n) !== n || n < 1 || n > 365) { err.textContent = 'عدد الأيام لازم يكون من 1 لـ 365.'; return; }
    const amount = Number((amountEl.value || '0').trim() || 0);
    if (!isFinite(amount) || amount < 0) { err.textContent = 'المبلغ لازم يكون رقم صفر أو أكتر.'; return; }
    goBtn.disabled = true;
    try {
      const row = await AdminApi.switchToDated(d.id, n, amount);
      close();
      done(row, n);
    } catch (e) {
      err.textContent = (e && e.status === 401) ? 'الجلسة خلصت، سجّل الدخول تاني.' : ((e && e.message) || 'ماحصلش');
      goBtn.disabled = false;
    }
  };
}

function remoteDeviceScreen(id) {
  const d = R.devices.find((x) => x.id === id);
  if (!d) return remoteDevicesScreen();
  const stKey = deviceState(d);
  const life = isLifetime(d);
  return '<div class="wrap">' + topBar(true) +
    '<div class="card"><div class="row" style="border:0;padding:0 0 10px"><b style="font-size:17px">' + esc(d.name) + '</b><span class="chip ' + STATE_CLASS[stKey] + '">' + STATE_LABEL[stKey] + '</span></div>' +
    '<div class="row"><span>الموبايل</span><b>' + esc(d.phone || '—') + '</b></div>' +
    '<div class="row"><span>اتفعّل</span><b class="num">' + dt(d.activated_at) + '</b></div>' +
    '<div class="row"><span>الاشتراك لحد</span><b class="num">' + (life ? 'مدى الحياة' : dt(d.subscription_end)) + '</b></div>' +
    (life ? '' : '<div class="row"><span>آخر يوم سماح</span><b class="num">' + dt(d.grace_end) + '</b></div>') +
    '<div class="row"><span>آخر ظهور</span><b class="num">' + dt(d.last_seen_at) + '</b></div>' +
    '<div class="row"><span>نسخة التطبيق</span><b>' + esc(d.app_version || '—') + '</b></div></div>' +
    (life ? lifetimeCard(d) : renewCard(d) + setEndCard(d)) +
    '<div class="card"><h1>التحكم</h1>' +
    (d.status === 'suspended'
      ? '<button class="btn ghost" id="rEnable">رجّع الجهاز يشتغل</button>'
      : '<button class="btn danger" id="rSuspend">وقف الجهاز مؤقتًا</button>') + '</div>' +
    '<div class="card"><h1>آخر التغييرات</h1><div id="logBox" style="margin-bottom:-9px"><div class="row"><span>بيحمّل…</span><b>—</b></div></div></div>' +
    '<button class="btn ghost" data-back="1" style="margin-top:12px">رجوع للأجهزة</button>' +
    '<div style="height:10px"></div></div>';
}

function bindRemoteLogin() {
  const go2 = async () => {
    const em = document.getElementById('em').value.trim();
    const pw = document.getElementById('pw').value;
    const err = document.getElementById('loginErr');
    try {
      await AdminApi.signInPassword(em, pw);
      sessionStorage.setItem('alharam.admin.in', '1');
      remoteLoad();
    } catch (e) { err.textContent = e.message || 'الدخول فشل'; }
  };
  document.getElementById('loginGo').onclick = go2;
  document.getElementById('pw').addEventListener('keydown', (e) => { if (e.key === 'Enter') go2(); });
}

function bindRemoteDevice(id) {
  const d = R.devices.find((x) => x.id === id);
  if (!d) return;
  const go2 = document.getElementById('rGo');
  if (go2) go2.onclick = async () => {
    const amount = Number(document.getElementById('rAmount').value || 0);
    const days = Number(document.getElementById('rDays').value || 30);
    try {
      if (d.subscription_end) await AdminApi.renew(id, amount, days);
      else await AdminApi.activate(id, amount, days);
      await remoteLoad();
      go('device/' + id);
    } catch (e) { document.getElementById('rErr').textContent = e.message; }
  };
  const sus = document.getElementById('rSuspend');
  if (sus) sus.onclick = async () => { try { await AdminApi.suspend(id); await remoteLoad(); go('device/' + id); } catch (e) { alert(e.message); } };
  const en = document.getElementById('rEnable');
  if (en) en.onclick = async () => { try { await AdminApi.enable(id); await remoteLoad(); go('device/' + id); } catch (e) { alert(e.message); } };

  const lifeBtn = document.getElementById('rLife');
  if (lifeBtn) lifeBtn.onclick = async () => {
    const err = document.getElementById('rErr');
    if (err) err.textContent = '';
    lifeBtn.disabled = true;
    try { await AdminApi.activateLifetime(id); R.justSet = null; await remoteLoad(); }
    catch (e) { if (err) err.textContent = e.message || 'ماحصلش'; lifeBtn.disabled = false; }
  };
  const swOpen = document.getElementById('swOpen');
  if (swOpen) swOpen.onclick = () => {
    const d = R.devices.find((x) => x.id === id);
    if (!d) return;
    openSwitchSheet(d, async (row) => {
      R.justSet = { deviceId: id, end: (row && row.subscription_end) || null };
      await remoteLoad();
    });
  };

  const clearLife = document.getElementById('rClearLife');
  if (clearLife) clearLife.onclick = async () => {
    const err = document.getElementById('lifeErr');
    if (err) err.textContent = '';
    clearLife.disabled = true;
    try { await AdminApi.clearLifetime(id); R.justSet = null; await remoteLoad(); }
    catch (e) { if (err) err.textContent = e.message || 'ماحصلش'; clearLife.disabled = false; }
  };

  const endGo = document.getElementById('endGo');
  if (endGo) {
    const dv = document.getElementById('endDate'), tv = document.getElementById('endTime'), hint = document.getElementById('endHint');
    const chosen = () => {
      if (!dv.value || !tv.value) return null;
      const t = new Date(dv.value + 'T' + tv.value + ':00').getTime();
      return isNaN(t) ? null : t;
    };
    const updateHint = () => {
      const t = chosen();
      if (t === null) { hint.textContent = 'اختار التاريخ والوقت.'; return; }
      const grace = t + DAY;
      hint.innerHTML = (t + 59000) < Date.now()
        ? '<span style="color:#B3322B">الوقت ده فات. لو ثبّتته، الجهاز هيتقفل على طول، وآخر يوم سماح ' + dt(grace) + '.</span>'
        : 'هيبقى شغال لحد <b>' + dt(t) + '</b>، وآخر يوم سماح <b>' + dt(grace) + '</b>.';
    };
    dv.oninput = updateHint; tv.oninput = updateHint; updateHint();
    endGo.onclick = async () => {
      const err = document.getElementById('endErr'); err.textContent = '';
      const t = chosen();
      if (t === null) { err.textContent = 'اختار التاريخ والوقت'; return; }
      endGo.disabled = true;
      try {
        const row = await AdminApi.setEnd(id, new Date(t).toISOString());
        R.justSet = { deviceId: id, end: (row && row.subscription_end) || new Date(t).toISOString() };
        await remoteLoad();
      } catch (e) { err.textContent = e.message || 'ماحصلش'; endGo.disabled = false; }
    };
  }

  const logBox = document.getElementById('logBox');
  if (logBox) {
    AdminApi.logFor(id).then((rows) => {
      logBox.innerHTML = (rows && rows.length) ? rows.map(logRow).join('') : '<div class="row"><span>مفيش تغييرات مسجلة</span><b>—</b></div>';
    }).catch((e) => { logBox.innerHTML = '<div class="row"><span>السجل مش راضي يحمّل</span><b style="color:#B3322B">' + esc(e.message) + '</b></div>'; });
  }
}

function render() {
  const r = route();
  if (remoteReady()) {
    const app2 = document.getElementById('app');
    if (!AdminApi.currentUser() || !sessionStorage.getItem('alharam.admin.in')) { app2.innerHTML = remoteLoginScreen(); bindRemoteLogin(); return; }
    if (!R.devices.length && !R.loading && !R.error) { app2.innerHTML = '<div class="wrap">' + topBar() + '<div class="empty">بيحمّل…</div></div>'; bindChrome(); remoteLoad(); return; }
    if (r.name === 'device') { app2.innerHTML = remoteDeviceScreen(r.arg); bindRemoteDevice(r.arg); bindChrome(); return; }
    app2.innerHTML = remoteDevicesScreen();
    bindChrome();
    return;
  }
  const app = document.getElementById('app');
  if (!st().passHash) { app.innerHTML = loginScreen(true); bindLogin(true); return; }
  if (r.name === 'login' || !sessionStorage.getItem('alharam.admin.in')) { app.innerHTML = loginScreen(false); bindLogin(false); return; }
  if (r.name === 'device') { app.innerHTML = deviceScreen(r.arg); bindDevice(r.arg); return; }
  if (r.name === 'new') { app.innerHTML = newDeviceScreen(); bindNew(); return; }
  app.innerHTML = devicesScreen();
}

function bindLogin(first) {
  const go2 = async () => {
    const pw = document.getElementById('pw').value;
    const err = document.getElementById('loginErr');
    if (first) {
      const pw2 = document.getElementById('pw2').value;
      if (!pw || pw.length < 6) { err.textContent = 'كلمة السر 6 حروف على الأقل'; return; }
      if (pw !== pw2) { err.textContent = 'الكلمتين مش زي بعض'; return; }
      st().passHash = await sha(pw); save();
      sessionStorage.setItem('alharam.admin.in', '1');
      go('devices'); render();
    } else {
      const h = await sha(pw);
      if (h === st().passHash) { sessionStorage.setItem('alharam.admin.in', '1'); go('devices'); render(); }
      else err.textContent = 'كلمة السر غلط';
    }
  };
  document.getElementById('loginGo').onclick = go2;
  document.getElementById('pw').addEventListener('keydown', (e) => { if (e.key === 'Enter') go2(); });
}

function bindNew() {
  document.getElementById('createDevice').onclick = () => {
    const name = (document.getElementById('dname').value || '').trim();
    const phone = (document.getElementById('dphone').value || '').trim();
    const amount = Number(document.getElementById('damount').value || 0);
    const err = document.getElementById('newErr');
    if (!name) { err.textContent = 'اكتب اسم الجهاز'; return; }
    const dev = { id: 'dev' + Date.now(), name: name, phone: phone, activatedAt: Date.now(),
      licenceExpiresAt: null, suspended: false, suspendedAt: null, payments: [] };
    st().devices.push(dev);
    renewDevice(dev, amount, CYCLE_DAYS);
    go('device/' + dev.id); render();
  };
}

function bindDevice(id) {
  const dev = st().devices.find((d) => d.id === id);
  if (!dev) return;
  const renew = document.getElementById('renew');
  if (renew) renew.onclick = () => {
    const amount = Number(document.getElementById('rAmount').value || 0);
    const days = Number(document.getElementById('rDays').value || CYCLE_DAYS);
    renewDevice(dev, amount, days); render();
  };
  const sus = document.getElementById('suspend');
  if (sus) sus.onclick = () => { dev.suspended = true; dev.suspendedAt = Date.now(); logIt('suspend', dev.id, 'إيقاف مؤقت'); save(); render(); };
  const en = document.getElementById('enable');
  if (en) en.onclick = () => { dev.suspended = false; dev.suspendedAt = null; logIt('enable', dev.id, 'رجّع يشتغل'); save(); render(); };
}

document.addEventListener('click', (e) => {
  const out = e.target.closest && e.target.closest('#logout');
  if (out) { e.preventDefault(); if (remoteReady()) remoteLogout(); else { sessionStorage.removeItem('alharam.admin.in'); render(); } return; }
  const back = e.target.closest && e.target.closest('[data-back]');
  if (back) { e.preventDefault(); go('devices'); return; }
  const el = e.target.closest('[data-go]');
  if (el) { go(el.dataset.go); return; }
});

window.addEventListener('hashchange', render);
render();
