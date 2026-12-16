import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import validator from "validator";
import orderModel from "../models/orderModel.js";
import productModel from "../models/productModel.js";
import { customerOrder, guestOrderQuery } from "../services/orderAccess.js";
import { allocateDiscount, proportionalCents } from "../services/orderAmounts.js";

export async function requestItemReturn(req, res) {
  const { orderId, line, quantity, reason } = req.body;
  if (!mongoose.isObjectIdOrHexString(orderId) || !Number.isSafeInteger(line) || line < 0 ||
      !Number.isSafeInteger(quantity) || quantity < 1 || typeof reason !== "string" ||
      !reason.trim() || reason.trim().length > 240) {
    return res.status(400).json({ message: "Choose a return quantity and enter a reason up to 240 characters." });
  }
  const owner = req.userId ? { _id: orderId, userId: req.userId } : guestOrderQuery(orderId, req.body.accessToken);
  if (!owner) return res.status(404).json({ message: "This order link is unavailable." });

  const order = await mongoose.connection.transaction(async (session) => {
    const doc = await orderModel.findOne({ ...owner, status: "Delivered" }).session(session);
    const item = doc?.items[line];
    if (!item || doc.exchanges.some((entry) => entry.line === line && entry.status !== "Declined")) return null;
    const prior = doc.returns.filter((entry) => entry.line === line && entry.status !== "Declined");
    if (prior.some((entry) => entry.status === "Requested")) return null;
    const priorQuantity = prior.reduce((sum, entry) => sum + entry.quantity, 0);
    if (priorQuantity + quantity > item.quantity) return null;
    const lineDiscount = item.discountCents ?? allocateDiscount(doc.items, doc.discountCents ?? 0)[line];
    const net = Math.round(item.price * 100) * item.quantity - lineDiscount;
    const refundDueCents = Math.max(0, proportionalCents(net, priorQuantity + quantity, item.quantity) -
      proportionalCents(net, priorQuantity, item.quantity));
    doc.returns.push({ id: randomUUID(), line, quantity, reason: reason.trim(), status: "Requested", refundDueCents, date: Date.now() });
    await doc.save({ session });
    return doc;
  });
  if (!order) return res.status(409).json({ message: "The item or quantity is unavailable for a return." });
  res.status(201).json({ order: customerOrder(order) });
}

export async function resolveItemReturn(req, res) {
  const { orderId, returnId, action, restock, reference } = req.body;
  if (!mongoose.isObjectIdOrHexString(orderId) || typeof returnId !== "string" || !validator.isUUID(returnId, 4) ||
      !["decline", "receive", "refund"].includes(action) || (action === "receive" && typeof restock !== "boolean") ||
      (action === "refund" && (typeof reference !== "string" || !reference.trim() || reference.length > 120))) {
    return res.status(400).json({ message: "Check the return action and refund reference." });
  }
  const order = await mongoose.connection.transaction(async (session) => {
    const doc = await orderModel.findOne({ _id: orderId, status: "Delivered" }).session(session);
    const entry = doc?.returns.find((item) => item.id === returnId);
    if (!entry || entry.status !== (action === "refund" ? "Received" : "Requested")) return null;

    if (action === "receive") {
      if (restock) {
        const item = doc.items[entry.line];
        const stock = "stock." + (item.option ?? item.size);
        const updated = await productModel.updateOne({ _id: item._id, [stock]: { $exists: true } },
          { $inc: { [stock]: entry.quantity, inventoryVersion: 1 } }, { session });
        if (!updated.modifiedCount) return null;
      }
      entry.restocked = restock;
    }
    if (action === "refund") {
      if (!doc.payment || !entry.refundDueCents) return null;
      const refunded = doc.returns.reduce((sum, item) => sum + (item.refund?.amountCents ?? 0), 0);
      if (refunded + entry.refundDueCents > Math.round(doc.amount * 100)) return null;
      entry.refund = { reference: reference.trim(), amountCents: entry.refundDueCents, recordedAt: Date.now() };
    }
    entry.status = { decline: "Declined", receive: "Received", refund: "Refunded" }[action];
    entry.updatedAt = Date.now();
    doc.markModified("returns");
    await doc.save({ session });
    return doc;
  });
  if (!order) return res.status(409).json({ message: "This return changed, payment is unconfirmed, or the stock item is unavailable." });
  res.json({ order });
}
