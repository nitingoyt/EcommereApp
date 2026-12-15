import mongoose from "mongoose";
import orderModel from "../models/orderModel.js";
import productModel from "../models/productModel.js";
import userModel from "../models/userModel.js";
import { fitReviewModel, stockAlertModel } from "../models/merchandisingModels.js";
import { emailConfigured, sendEmail } from "../services/email.js";
import { getOption } from "../services/variants.js";

export async function listFitReviews(req, res) {
  const { productId } = req.params;
  if (!mongoose.isObjectIdOrHexString(productId)) return res.status(400).json({ message: "Invalid product." });
  const [reviews, tally] = await Promise.all([
    fitReviewModel.find({ productId }).select("fit size color comment createdAt").sort({ createdAt: -1 }).limit(20),
    fitReviewModel.aggregate([{ $match: { productId } }, { $group: { _id: "$fit", count: { $sum: 1 } } }]),
  ]);
  res.json({ reviews, tally });
}

export async function writeFitReview(req, res) {
  const { orderId, line, fit, comment = "" } = req.body;
  if (!mongoose.isObjectIdOrHexString(orderId) || !Number.isSafeInteger(line) || line < 0
      || !["Runs small", "True to size", "Runs large"].includes(fit) || typeof comment !== "string" || comment.length > 400) {
    return res.status(400).json({ message: "Select a fit rating and use up to 400 characters." });
  }
  const order = await orderModel.findOne({ _id: orderId, userId: req.userId, status: "Delivered" });
  const item = order?.items[line];
  if (!item) return res.status(403).json({ message: "A delivered purchase is required to review this style." });
  await fitReviewModel.updateOne({ productId: item._id, userId: req.userId },
    { $set: { fit, comment: comment.trim(), size: item.size, color: item.color ?? "" } }, { upsert: true });
  res.json({ success: true });
}

export async function subscribeToStock(req, res) {
  if (!emailConfigured()) return res.status(503).json({ message: "Stock emails are unavailable until store email is configured." });
  const { productId, option } = req.body;
  if (!mongoose.isObjectIdOrHexString(productId) || typeof option !== "string") return res.status(400).json({ message: "Choose a size and color." });
  const product = await productModel.findById(productId);
  if (!getOption(product, option)) return res.status(404).json({ message: "This size or color is unavailable." });
  if (product.stock?.get(option) > 0) return res.status(409).json({ message: "This size is already in stock." });
  const key = { productId, option, userId: req.userId };
  await stockAlertModel.updateOne(key, { $setOnInsert: key }, { upsert: true });
  await stockAlertModel.updateOne({ ...key, sentAt: { $ne: null }, claimUntil: null },
    { $set: { sentAt: null, checkAfter: new Date() } });
  res.json({ success: true });
}

export async function sendDueStockAlerts() {
  if (!emailConfigured() || mongoose.connection.readyState !== 1) return;
  const now = new Date();
  const candidates = await stockAlertModel.find({ sentAt: null, checkAfter: { $lte: now } }).sort({ checkAfter: 1 }).limit(100);
  for (const alert of candidates) {
    const claimed = await stockAlertModel.findOneAndUpdate({
      _id: alert.id, sentAt: null, $or: [{ claimUntil: null }, { claimUntil: { $lte: now } }],
    }, { $set: { claimUntil: new Date(Date.now() + 120000), checkAfter: new Date(Date.now() + 300000) } }, { new: true });
    if (!claimed) continue;
    try {
      const product = await productModel.findById(alert.productId);
      const option = getOption(product, alert.option);
      if (!option || !product.stock?.get(alert.option)) continue;
      const user = await userModel.findById(alert.userId).select("email");
      if (!user) continue;
      const detail = [option.color, option.size].filter(Boolean).join(" / ");
      const link = process.env.STOREFRONT_URL ? new URL("/product/" + product.id, process.env.STOREFRONT_URL).href : "";
      await sendEmail(user.email, product.name + " is back at NEVER", "Available again: " + product.name + " (" + detail + "). " + link);
      await stockAlertModel.updateOne({ _id: alert.id }, { $set: { sentAt: new Date() } });
    } catch {
      console.error("A stock alert could not be sent");
    } finally {
      await stockAlertModel.updateOne({ _id: alert.id }, { $unset: { claimUntil: 1 } });
    }
  }
}
