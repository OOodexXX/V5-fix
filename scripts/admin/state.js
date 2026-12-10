// حالة اللوحة المشتركة بين الملفات
export const state = {
  role: null,          // owner | manager | support | production
  orders: [],          // آخر الطلبات (من Firestore)
  byId: new Map(),
  pageSize: 150,
  filter: "active",    // active | <status> | archived | all
  search: "",
  listFilter: null,    // id قائمة
  lists: [],
  listsLocal: false,   // true لو قواعد adminLists ما انتشرت بعد
  currentId: null,
  tab: "detail",
  sound: false,
  view: "orders",      // orders | customers | graph | accounting | team | talk | design | products
  staff: new Map(),    // إيميل → { name, role, disabled }  (people.js)
  assignee: "",        // فلتر "مين ماسك الطلب": "" الكل | "me" | "none" | إيميل
  customerMeta: new Map(), // مفتاح الزبون → { tasks, notes }
  metaLocal: false,
  // دوال يسجّلها app.js عشان باقي الأقسام تستخدمها
  openOrder: () => {},
  loadAll: () => {},
  onOrders: [],        // أقسام تبي تعرف لما تتغير الطلبات
};
