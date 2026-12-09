// ============================================================
// functions/catalog.js  –  مصدر الأسعار الوحيد الموثوق (على السيرفر)
// مولَّد من scripts/data/products.json و papers.json
// ⚠️ عند تغيير الأسعار في الـ JSON أعد توليد هذا الملف:  node tools/build-catalog.js
// ============================================================
module.exports = {
  PRODUCTS: {"0": {"price": 850, "cat": "tshirt", "sizes": ["XS", "S", "M", "L", "XL", "XXL"]}, "1": {"price": 950, "cat": "tshirt", "sizes": ["S", "M", "L", "XL"]}, "2": {"price": 1100, "cat": "tshirt", "sizes": ["S", "M", "L", "XL", "XXL"]}, "3": {"price": 1800, "cat": "hoodie", "sizes": ["S", "M", "L", "XL", "XXL"]}, "4": {"price": 1900, "cat": "hoodie", "sizes": ["S", "M", "L", "XL"]}, "5": {"price": 2000, "cat": "hoodie", "sizes": ["S", "M", "L", "XL", "XXL"]}, "6": {"price": 1850, "cat": "hoodie", "sizes": ["S", "M", "L", "XL"]}, "7": {"price": 1750, "cat": "hoodie", "sizes": ["S", "M", "L", "XL"]}, "8": {"price": 2800, "cat": "bag", "sizes": []}, "9": {"price": 450, "cat": "paper", "sizes": []}, "10": {"price": 250, "cat": "laser", "sizes": []}, "11": {"price": 900, "cat": "hat", "sizes": ["S/M", "L/XL"]}, "12": {"price": 1100, "cat": "hat", "sizes": ["S/M", "L/XL", "XXL"]}, "13": {"price": 800, "cat": "hat", "sizes": ["S/M", "L/XL"]}, "14": {"price": 650, "cat": "mug", "sizes": []}, "15": {"price": 750, "cat": "mug", "sizes": []}, "16": {"price": 750, "cat": "mug", "sizes": []}, "17": {"price": 700, "cat": "mug", "sizes": []}},
  PAPERS: {"A0": 800, "A1": 550, "A2": 350, "A3": 200, "A4": 80, "A5": 60, "B0": 1000, "B1": 700, "B2": 400},
  BASE_PRICES: { tshirt: 1200, hoodie: 1800, hat: 900, mug: 700, bag: 1100, paper: 200, stamps: 1500, default: 800 },
  MAX_COMPLEXITY: 800,
  BULK_THRESHOLD: 5000,
  BULK_RATE: 0.20,
};
