import mongoose from "mongoose";
import orderModel from "../models/orderModel.js";
import productModel from "../models/productModel.js";
import { getOption } from "../services/variants.js";

export async function requestExchange(req, res) {
  const { orderId, line, option, quantity } = req.body;
  if (!mongoose.isObjectIdOrHexString(orderId) || !Number.isSafeInteger(line) || line < 0 || typeof option !== "string"
      || !Number.isSafeInteger(quantity) || quantity < 1) return res.status(400).json({ message: "Choose a replacement size or color." });

  const order = await orderModel.findOne({ _id: orderId, userId: req.userId, status: "Delivered" });
  const item = order?.items[line];
  if (!item || quantity > item.quantity || option === (item.option ?? item.size)) {
    return res.status(400).json({ message: "This order line is unavailable for exchange." });
  }
  const product = await productModel.findById(item._id);
  const target = getOption(product, option);
  if (!target || (product.stock?.get(option) ?? 0) < quantity) return res.status(409).json({ message: "The replacement is out of stock." });
  const request = { id: new mongoose.Types.ObjectId().toString(), line, option, quantity,
    size: target.size, color: target.color ?? "", sku: target.sku, status: "Requested", date: Date.now() };
  const result = await orderModel.updateOne({
    _id: orderId, userId: req.userId, status: "Delivered",
    returns: { $not: { $elemMatch: { line, status: { $ne: "Declined" } } } },
    exchanges: { $not: { $elemMatch: { line, status: { $ne: "Declined" } } } },
  }, { $push: { exchanges: request } });
  if (!result.modifiedCount) return res.status(409).json({ message: "An exchange already exists for this order line." });
  res.json({ exchange: request });
}

export async function resolveExchange(req, res) {
  const { orderId, exchangeId, action } = req.body;
  if (![orderId, exchangeId].every(mongoose.isObjectIdOrHexString) || !["approve", "decline", "ship"].includes(action)) {
    return res.status(400).json({ message: "Invalid exchange action." });
  }

  try {
    const order = await mongoose.connection.transaction(async (session) => {
      const doc = await orderModel.findOne({ _id: orderId, status: "Delivered" }).session(session);
      const exchange = doc?.exchanges.find((row) => row.id === exchangeId);
      if (!exchange || exchange.status !== (action === "ship" ? "Approved" : "Requested")) return null;
      if (action === "approve") {
        const item = doc.items[exchange.line];
        const incoming = "stock." + (item.option ?? item.size);
        const outgoing = "stock." + exchange.option;
        const result = await productModel.updateOne({
          _id: item._id, [outgoing]: { $gte: exchange.quantity },
        }, { $inc: { [outgoing]: -exchange.quantity, inventoryVersion: 1 } }, { session });
        if (!result.modifiedCount) return null;
        await productModel.updateOne({ _id: item._id, [incoming]: { $exists: true } },
          { $inc: { [incoming]: exchange.quantity } }, { session });
      }
      exchange.status = { approve: "Approved", decline: "Declined", ship: "Shipped" }[action];
      doc.markModified("exchanges");
      await doc.save({ session });
      return doc;
    });
    if (!order) return res.status(409).json({ message: "This exchange changed or the replacement is out of stock." });
    res.json({ order });
  } catch {
    res.status(500).json({ message: "Unable to update the exchange." });
  }
}
