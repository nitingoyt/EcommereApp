import { isObjectIdOrHexString } from "mongoose";
import validator from "validator";
import eventModel from "../models/shopEventModel.js";

export async function recordShopEvent(req, res) {
  const { type, visit, productId = "" } = req.body;
  const productEvent = ["product_view", "add_to_cart"].includes(type);
  if (typeof visit !== "string" || !validator.isUUID(visit, 4) || (!productEvent && type !== "checkout_start") ||
      (productEvent ? typeof productId !== "string" || !isObjectIdOrHexString(productId) : productId !== "")) {
    return res.status(400).json({ message: "Invalid storefront event." });
  }
  const day = new Date();
  day.setUTCHours(0, 0, 0, 0);
  const key = { type, visit, productId, day };
  try {
    await eventModel.updateOne(key, { $setOnInsert: { expiresAt: new Date(+day + 90 * 86400000) } }, { upsert: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  res.sendStatus(204);
}

export async function storefrontActivity(since) {
  const [report] = await eventModel.aggregate([
    { $match: { day: { $gte: new Date(since) } } },
    { $facet: {
      counts: [{ $group: { _id: "$type", count: { $sum: 1 } } }],
      products: [
        { $match: { productId: { $ne: "" } } },
        { $group: { _id: "$productId",
          views: { $sum: { $cond: [{ $eq: ["$type", "product_view"] }, 1, 0] } },
          adds: { $sum: { $cond: [{ $eq: ["$type", "add_to_cart"] }, 1, 0] } },
        } },
        { $sort: { views: -1, adds: -1, _id: 1 } },
        { $limit: 15 },
        { $set: { productObjectId: { $toObjectId: "$_id" } } },
        { $lookup: { from: "products", localField: "productObjectId", foreignField: "_id", as: "product" } },
        { $project: { views: 1, adds: 1, name: { $first: "$product.name" } } },
      ],
    } },
  ]);
  return {
    counts: Object.fromEntries(report.counts.map(({ _id, count }) => [_id, count])),
    products: report.products,
  };
}
