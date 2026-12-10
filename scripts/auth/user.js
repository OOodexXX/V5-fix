// ============================================================
// auth/user.js  –  A3M Print  –  Profile، XP، Nav Account
// ============================================================

import { XP_RANKS } from "../utils/constants.js";
import { safe, esc, safeUrl } from "../utils/helpers.js";
import { auth, db } from "../services/firebase.js";
import { collection, query, where, limit, getDocs }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

// ════════════════════════════════════════════════════════════
// XP RANK
// ════════════════════════════════════════════════════════════

function getXpRank(xp) {
  for (let i = XP_RANKS.length - 1; i >= 0; i--) {
    if (xp >= XP_RANKS[i].min) return { ...XP_RANKS[i], idx: i };
  }
  return { ...XP_RANKS[0], idx: 0 };
}

// ════════════════════════════════════════════════════════════
// NAV ACCOUNT BUTTON
// ════════════════════════════════════════════════════════════

function updateNavAccount() {
  const btn = document.getElementById('accountNavBtn');
  if (!btn) return;
  const u = window.currentUser;
  const lang = window.currentLang || 'ar';
  const guest = lang === 'ar' ? 'حسابي' : lang === 'fr' ? 'Compte' : 'Account';

  // الهيدر الجديد (data-acc-label): نبدّل الاسم والصورة فقط ونخلّي الزر كما هو
  if (btn.hasAttribute('data-acc-label')) {
    const avatar = btn.querySelector('.acc-avatar');
    const label  = btn.querySelector('.acc-label');
    btn.classList.toggle('is-in', !!u);
    if (label) label.textContent = u ? ((u.name || '').split(' ')[0] || guest) : guest;
    if (avatar) {
      if (u && u.photoURL) avatar.innerHTML = `<img src="${esc(safeUrl(u.photoURL))}" alt="">`;
      else if (u) avatar.textContent = (u.name || '?')[0].toUpperCase();
      else avatar.innerHTML = '<svg class="ic ic-sm"><use href="#i-user"/></svg>';
    }
    return;
  }

  // الصفحات القديمة
  if (u) {
    btn.innerHTML      = `<div class="acc-btn-avatar">${esc((u.name || '?')[0].toUpperCase())}</div> ${esc((u.name || '').split(' ')[0])}`;
    btn.style.color       = 'var(--gold)';
    btn.style.borderColor = 'var(--gold)';
  } else {
    btn.innerHTML      = '👤 ' + guest;
    btn.style.color       = '';
    btn.style.borderColor = '';
  }
}

// ════════════════════════════════════════════════════════════
// PROFILE POPULATE
// ════════════════════════════════════════════════════════════

function populateProfile() {
  const u = window.currentUser;
  if (!u) return;

  safe('accName',     u.name);
  safe('accUsername', u.username || '@user');

  const letter = document.getElementById('accAvatarLetter');
  if (letter) letter.textContent = u.name[0].toUpperCase();

  // ── XP Bar ──
  const xp   = u.xp || 0;
  const rank = getXpRank(xp);
  const rankEl = document.getElementById('xpRankLabel');
  if (rankEl) { rankEl.textContent = rank.name; rankEl.className = 'xp-rank ' + rank.cls; }

  const isMax = rank.idx === XP_RANKS.length - 1;
  const pct   = isMax ? 100 : Math.min(100, ((xp - rank.min) / (rank.max - rank.min)) * 100);
  const fill  = document.getElementById('xpBarFill');
  if (fill) fill.style.width = pct + '%';
  safe('xpPtsLabel', xp + ' / ' + (isMax ? 'MAX' : rank.max) + ' XP');

  // ── Stats ──
  safe('statFollowers',  u.followers || 0);
  safe('statFollowing',  u.following || 0);
  safe('statDesigns',    u.designs   || 0);
  safe('statSold',       u.sold      || 0);
  safe('statFollowers2', u.followers || 0);
  safe('statFollowing2', u.following || 0);

  renderUserDesigns();
  renderUserOrders();
}

// ════════════════════════════════════════════════════════════
// DESIGNS GRID
// ════════════════════════════════════════════════════════════

function renderUserDesigns() {
  const grid = document.getElementById('designsGrid');
  if (!grid) return;

  const saved = JSON.parse(localStorage.getItem('a3m_designs') || '[]');
  // زر "New Design" دائماً أول شيء
  grid.innerHTML = '<button type="button" class="design-thumb" onclick="closeAccount();openModePicker()" title="+">+</button>';

  saved.slice(-8).reverse().forEach(d => {
    const div = document.createElement('div');
    div.className = 'design-thumb';
    div.innerHTML = `<img src="${esc(safeUrl(d.preview))}" style="width:100%;height:100%;object-fit:cover;border-radius:7px"/>`;
    if (d.sold) div.innerHTML += `<span class="design-thumb-sold">${esc(Number(d.sold) || 0)} sold</span>`;
    grid.appendChild(div);
  });
}

// ════════════════════════════════════════════════════════════
// ORDERS LIST
// ════════════════════════════════════════════════════════════

// طلبات الحساب من Firestore (من أي جهاز طلب منه): بطاقات التتبع (orderTrack) بس، فيها الحالة
// والاسم والمجموع وصور المنتجات بدون صورة التصميم. القواعد تسمح للحساب يقرأ بطاقاته بس (userId).
// نحفظها هنا عشان فتح التبويب مرة ثانية ما يعيد القراءة كل مرة.
let cloudOrders = { uid: null, list: [], at: 0 };
let cloudFetch = null;   // { uid, p }: قراءة شغّالة، عشان ما نقرأ مرتين في نفس الوقت
function fetchCloudOrders(uid) {
  if (cloudOrders.uid === uid && Date.now() - cloudOrders.at < 60000) return Promise.resolve(false);
  if (cloudFetch?.uid === uid) return cloudFetch.p.then(() => false);
  const p = getDocs(query(collection(db, 'orderTrack'), where('userId', '==', uid), limit(50)))
    .then((snap) => { cloudOrders = { uid, list: snap.docs.map((d) => ({ ...d.data(), id: d.id })), at: Date.now() }; return true; })
    .finally(() => { if (cloudFetch?.p === p) cloudFetch = null; });
  cloudFetch = { uid, p };
  return p;
}
const orderTime = (o) => {
  const c = o?.createdAt;
  const d = typeof c?.toDate === 'function' ? c.toDate() : (c ? new Date(c) : null);
  return d && !Number.isNaN(d.getTime()) ? d : null;
};

function renderUserOrders() {
  const el = document.getElementById('ordersList');
  if (!el) return;
  const uid = auth.currentUser?.uid || window.currentUser?.uid || null;
  // نسخة الجهاز (من صفحة الدفع): طلبات هذا الحساب وطلبات الزائر من نفس الجهاز بس
  let local = [];
  try { local = JSON.parse(localStorage.getItem('a3m_orders') || '[]'); } catch (e) {}
  local = (Array.isArray(local) ? local : []).filter((o) => o && o.id && (!o.userId || o.userId === uid));
  // Firestore أولاً (الحالة الحية)، وبعدها اللي في الجهاز بس. الطلب اللي في الاثنين: الحالة من
  // Firestore والصور من نسخة الجهاز (البطاقة ما فيها صورة التصميم)
  const seen = new Set();
  const mine = new Map(local.map((o) => [o.id, o]));
  const cloud = (cloudOrders.uid === uid ? cloudOrders.list : [])
    .map((o) => (mine.has(o.id) && Array.isArray(mine.get(o.id).cart) ? { ...o, cart: mine.get(o.id).cart } : o));
  const orders = [...cloud, ...local]
    .filter((o) => !seen.has(o.id) && seen.add(o.id))
    .sort((a, b) => (orderTime(b) || 0) - (orderTime(a) || 0));
  // نجيب طلبات الحساب من Firestore ونعيد الرسم لما توصل
  if (uid && auth.currentUser) {
    fetchCloudOrders(uid).then((changed) => { if (changed) renderUserOrders(); })
      .catch((e) => console.warn('account orders:', e && e.code));
  }
  const lang = window.currentLang || 'ar';
  const L = {
    ar: { empty: 'ما عندك طلبات بعد', track: 'تتبع الطلب', order: 'طلب', st: { pending: 'جديد', pending_payment: 'بانتظار الدفع', confirmed: 'مؤكد', printing: 'في الطباعة', ready: 'جاهز للشحن', shipped: 'تم الشحن', delivered: 'تم التسليم', cancelled: 'ملغي', returned: 'مرتجع' } },
    en: { empty: 'No orders yet', track: 'Track order', order: 'Order', st: { pending: 'New', pending_payment: 'Awaiting payment', confirmed: 'Confirmed', printing: 'Printing', ready: 'Ready to ship', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled', returned: 'Returned' } },
    fr: { empty: 'Aucune commande', track: 'Suivre', order: 'Commande', st: { pending: 'Nouvelle', pending_payment: 'En attente de paiement', confirmed: 'Confirmée', printing: 'Impression', ready: 'Prête à expédier', shipped: 'Expédiée', delivered: 'Livrée', cancelled: 'Annulée', returned: 'Retournée' } },
  }[lang] || null;
  const tx = L || { empty: 'No orders yet', track: 'Track', order: 'Order', st: {} };

  if (!orders.length) {
    el.innerHTML = `<div class="orders-empty">${esc(tx.empty)}</div>`;
    return;
  }

  // أحدث 10 طلبات
  const loc = lang === 'ar' ? 'ar-DZ' : lang === 'fr' ? 'fr-FR' : 'en-GB';
  el.innerHTML = orders.slice(0, 10).map(o => {
    const cart   = Array.isArray(o.cart) ? o.cart : [];
    const status = tx.st[o.status] ? o.status : 'pending';
    const when   = orderTime(o);
    const date   = when ? when.toLocaleDateString(loc, { day: 'numeric', month: 'short', year: 'numeric' }) : (o.date || '');
    const total  = o.pricing?.total ?? o.total ?? 0;
    const thumbs = cart.slice(0, 3).map(item => {
      const base = String(item.id || '').split('-')[0];
      const src  = item.imgUrl || window.PROD_IMGS?.[item.id]?.[0] || window.PROD_IMGS?.[base]?.[0];
      return src ? `<span><img src="${esc(safeUrl(src))}" alt="" loading="lazy"></span>` : `<span>${esc(item.emoji || '•')}</span>`;
    }).join('') + (cart.length > 3 ? `<span>+${cart.length - 3}</span>` : '');
    const href = 'pages/chat.html?ref=' + encodeURIComponent(o.id || '');
    return `<div class="order-card">
      <div class="order-card-top"><span class="order-card-id">${esc(String(o.id || '').slice(0, 18))}</span><span class="order-card-date">${esc(date)}</span></div>
      <div class="order-card-name">${esc(o.customer?.name || o.name || tx.order)}</div>
      ${thumbs ? `<div class="order-card-thumbs">${thumbs}</div>` : ''}
      <div class="order-card-bottom">
        <div><span class="order-card-total">${esc(typeof window.fmtPrice === 'function' ? window.fmtPrice(Number(total) || 0) : total)}</span>
        <span class="order-status order-status--${status}">${esc(tx.st[status] || status)}</span></div>
        ${o.id ? `<a class="btn btn-outline btn-sm" href="${href}">${esc(tx.track)}</a>` : ''}
      </div>
    </div>`;
  }).join('');
}

// ════════════════════════════════════════════════════════════
// ACCOUNT TABS
// ════════════════════════════════════════════════════════════

function switchAccTab(tab) {
  const tabs  = ['profile','designs','orders','follow'];
  document.querySelectorAll('.acc-tab').forEach((t, i) =>
    t.classList.toggle('active', tabs[i] === tab));
  document.querySelectorAll('.acc-pane').forEach(p => p.classList.remove('active'));
  document.getElementById('tab-' + tab)?.classList.add('active');
  if (tab === 'orders') renderUserOrders();
  if (tab === 'designs') renderUserDesigns();
}

// ════════════════════════════════════════════════════════════
// AVATAR
// ════════════════════════════════════════════════════════════

function changeAvatar() {
  if (!window.currentUser) return;
  const colors = ['#2563eb','#c9a84c','#7c3aed','#ef4444','#22c55e'];
  const idx    = Math.floor(Math.random() * colors.length);
  const letter = document.getElementById('accAvatarLetter');
  const avatar = letter?.parentElement;
  if (avatar) {
    avatar.style.background = `linear-gradient(135deg, ${colors[idx]}, ${colors[(idx+1)%colors.length]})`;
  }
}

// ════════════════════════════════════════════════════════════
// SAVE USER (localStorage sync)
// ════════════════════════════════════════════════════════════

function _saveUser() {
  const u = window.currentUser;
  if (!u) return;
  // كاش عرض فقط — الحقيقة في Firestore (XP والمبيعات يكتبها السيرفر)
  const { pass, password, ...safeUser } = u;
  localStorage.setItem('a3m_user', JSON.stringify(safeUser));
}

// ════════════════════════════════════════════════════════════
// EXPOSE TO WINDOW
// ════════════════════════════════════════════════════════════

Object.assign(window, {
  getXpRank,
  updateNavAccount,
  populateProfile,
  renderUserDesigns,
  renderUserOrders,
  switchAccTab,
  changeAvatar,
  _saveUser,
});

// ── Init: update nav if already logged in ──
if (window.currentUser) setTimeout(() => updateNavAccount(), 300);

export { getXpRank, updateNavAccount, populateProfile, _saveUser };
