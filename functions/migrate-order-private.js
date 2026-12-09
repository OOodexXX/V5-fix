// A3M Print — one-time migration for legacy order documents.
// Copies customer PII + pricing into orderPrivate/{orderId} and removes
// those fields (including per-line prices) from orders/{orderId}.
//
// Usage:
//   cd functions
//   npm install
//   gcloud auth application-default login
//   node migrate-order-private.js             # dry run
//   node migrate-order-private.js --apply    # writes changes
//
// Run before deploying the hardened Firestore rules. Back up Firestore first.

"use strict";

const { initializeApp, applicationDefault, getApps } = require("firebase-admin/app");
const { getFirestore, FieldPath, FieldValue } = require("firebase-admin/firestore");

if (!getApps().length) initializeApp({ credential: applicationDefault() });
const db = getFirestore();
const APPLY = process.argv.includes("--apply");
const PAGE_SIZE = 200;

function publicCart(cart) {
  if (!Array.isArray(cart)) return [];
  return cart.map((line) => {
    const clean = { ...line };
    delete clean.price;
    return clean;
  });
}

async function main() {
  let cursor = null;
  let scanned = 0;
  let migrated = 0;
  let skipped = 0;

  while (true) {
    let query = db.collection("orders").orderBy(FieldPath.documentId()).limit(PAGE_SIZE);
    if (cursor) query = query.startAfter(cursor);
    const page = await query.get();
    if (page.empty) break;
    cursor = page.docs[page.docs.length - 1];

    const rows = await Promise.all(page.docs.map(async (orderSnap) => {
      const order = orderSnap.data() || {};
      const privateSnap = await db.collection("orderPrivate").doc(orderSnap.id).get();
      const existing = privateSnap.exists ? privateSnap.data() : {};
      const cart = Array.isArray(order.cart) ? order.cart : [];
      const hasLinePrices = cart.some((line) => Object.prototype.hasOwnProperty.call(line || {}, "price"));
      const hasPayments = Array.isArray(order.payments);
      const hasLegacyPrivate = Object.prototype.hasOwnProperty.call(order, "customer")
        || Object.prototype.hasOwnProperty.call(order, "pricing")
        || hasLinePrices || hasPayments;
      if (!hasLegacyPrivate && privateSnap.exists) return null;
      if (!hasLegacyPrivate && !existing.customer && !existing.pricing) return null;

      const linePrices = hasLinePrices
        ? cart.map((line) => ({ id: String(line.id || ""), price: Number(line.price) || 0, qty: Number(line.qty) || 1 }))
        : (existing.linePrices || []);
      return {
        orderRef: orderSnap.ref,
        privateRef: db.collection("orderPrivate").doc(orderSnap.id),
        privateData: {
          uid: order.userId || existing.uid || null,
          customer: order.customer || existing.customer || {},
          pricing: order.pricing || existing.pricing || {},
          linePrices,
          ...(Array.isArray(order.payments) ? { payments: order.payments }
            : Array.isArray(existing.payments) ? { payments: existing.payments } : {}),
          createdAt: order.createdAt || existing.createdAt || FieldValue.serverTimestamp(),
          migratedAt: FieldValue.serverTimestamp(),
        },
        publicData: {
          customer: FieldValue.delete(),
          pricing: FieldValue.delete(),
          payments: FieldValue.delete(),
          ...(hasLinePrices ? { cart: publicCart(cart) } : {}),
        },
      };
    }));

    const changes = rows.filter(Boolean);
    scanned += page.size;
    skipped += page.size - changes.length;
    if (changes.length) {
      console.log(`Page ending at ${cursor.id}: ${changes.length} order(s) need migration.`);
      if (APPLY) {
        // Each order uses two writes; 200 orders stays below Firestore's 500-write batch limit.
        const batch = db.batch();
        changes.forEach((row) => {
          batch.set(row.privateRef, row.privateData, { merge: true });
          batch.update(row.orderRef, row.publicData);
        });
        await batch.commit();
        migrated += changes.length;
      }
    }
    if (page.size < PAGE_SIZE) break;
  }

  console.log(JSON.stringify({
    mode: APPLY ? "APPLIED" : "DRY RUN",
    scanned,
    migrated: APPLY ? migrated : 0,
    wouldMigrate: APPLY ? undefined : scanned - skipped,
    skipped,
  }, null, 2));
  if (!APPLY) console.log("No data was changed. Re-run with --apply after creating a Firestore backup.");
}

main().catch((error) => {
  console.error("Legacy order migration failed:", error);
  process.exitCode = 1;
});
