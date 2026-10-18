// ============================================================
// designer-state.js  —  A3M Print Designer
// ✦ Single source of truth  ✦ Event Bus  ✦ Plugin registry
//
// يُحمَّل قبل كل ملفات الديزاينر في HTML
// ============================================================

(function (window) {
  'use strict';

  // ══════════════════════════════════════════════════════════
  // 1. EVENT BUS — بديل document.addEventListener العشوائي
  // ══════════════════════════════════════════════════════════
  const _listeners = {};

  const Bus = {
    /**
     * اشترك في حدث
     * Bus.on('canvas:change', fn)
     */
    on(event, fn) {
      if (!_listeners[event]) _listeners[event] = [];
      _listeners[event].push(fn);
      return () => this.off(event, fn); // يرجع unsubscribe function
    },

    off(event, fn) {
      if (!_listeners[event]) return;
      _listeners[event] = _listeners[event].filter(f => f !== fn);
    },

    /**
     * أطلق حدث مع بيانات اختيارية
     * Bus.emit('canvas:change', { layerCount: 3 })
     */
    emit(event, data) {
      (_listeners[event] || []).forEach(fn => {
        try { fn(data); } catch (e) { console.error('[A3M Bus]', event, e); }
      });
      // Bridge للكود القديم اللي يستخدم document.dispatchEvent
      document.dispatchEvent(new CustomEvent(event, { detail: data }));
    },

    /** أطلق حدث مرة واحدة فقط */
    once(event, fn) {
      const off = this.on(event, (data) => { fn(data); off(); });
    },
  };

  // ══════════════════════════════════════════════════════════
  // 2. DESIGN STATE — الحالة المركزية للتصميم الحالي
  // ══════════════════════════════════════════════════════════
  const _state = {
    // معلومات المنتج
    productType:  'default',
    productName:  '',

    // إعدادات الكانفاس
    bgColor:      '#ffffff',
    canvasW:      1200,
    canvasH:      1200,

    // أدوات
    activeTool:   'select',
    snapEnabled:  false,
    gridEnabled:  false,

    // طبقات — mirror من _A3MCanvas.layers
    layers:       [],
    selectedId:   null,

    // تاريخ
    undoStack:    [],
    redoStack:    [],

    // تسعير (محسوب تلقائياً)
    price:        500,

    // حالة النشر
    published:    false,
    publishedAt:  null,
  };

  const DesignState = {
    /** اقرأ أي خاصية */
    get(key) {
      return _state[key];
    },

    /**
     * حدّث خاصية أو أكثر وأطلق حدث
     * DesignState.set({ activeTool: 'text' })
     */
    set(updates) {
      const changed = {};
      for (const key in updates) {
        if (_state[key] !== updates[key]) {
          _state[key] = updates[key];
          changed[key] = updates[key];
        }
      }
      if (Object.keys(changed).length) {
        Bus.emit('state:change', changed);
        // أطلق أحداث خاصة لكل خاصية تغيّرت
        for (const key in changed) {
          Bus.emit('state:' + key, changed[key]);
        }
      }
      return this;
    },

    /** مزامنة الـ state مع _A3MCanvas (يُستدعى من notifyChange) */
    syncFromCanvas() {
      const c = window._A3MCanvas;
      if (!c) return;
      const layers = c.layers || [];
      this.set({
        layers:      layers,
        selectedId:  c.selectedId,
        activeTool:  c.activeTool || _state.activeTool,
        bgColor:     c.bgColorVal || _state.bgColor,
        snapEnabled: c.snapEnabled,
        gridEnabled: c.gridEnabled,
      });
      // أطلق canvas:change للكود القديم + pricing
      Bus.emit('canvas:change', { layers, layerCount: layers.length });
    },

    /** snapshot كامل للحالة (للحفظ/export) */
    snapshot() {
      return JSON.parse(JSON.stringify(_state));
    },

    /** استعادة snapshot محفوظ */
    restore(snap) {
      Object.assign(_state, snap);
      Bus.emit('state:restored', snap);
    },
  };

  // ══════════════════════════════════════════════════════════
  // 3. PLUGIN SYSTEM — تسجيل features بدون تلويث الكود الرئيسي
  // ══════════════════════════════════════════════════════════
  const _plugins = {};

  const PluginManager = {
    /**
     * سجّل plugin
     * PluginManager.register('pricing', { init, onCanvasChange })
     */
    register(name, plugin) {
      if (_plugins[name]) {
        console.warn('[A3M Plugins] Already registered:', name);
        return;
      }
      _plugins[name] = plugin;
      // شغّل init إذا الديزاينر جاهز، وإلا انتظر
      if (window._a3mDesignerReady) {
        this._initPlugin(name, plugin);
      } else {
        Bus.once('designer:ready', () => this._initPlugin(name, plugin));
      }
    },

    _initPlugin(name, plugin) {
      try {
        if (typeof plugin.init === 'function') plugin.init();
        console.log('[A3M Plugins] ✓', name);
      } catch (e) {
        console.error('[A3M Plugins] Failed to init:', name, e);
      }
    },

    get(name) { return _plugins[name]; },
    list()    { return Object.keys(_plugins); },
  };

  // ══════════════════════════════════════════════════════════
  // 4. BUILT-IN PLUGINS
  // ══════════════════════════════════════════════════════════

  // ── Pricing Plugin ──────────────────────────────────────
  PluginManager.register('pricing', {
    init() {
      Bus.on('canvas:change', () => this.update());
      Bus.on('designer:open', () => setTimeout(() => this.update(), 400));
    },

    update() {
      const layers = DesignState.get('layers') || window._A3MCanvas?.layers || [];
      const hasImages  = layers.some(l => l.type === 'image' || l.type === 'photo');
      const hasText    = layers.some(l => l.type === 'text');
      const colorSet   = new Set();
      layers.forEach(l => {
        if (l.fillColor)   colorSet.add(l.fillColor);
        if (l.strokeColor) colorSet.add(l.strokeColor);
        if (l.color)       colorSet.add(l.color);
      });

      const BASE        = 500;
      const colorAdd    = Math.round(Math.min(colorSet.size || 1, 10) / 2 * 80);
      const imageAdd    = hasImages ? 300 : 0;
      const textAdd     = hasText   ? 150 : 0;
      const layerAdd    = Math.round(Math.max(0, layers.length - 2) * 50);
      const total       = BASE + Math.min(colorAdd + imageAdd + textAdd + layerAdd, 2000);

      DesignState.set({ price: total });

      const DZD_PER_USD = window.DZD_PER_USD || 135;
      const fmt = (window.currency === 'USD')
        ? '$' + (total / DZD_PER_USD).toFixed(2)
        : total.toLocaleString() + ' دج';

      const el = document.getElementById('ds-price-val');
      if (el) { el.textContent = fmt; el.style.color = '#c9a84c'; }

      Bus.emit('pricing:updated', { total, fmt });
    },
  });

  // ── Layer Badge Plugin ───────────────────────────────────
  PluginManager.register('layerBadge', {
    init() {
      Bus.on('canvas:change', ({ layerCount }) => {
        const badge = document.getElementById('dsLayerBadge');
        if (badge) badge.textContent = layerCount || 0;
      });
    },
  });

  // ── Auto-Tool Plugin (بعد addShape يرجع select) ─────────
  PluginManager.register('autoTool', {
    init() {
      Bus.on('canvas:shape-added', () => {
        if (typeof window.setTool === 'function') window.setTool('select');
        DesignState.set({ activeTool: 'select' });
      });
    },
  });

  // ══════════════════════════════════════════════════════════
  // 5. BRIDGE — ربط الكود القديم بالنظام الجديد
  // ══════════════════════════════════════════════════════════

  // Bridge: notifyChange القديم → DesignState.syncFromCanvas
  const _origNotifyChange = window.notifyChange;
  window.notifyChange = function () {
    if (typeof _origNotifyChange === 'function') _origNotifyChange();
    DesignState.syncFromCanvas();
  };

  // Bridge: document events القديمة → Bus
  document.addEventListener('a3m:canvas-change', () => DesignState.syncFromCanvas());
  document.addEventListener('a3m:designer-open', (e) => {
    const pt = e?.detail?.productType || 'default';
    DesignState.set({ productType: pt });
    Bus.emit('designer:open', { productType: pt });
  });

  // Bridge: _a3mUpdatePrice القديم
  window._a3mUpdatePrice = () => PluginManager.get('pricing')?.update();

  // ══════════════════════════════════════════════════════════
  // 6. EXPORTS
  // ══════════════════════════════════════════════════════════
  window.A3M = window.A3M || {};
  window.A3M.Bus           = Bus;
  window.A3M.State         = DesignState;
  window.A3M.Plugins       = PluginManager;

  // Shortcuts للكود القديم
  window._a3mBus   = Bus;
  window._a3mState = DesignState;

  console.log('✦ A3M designer-state.js loaded — Bus + State + Plugins ready');

})(window);
