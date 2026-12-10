/* ============================================================
   A3M Print — scripts/home/home.js
   سلوك الصفحة الرئيسية كامل في ملف واحد:
     الطبقات (قائمة الجوال، الإعدادات، السلة، اختيار المنتج) · الهيدر والقوائم
     اللغة · البحث · السلايدر · فلترة المنتجات · فتح المصمم · الأختام · الحساب
   يتحمّل بـ defer بعد main.js (module) و designer.js، يعني كل دوال المتجر
   (renderProducts, openCart, openProdModal…) موجودة على window لما يشتغل.
   ============================================================ */
(function () {
  'use strict';

  // ── أدوات صغيرة ────────────────────────────────────────────
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var call = function (name) {
    var fn = window[name];
    if (typeof fn === 'function') return fn.apply(window, Array.prototype.slice.call(arguments, 1));
  };
  var lang = function () { return window.currentLang || localStorage.getItem('a3m_lang') || 'ar'; };
  var tr = function (dict) { return dict[lang()] || dict.ar; };
  var esc = function (v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var WHATSAPP = '213550901872';

  // ════════════════════════════════════════════════════════════
  // 1. الطبقات: لوحة واحدة مفتوحة في كل مرة + خلفية + قفل التمرير
  // ════════════════════════════════════════════════════════════
  var scrim = $('#scrim');
  var lastFocus = null;

  var Overlay = {
    current: null,

    open: function (name) {
      Overlay.closeAll();
      lastFocus = document.activeElement;
      Overlay.current = name;
      if (name === 'drawer' || name === 'settings') {
        var el = name === 'drawer' ? $('#drawer') : $('#settingsPanel');
        el.classList.add('is-open');
        el.setAttribute('aria-hidden', 'false');
        scrim.hidden = false;
        if (name === 'drawer') $('[data-action="drawer-open"]').setAttribute('aria-expanded', 'true');
        if (name === 'settings') Settings.sync();
        focusFirst(el);
      } else if (name === 'picker') {
        $('#picker').hidden = false;
        focusFirst($('#picker'));
      } else if (name === 'cart') {
        $('#cartPanel').classList.add('open');
        scrim.hidden = false;
        focusFirst($('#cartPanel'));
      }
      document.body.classList.add('is-locked');
    },

    closeAll: function () {
      ['#drawer', '#settingsPanel'].forEach(function (sel) {
        var el = $(sel);
        el.classList.remove('is-open');
        el.setAttribute('aria-hidden', 'true');
      });
      $('[data-action="drawer-open"]').setAttribute('aria-expanded', 'false');
      $('#picker').hidden = true;
      $('#cartPanel').classList.remove('open');
      scrim.hidden = true;
      Menus.closeAll();
      var hadOverlay = Overlay.current;
      Overlay.current = null;
      document.body.classList.remove('is-locked');
      if (hadOverlay && lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
    }
  };

  function focusFirst(root) {
    var el = root.querySelector('button, a[href], input, select, textarea');
    if (el) setTimeout(function () { el.focus({ preventScroll: true }); }, 60);
  }

  // السلة من cart.js: نربطها بالطبقات (خلفية + قفل التمرير)
  window.openCart = function () { Overlay.open('cart'); };
  window.closeCart = function () { Overlay.closeAll(); };

  // النوافذ القديمة (تفاصيل المنتج، الطلب، الحساب) تشتغل بالكلاس open: نقفل التمرير معها
  function watchModal(id) {
    var el = document.getElementById(id);
    if (!el) return;
    new MutationObserver(function () {
      var anyOpen = $$('.prod-modal.open, .order-modal.open, .account-modal.open').length > 0;
      document.body.classList.toggle('is-locked', anyOpen || !!Overlay.current);
    }).observe(el, { attributes: true, attributeFilter: ['class'] });
    // الضغط على الخلفية يغلق
    el.addEventListener('click', function (e) { if (e.target === el) el.classList.remove('open'); });
  }
  ['prodModal', 'orderModal', 'accountModal'].forEach(watchModal);
  $('#picker').addEventListener('click', function (e) { if (e.target === this) Overlay.closeAll(); });

  function closeModals() {
    $$('.prod-modal.open, .order-modal.open, .account-modal.open').forEach(function (m) { m.classList.remove('open'); });
  }

  // ════════════════════════════════════════════════════════════
  // 2. القوائم المنسدلة (المنتجات، اللغة)
  // ════════════════════════════════════════════════════════════
  var Menus = {
    closeAll: function (except) {
      $$('.has-menu.is-open, .lang-switch.is-open').forEach(function (m) {
        if (m === except) return;
        m.classList.remove('is-open');
        var b = m.querySelector('[aria-expanded]');
        if (b) b.setAttribute('aria-expanded', 'false');
      });
    },
    toggle: function (wrap) {
      var open = !wrap.classList.contains('is-open');
      Menus.closeAll(wrap);
      wrap.classList.toggle('is-open', open);
      var b = wrap.querySelector('[aria-expanded]');
      if (b) b.setAttribute('aria-expanded', String(open));
    }
  };

  $$('.has-menu').forEach(function (item) {
    var btn = item.querySelector('.hdr-link');
    btn.addEventListener('click', function () { Menus.toggle(item); });
    // على الكمبيوتر يتفتح بمرور الفأرة كذلك
    var timer;
    item.addEventListener('mouseenter', function () {
      if (!window.matchMedia('(hover: hover)').matches) return;
      clearTimeout(timer); Menus.closeAll(item);
      item.classList.add('is-open'); btn.setAttribute('aria-expanded', 'true');
    });
    item.addEventListener('mouseleave', function () {
      if (!window.matchMedia('(hover: hover)').matches) return;
      timer = setTimeout(function () { item.classList.remove('is-open'); btn.setAttribute('aria-expanded', 'false'); }, 160);
    });
  });

  document.addEventListener('click', function (e) {
    if (!e.target.closest('.has-menu, .lang-switch')) Menus.closeAll();
    if (!e.target.closest('#a3mSearchWrap, [data-action="search-toggle"]')) Search.close();
  });

  // ════════════════════════════════════════════════════════════
  // 3. الهيدر
  // ════════════════════════════════════════════════════════════
  var header = $('#siteHeader');
  var onScroll = function () { header.classList.toggle('is-scrolled', window.scrollY > 8); };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // ════════════════════════════════════════════════════════════
  // 4. اللغة
  // ════════════════════════════════════════════════════════════
  var LANG_NAMES = { ar: 'العربية', en: 'English', fr: 'Français' };

  function setLanguage(l) {
    if (typeof window.setLang === 'function') window.setLang(l);
    else if (window.A3MSettings) window.A3MSettings.setLang(l);
  }

  function syncLangUI() {
    var l = lang();
    var cur = $('.lang-current');
    if (cur) cur.textContent = LANG_NAMES[l] || LANG_NAMES.ar;
    $$('[data-lang]').forEach(function (b) {
      var on = b.getAttribute('data-lang') === l;
      if (b.getAttribute('role') === 'menuitemradio') b.setAttribute('aria-checked', String(on));
      else b.setAttribute('aria-pressed', String(on));
    });
  }
  // الحدث ينطلق قبل ما يتحدّث window.currentLang، فنأخذ اللغة من الحدث ونؤجل الباقي خطوة
  document.addEventListener('a3m:lang', function (e) {
    var l = e && e.detail && e.detail.lang;
    if (l) window.currentLang = l;
    syncLangUI();
    setTimeout(function () { syncLangUI(); Search.refresh(); Account.refreshLabel(); }, 0);
  });

  // ════════════════════════════════════════════════════════════
  // 5. الإعدادات (المظهر، اللغة، العملة)
  // ════════════════════════════════════════════════════════════
  var Settings = {
    theme: function () {
      var m = document.documentElement.className.match(/(blue|beige|purple|white)-(dark|light)/);
      return m ? m[0] : 'blue-light';
    },
    mode: function () { return /-dark$/.test(Settings.theme()) ? 'dark' : 'light'; },
    currency: function () {
      try { return (JSON.parse(localStorage.getItem('a3m_settings') || '{}').currency) || window.currency || 'DZD'; }
      catch (e) { return window.currency || 'DZD'; }
    },
    setMode: function (mode) {
      var theme = Settings.theme().replace(/-(dark|light)$/, '-' + mode);
      if (window.A3MSettings) window.A3MSettings.setTheme(theme);
      else document.documentElement.className = theme;
      Settings.metaColor();
      Settings.sync();
    },
    setCurrency: function (c) {
      if (window.A3MSettings) window.A3MSettings.setCurrency(c);
      call('setCurrency', c); // يعيد رسم المنتجات والسلة بالعملة الجديدة
      Settings.sync();
    },
    metaColor: function () {
      var m = $('meta[name="theme-color"]');
      if (m) m.setAttribute('content', Settings.mode() === 'dark' ? '#0b0f17' : '#ffffff');
    },
    sync: function () {
      var mode = Settings.mode(), cur = Settings.currency();
      $$('[data-mode]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === mode)); });
      $$('[data-currency]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-currency') === cur)); });
      syncLangUI();
    }
  };
  // العملة المحفوظة تُطبّق على الأسعار
  window.currency = Settings.currency();
  Settings.metaColor();

  // ════════════════════════════════════════════════════════════
  // 6. البحث (منتجات + فئات + إجراءات، بالعربي والإنجليزي والفرنسي)
  // ════════════════════════════════════════════════════════════
  var CATS = [
    { id: 'tshirt', ar: 'تيشيرتات', en: 'T-Shirts', fr: 'T-Shirts', img: 'assets/images/tshirts/white_t_model1.jpg' },
    { id: 'hoodie', ar: 'هوديات', en: 'Hoodies', fr: 'Sweats', img: 'assets/images/hoodies/black_hoodie_model1.jpg' },
    { id: 'hat', ar: 'قبعات كاب', en: 'Caps', fr: 'Casquettes', img: 'assets/images/caps/white_cap_model1.jpg' },
    { id: 'mug', ar: 'أكواب', en: 'Mugs', fr: 'Tasses', img: 'assets/images/mugs/white_mug.jpg' },
    { id: 'bag', ar: 'حقائب', en: 'Bags', fr: 'Sacs', img: 'assets/images/back_packs/black_back_pack_model1.jpg' },
    { id: 'laser', ar: 'إكسسوارات ميدالية', en: 'Accessories keychain', fr: 'Accessoires porte-clé', img: 'assets/images/keychains/white_keychain_model1.jpg' },
    { id: 'paper', ar: 'مطبوعات ورق', en: 'Paper print', fr: 'Papeterie impression', img: 'assets/images/note_boocks/black_note_boock_model1.jpg' },
    { id: 'stamps', ar: 'أختام ختم', en: 'Stamps', fr: 'Tampons', img: 'assets/images/stamps/self_inking_stamp.jpg' }
  ];
  var ACTIONS = [
    { id: 'design', ar: 'تصميم جديد', en: 'New design', fr: 'Nouvelle création', icon: 'i-brush', run: function () { Overlay.open('picker'); } },
    { id: 'order', ar: 'طلب مخصص', en: 'Custom order', fr: 'Commande sur mesure', icon: 'i-chat', run: function () { call('openOrderForm'); } },
    { id: 'cart', ar: 'السلة', en: 'Cart', fr: 'Panier', icon: 'i-cart', run: function () { Overlay.open('cart'); } },
    { id: 'account', ar: 'حسابي', en: 'My account', fr: 'Mon compte', icon: 'i-user', run: function () { Account.go(); } }
  ];
  var LABELS = {
    actions: { ar: 'إجراءات سريعة', en: 'Quick actions', fr: 'Actions rapides' },
    cats: { ar: 'الفئات', en: 'Categories', fr: 'Catégories' },
    prods: { ar: 'المنتجات', en: 'Products', fr: 'Produits' },
    empty: { ar: 'لا توجد نتائج لـ', en: 'No results for', fr: 'Aucun résultat pour' }
  };

  var Search = {
    input: $('#a3mSearchInput'),
    dd: $('#a3mSrchDd'),
    items: [],
    active: -1,

    norm: function (s) {
      return String(s || '').toLowerCase()
        .replace(/[إأآا]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[ًٌٍَُِّْـ]/g, '');
    },

    products: function () {
      var PD = window.PD || [], T = window.T || {}, l = lang();
      return PD.filter(function (p) { return p && !p.hidden; }).map(function (p) {
        var names = ['ar', 'en', 'fr'].map(function (k) { var i = T[k] && T[k].prods && T[k].prods[p.id]; return i ? i.n + ' ' + (i.s || '') : ''; }).join(' ');
        var info = (T[l] && T[l].prods && T[l].prods[p.id]) || {};
        return { type: 'product', id: p.id, name: info.n || p.emoji, sub: info.s || '', img: p.imgs && p.imgs[0], price: p.price, hay: names };
      });
    },

    build: function (q) {
      var l = lang(), nq = Search.norm(q.trim()), out = [];
      var match = function (hay) { return !nq || Search.norm(hay).indexOf(nq) !== -1; };
      var acts = ACTIONS.filter(function (a) { return match(a.ar + ' ' + a.en + ' ' + a.fr); });
      var cats = CATS.filter(function (c) { return match(c.ar + ' ' + c.en + ' ' + c.fr + ' ' + c.id); });
      var prods = nq ? Search.products().filter(function (p) { return match(p.hay); }).slice(0, 6) : [];
      if (!nq) cats = cats.slice(0, 5);
      if (acts.length) out.push({ hd: tr(LABELS.actions) });
      acts.forEach(function (a) { out.push({ type: 'action', ref: a, name: a[l] || a.ar, icon: a.icon }); });
      if (cats.length) out.push({ hd: tr(LABELS.cats) });
      cats.forEach(function (c) { out.push({ type: 'cat', ref: c, name: (c[l] || c.ar).split(' ')[0], img: c.img }); });
      if (prods.length) out.push({ hd: tr(LABELS.prods) });
      prods.forEach(function (p) { out.push(p); });
      return out;
    },

    highlight: function (text, q) {
      var t = esc(text);
      q = q.trim();
      if (!q) return t;
      var i = t.toLowerCase().indexOf(esc(q).toLowerCase());
      return i < 0 ? t : t.slice(0, i) + '<mark>' + t.slice(i, i + q.length) + '</mark>' + t.slice(i + q.length);
    },

    render: function () {
      var q = Search.input.value;
      var rows = Search.build(q);
      Search.items = rows.filter(function (r) { return !r.hd; });
      Search.active = -1;
      if (!Search.items.length) {
        Search.dd.innerHTML = '<div class="search-empty">' + esc(tr(LABELS.empty)) + ' «' + esc(q) + '»</div>';
      } else {
        var idx = 0;
        Search.dd.innerHTML = rows.map(function (r) {
          if (r.hd) return '<div class="search-hd">' + esc(r.hd) + '</div>';
          var media = r.img
            ? '<img src="' + esc(r.img) + '" alt="" loading="lazy">'
            : '<span class="search-ic"><svg class="ic ic-sm"><use href="#' + r.icon + '"/></svg></span>';
          var price = r.type === 'product' && typeof window.fmtPrice === 'function' ? '<span class="search-row-price">' + esc(window.fmtPrice(r.price)) + '</span>' : '';
          var sub = r.sub ? '<div class="search-row-sub">' + esc(r.sub) + '</div>' : '';
          return '<button type="button" class="search-row" role="option" data-i="' + (idx++) + '">' + media +
            '<div class="search-row-text"><div class="search-row-name">' + Search.highlight(r.name, q) + '</div>' + sub + '</div>' + price + '</button>';
        }).join('');
      }
      Search.dd.classList.add('open');
      Search.input.setAttribute('aria-expanded', 'true');
    },

    pick: function (i) {
      var r = Search.items[i];
      if (!r) return;
      Search.input.value = '';
      Search.close();
      $('.a3m-nav').classList.remove('search-open');
      if (r.type === 'action') r.ref.run();
      else if (r.type === 'cat' && r.ref.id === 'stamps') scrollToId('stamps');
      else if (r.type === 'cat') Shop.filter(r.ref.id, true);
      else if (r.type === 'product') { Shop.rememberProduct(r.id); call('openProdModal', r.id); }
    },

    move: function (d) {
      var rows = $$('.search-row', Search.dd);
      if (!rows.length) return;
      Search.active = (Search.active + d + rows.length) % rows.length;
      rows.forEach(function (row, i) { row.classList.toggle('is-active', i === Search.active); });
      rows[Search.active].scrollIntoView({ block: 'nearest' });
    },

    close: function () {
      Search.dd.classList.remove('open');
      Search.input.setAttribute('aria-expanded', 'false');
    },

    refresh: function () { if (Search.dd.classList.contains('open')) Search.render(); }
  };

  Search.input.addEventListener('input', Search.render);
  Search.input.addEventListener('focus', Search.render);
  Search.input.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); Search.move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); Search.move(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); Search.pick(Search.active < 0 ? 0 : Search.active); }
    else if (e.key === 'Escape') { Search.close(); Search.input.blur(); }
  });
  Search.dd.addEventListener('click', function (e) {
    var row = e.target.closest('.search-row');
    if (row) Search.pick(+row.getAttribute('data-i'));
  });

  // ════════════════════════════════════════════════════════════
  // 7. السلايدر
  // ════════════════════════════════════════════════════════════
  var Slider = (function () {
    var frame = $('#heroSlider');
    var slides = $$('.hero-slide', frame);
    var dots = $$('.hero-dots button', frame);
    var i = 0, timer = null, DELAY = 7000;

    function go(n) {
      i = (n + slides.length) % slides.length;
      slides.forEach(function (s, k) {
        var on = k === i;
        s.classList.toggle('is-active', on);
        s.setAttribute('aria-hidden', String(!on));
        s.inert = !on;
      });
      dots.forEach(function (d, k) { d.setAttribute('aria-selected', String(k === i)); });
    }
    function play() { stop(); if (!reducedMotion) timer = setInterval(function () { go(i + 1); }, DELAY); }
    function stop() { clearInterval(timer); timer = null; }

    frame.addEventListener('mouseenter', stop);
    frame.addEventListener('mouseleave', play);
    frame.addEventListener('focusin', stop);
    document.addEventListener('visibilitychange', function () { document.hidden ? stop() : play(); });
    dots.forEach(function (d) { d.addEventListener('click', function () { go(+d.getAttribute('data-slide')); play(); }); });

    // السحب باللمس
    var x0 = null;
    frame.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    frame.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0;
      x0 = null;
      if (Math.abs(dx) < 40) return;
      var rtl = document.documentElement.dir === 'rtl';
      go(i + ((dx < 0) !== rtl ? 1 : -1));
      play();
    });

    go(0); play();
    return { next: function () { go(i + 1); play(); }, prev: function () { go(i - 1); play(); } };
  })();

  // ════════════════════════════════════════════════════════════
  // 8. المتجر: الفلترة، المفضلة، "خصّص المنتج"
  // ════════════════════════════════════════════════════════════
  var Shop = {
    lastProductId: null,
    expanded: false,

    filter: function (cat, scroll) {
      cat = cat || 'all';
      var chipCat = cat === 'wear' ? 'all' : cat;
      $$('.chips .chip').forEach(function (c) {
        var on = c.getAttribute('data-filter') === chipCat;
        c.classList.toggle('is-active', on);
        c.setAttribute('aria-selected', String(on));
      });
      window.currentCat = cat;
      call('renderProducts', cat);
      // أول مرة: "منتجات مميزة" صف واحد بدون فلاتر. بعد أي فلترة أو "عرض الكل" نعرض الكتالوج كامل
      if (cat !== 'all') Shop.expanded = true;
      Shop.collapse(cat === 'all' && !Shop.expanded);
      if (scroll) scrollToId('products');
    },

    // "الكل" يعرض صفّين فقط وزر "عرض كل المنتجات" (العدد يطابق home.css)
    visibleLimit: function () {
      var w = window.innerWidth;
      return w > 1200 ? 8 : w > 960 ? 8 : w > 600 ? 6 : 6;
    },
    collapse: function (on) {
      var grid = $('#grid');
      grid.classList.toggle('is-collapsed', on);
      var sec = $('#products'); if (sec) sec.classList.toggle('is-featured', on);
      var count = $$('.pcard:not(.pcard--skeleton)', grid).length;
      $('#gridMoreBtn').hidden = !(on && count > Shop.visibleLimit());
    },

    rememberProduct: function (id) { Shop.lastProductId = id; }
  };

  // كود قديم (app.js، البحث القديم، الحساب) يستدعي هذي الأسماء
  window.filterCat = function (cat) { Shop.filter(cat, false); };
  window.filterAndClose = function (cat) { Overlay.closeAll(); Shop.filter(cat, true); };

  // نعرف أي منتج مفتوح في النافذة (لزر "خصّص هذا المنتج")
  var _openProdModal = window.openProdModal;
  if (typeof _openProdModal === 'function') {
    window.openProdModal = function (id) { Shop.rememberProduct(id); return _openProdModal.apply(this, arguments); };
  }

  // بعد كل رسم للمنتجات (لغة، عملة، فلتر) نحدّث زر "عرض الكل"
  new MutationObserver(function () { Shop.collapse($('#grid').classList.contains('is-collapsed')); })
    .observe($('#grid'), { childList: true });
  var resizeT;
  window.addEventListener('resize', function () {
    clearTimeout(resizeT);
    resizeT = setTimeout(function () { Shop.collapse($('#grid').classList.contains('is-collapsed')); }, 150);
  });

  // ════════════════════════════════════════════════════════════
  // 9. المصمم واختيار المنتج
  // ════════════════════════════════════════════════════════════
  function launchDesigner(cat, sub) {
    Overlay.closeAll();
    closeModals();
    if (typeof window.openDesigner !== 'function') {
      call('showToast', tr({ ar: 'المصمم لم يتحمّل بعد، أعد المحاولة بعد ثانية', en: 'The designer is still loading, try again in a second', fr: 'Le studio se charge, réessayez dans une seconde' }));
      return;
    }
    window.openDesigner('scratch', cat || null, sub || null);
    window.scrollTo(0, 0);
  }
  window.launchDesigner = launchDesigner;
  window.openProductSelector = function () { Overlay.open('picker'); };
  window.closeProductSelector = function () { Overlay.closeAll(); };
  window.openModePicker = window.openProductSelector;   // user.js يستعملها لزر "تصميم جديد"
  window.closeModePicker = window.closeProductSelector;
  // designer.js يناديها لما يتسكّر: الصفحة ترجع تلقائياً (CSS على body.designer-open)
  window._a3mShowPage = function () { document.body.classList.remove('designer-open', 'is-locked'); };
  window._a3mHidePage = function () {};

  // ════════════════════════════════════════════════════════════
  // 10. الحساب
  // ════════════════════════════════════════════════════════════
  var Account = {
    user: function () {
      if (window.currentUser) return window.currentUser;
      try { var u = JSON.parse(localStorage.getItem('a3m_user') || 'null'); return u && u.name ? u : null; } catch (e) { return null; }
    },
    // مسجّل → صفحة الحساب، غير مسجّل → نافذة الدخول
    go: function () {
      Overlay.closeAll();
      if (Account.user()) window.location.href = 'pages/profile.html';
      else call('openAccount');
    },
    refreshLabel: function () {
      if (typeof window.updateNavAccount === 'function') { window.updateNavAccount(); return; }
      var lbl = $('#accountNavIcon');
      if (lbl && !Account.user()) lbl.textContent = tr({ ar: 'حسابي', en: 'Account', fr: 'Compte' });
    }
  };
  window.goToAccount = Account.go;

  // ════════════════════════════════════════════════════════════
  // 11. الأختام: نفتح نموذج الطلب جاهز (والسجل التجاري يُرسل في واتساب)
  // ════════════════════════════════════════════════════════════
  function orderStamp(name) {
    call('openOrderForm');
    var prod = $('#inp-product'), notes = $('#inp-notes');
    if (prod) prod.value = 'stamp';
    if (notes && !notes.value) {
      notes.value = tr({
        ar: 'نوع الختم: ' + name + '\nسأرسل صورة السجل التجاري في واتساب.',
        en: 'Stamp type: ' + name + '\nI will send the trade register photo on WhatsApp.',
        fr: 'Type de tampon : ' + name + '\nJ\'enverrai la photo du registre de commerce sur WhatsApp.'
      });
    }
  }

  // ════════════════════════════════════════════════════════════
  // 12. كل الأزرار: تفويض واحد على الصفحة (data-action / data-filter / data-design …)
  // ════════════════════════════════════════════════════════════
  function scrollToId(id) {
    var el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  }

  var ACTIONS_MAP = {
    'drawer-open': function () { Overlay.open('drawer'); },
    'settings-open': function () { Overlay.open('settings'); },
    'picker-open': function () { Overlay.open('picker'); },
    'close-all': function () { Overlay.closeAll(); },
    'cart': function () { Overlay.open('cart'); },
    'account': function () { Account.go(); },
    'order-form': function () { Overlay.closeAll(); call('openOrderForm'); },
    'order-stamp': function (el) {
      // اسم الختم باللغة الحالية (عنوان البطاقة مترجم)، وإلا الاسم العربي
      var h = el.closest('.stamp-card') && el.closest('.stamp-card').querySelector('h3');
      orderStamp((h && h.textContent.trim()) || el.getAttribute('data-stamp') || '');
    },
    'lang-toggle': function (el) { Menus.toggle(el.closest('.lang-switch')); },
    'search-toggle': function () {
      var nav = $('.a3m-nav');
      var open = !nav.classList.contains('search-open');
      nav.classList.toggle('search-open', open);
      if (open) Search.input.focus(); else Search.close();
    },
    'slide-next': function () { Slider.next(); },
    'slide-prev': function () { Slider.prev(); },
    'products-all': function () { Shop.expanded = true; Shop.filter('all', false); scrollToId('products'); },
    'design-current': function () {
      var p = window.PD && window.PD[Shop.lastProductId];
      launchDesigner(p ? p.cat : null);
    }
  };

  document.addEventListener('click', function (e) {
    var t = e.target;

    var act = t.closest('[data-action]');
    if (act && ACTIONS_MAP[act.getAttribute('data-action')]) {
      e.preventDefault();
      ACTIONS_MAP[act.getAttribute('data-action')](act);
      return;
    }

    var langBtn = t.closest('[data-lang]');
    if (langBtn) { setLanguage(langBtn.getAttribute('data-lang')); Menus.closeAll(); return; }

    var modeBtn = t.closest('[data-mode]');
    if (modeBtn) { Settings.setMode(modeBtn.getAttribute('data-mode')); return; }

    var curBtn = t.closest('[data-currency]');
    if (curBtn) { Settings.setCurrency(curBtn.getAttribute('data-currency')); return; }

    var designBtn = t.closest('[data-design]');
    if (designBtn) { launchDesigner(designBtn.getAttribute('data-design'), designBtn.getAttribute('data-sub')); return; }

    var filterEl = t.closest('[data-filter]');
    if (filterEl) {
      e.preventDefault();
      var fromChips = !!filterEl.closest('.chips');
      Overlay.closeAll();
      Shop.filter(filterEl.getAttribute('data-filter'), !fromChips);
      return;
    }

    // روابط داخلية (#stamps، #contact…) تغلق القوائم المفتوحة
    var anchor = t.closest('a[href^="#"]');
    if (anchor && Overlay.current) Overlay.closeAll();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (document.body.classList.contains('designer-open')) return; // المصمم عنده اختصاراته
    Menus.closeAll();
    Search.close();
    if (Overlay.current) Overlay.closeAll();
    else closeModals();
  });

  // ════════════════════════════════════════════════════════════
  // 13. لمسات أخيرة
  // ════════════════════════════════════════════════════════════
  // عدّاد السلة: حركة صغيرة لما يتغيّر
  var count = $('#cartCount');
  new MutationObserver(function () {
    count.classList.remove('bump'); void count.offsetWidth; count.classList.add('bump');
  }).observe(count, { childList: true });

  // السنة في الفوتر
  $('#footerYear').textContent = new Date().getFullYear();

  // ظهور الأقسام مع التمرير
  if ('IntersectionObserver' in window && !reducedMotion) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    $$('.cats, .products, .studio-wrap, .stamps, .trust-wrap').forEach(function (s) { s.classList.add('reveal'); io.observe(s); });
  }

  // صور معطوبة: نخفيها بدل الأيقونة المكسورة
  document.addEventListener('error', function (e) {
    if (e.target.tagName === 'IMG' && !e.target.dataset.fb) e.target.style.visibility = 'hidden';
  }, true);

  syncLangUI();
  Settings.sync();
  window.addEventListener('a3m-data-ready', function () { Shop.filter(window.currentCat || 'all', false); });

  // رابط مباشر للمصمم من الصفحات الأخرى: index.html#design
  function openFromHash() {
    if (location.hash !== '#design') return;
    history.replaceState(null, '', location.pathname + location.search);
    launchDesigner();
  }
  if (window._a3mDataReady) openFromHash();
  else window.addEventListener('a3m-data-ready', openFromHash, { once: true });

  window.A3MHome = { overlay: Overlay, shop: Shop, search: Search, settings: Settings, launchDesigner: launchDesigner };
})();
