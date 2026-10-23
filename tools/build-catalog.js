// node tools/build-catalog.js  → يولّد functions/catalog.js من ملفات الـ JSON
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const prods  = JSON.parse(fs.readFileSync(path.join(root, "scripts/data/products.json"), "utf8"));
const papers = JSON.parse(fs.readFileSync(path.join(root, "scripts/data/papers.json"), "utf8"));
const P = {}; prods.forEach(p => { P[p.id] = { price: p.price, cat: p.cat, sizes: p.sizes || [] }; });
const PA = {}; papers.forEach(p => { PA[p.size] = p.price; });
const file = path.join(root, "functions/catalog.js");
const old = fs.readFileSync(file, "utf8");
const head = old.slice(0, old.indexOf("module.exports"));
const tail = old.slice(old.indexOf("BASE_PRICES"));
fs.writeFileSync(file, `${head}module.exports = {\n  PRODUCTS: ${JSON.stringify(P)},\n  PAPERS: ${JSON.stringify(PA)},\n  ${tail}`);
console.log("catalog.js updated:", Object.keys(P).length, "products,", Object.keys(PA).length, "paper sizes");
