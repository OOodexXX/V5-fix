// يشتغل قبل رسم الصفحة (سكربت عادي في <head>): الوضع الفاتح/الداكن واتجاه اللغة
// عشان ما تومض الصفحة بالوضع الغلط. الباقي في prefs.js و i18n.js.
(function () {
  var root = document.documentElement;
  try {
    var t = localStorage.getItem("a3m_theme"), l = localStorage.getItem("a3m_lang");
    if (t === "auto") t = window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
    root.setAttribute("data-theme", t === "light" ? "light" : "dark");
    if (l === "en" || l === "fr") {
      root.lang = l; root.dir = "ltr";
      // نخفي النص العربي لين تخلص الترجمة (وبحد أقصى 3 ثواني لو صار شي)
      root.classList.add("i18n-pending");
      setTimeout(function () { root.classList.remove("i18n-pending"); }, 3000);
    }
  } catch (e) { root.setAttribute("data-theme", "dark"); }
})();
