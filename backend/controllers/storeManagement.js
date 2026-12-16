import mongoose from "mongoose";
import { parse } from "csv-parse/sync";
import { stringify } from "csv-stringify/sync";
import orderModel from "../models/orderModel.js";
import productModel from "../models/productModel.js";
import promotionModel from "../models/promotionModel.js";
import { storefrontCurrency } from "../services/onlinePayments.js";
import { storefrontActivity } from "./shopAnalytics.js";
import { getOption } from "../services/variants.js";

export async function reports(req, res) {
  const since = new Date(Date.now() - 30 * 86400000).getTime();
  const currency = storefrontCurrency();
  const match = { date: { $gte: since }, status: { $nin: ["Cancelled", "Awaiting payment"] },
    currency: currency === "usd" ? { $in: ["usd", null] } : currency };
  const [summary] = await orderModel.aggregate([
    { $match: match },
    { $facet: {
      totals: [{ $group: { _id: null, orders: { $sum: 1 }, sales: { $sum: "$amount" },
        collected: { $sum: { $cond: ["$payment", "$amount", 0] } },
        returns: { $sum: { $cond: [{ $or: [
          { $in: ["$status", ["Return requested", "Returned"]] },
          { $gt: [{ $size: { $filter: { input: { $ifNull: ["$returns", []] }, cond: { $ne: ["$$this.status", "Declined"] } } } }, 0] },
        ] }, 1, 0] } } } }],
      styles: [{ $match: { status: { $ne: "Returned" } } }, { $unwind: "$items" }, { $group: {
        _id: { product: "$items._id", sku: { $ifNull: ["$items.sku", "$items.size"] }, size: "$items.size", color: "$items.color" },
        name: { $first: "$items.name" }, units: { $sum: "$items.quantity" },
      } }, { $sort: { units: -1 } }, { $limit: 20 }],
    } },
  ]);
  const catalog = await productModel.find({}).select("name price sizes variants stock").lean();
  const sold = new Set((await orderModel.aggregate([
    { $match: { ...match, status: { $ne: "Returned" } } }, { $unwind: "$items" },
    { $group: { _id: { product: "$items._id", sku: { $ifNull: ["$items.sku", "$items.size"] } } } },
  ])).map(({ _id }) => _id.product + "|" + _id.sku));
  const slow = catalogRows(catalog).filter((row) =>
    row.stock > 0 && !sold.has(row.id + "|" + row.sku) && !sold.has(row.id + "|" + row.key))
    .sort((a, b) => b.stock - a.stock).slice(0, 20)
    .map(({ product: name, stock, sku }) => ({ name, stock, sku }));
  res.json({ totals: summary.totals[0] ?? {}, styles: summary.styles, slow, currency, activity: await storefrontActivity(since) });
}

export async function listPromotions(req, res) {
  res.json({ promotions: await promotionModel.find({}).sort({ _id: -1 }).limit(100) });
}

export async function savePromotion(req, res) {
  const { label, kind, value, minimumCents, minimumItems, subCategory, expires, limit } = req.body;
  const code = typeof req.body.code === "string" ? req.body.code.trim().toUpperCase() : "";
  const expiration = new Date(expires);
  if (!/^[A-Z0-9-]{2,24}$/.test(code) || typeof label !== "string" || !label.trim() || label.length > 100
      || typeof subCategory !== "string" || subCategory.length > 80 || !["percent", "fixed"].includes(kind)
      || ![value, minimumCents, minimumItems, limit].every(Number.isSafeInteger)
      || value < 1 || (kind === "percent" && value > 100) || minimumCents < 0 || minimumItems < 1 || limit < 0
      || !Number.isFinite(expiration.getTime()) || expiration <= new Date()) {
    return res.status(400).json({ message: "Check the code, offer amount, minimums and expiry." });
  }
  try {
    const promotion = await promotionModel.create({
      code, label: label.trim(), kind, value, minimumCents, minimumItems, subCategory, expires: expiration, limit,
    });
    res.status(201).json({ promotion });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "This offer code already exists." });
    throw error;
  }
}

export async function disablePromotion(req, res) {
  const { id } = req.body;
  if (!mongoose.isObjectIdOrHexString(id)) return res.status(400).json({ message: "Invalid offer." });
  const changed = await promotionModel.updateOne({ _id: id }, { $set: { active: false } });
  if (!changed.matchedCount) return res.status(404).json({ message: "Offer not found." });
  res.json({ success: true });
}

const headers = ["sku", "product", "size", "color", "price", "stock", "version"];

function catalogRows(products) {
  return products.flatMap((product) => Object.entries(product.stock ?? {}).flatMap(([key, stock]) => {
    const option = getOption(product, key);
    return option ? [{
      sku: option.sku, product: product.name, size: option.size, color: option.color ?? "",
      price: product.price.toFixed(2), stock, version: product.inventoryVersion ?? 0, id: product._id, key,
    }] : [];
  }));
}

export async function exportCatalog(req, res) {
  const rows = catalogRows(await productModel.find({}).lean());
  const csv = stringify(rows, { header: true, columns: headers, escape_formulas: true });
  res.attachment("never-catalog.csv").type("text/csv").send(csv);
}

export async function importCatalog(req, res) {
  const { csv, apply } = req.body;
  if (typeof csv !== "string" || csv.length > 500000) return res.status(400).json({ message: "Select a CSV smaller than 500 KB." });
  let rows;
  try {
    rows = parse(csv, { columns: true, skip_empty_lines: true, bom: true, trim: true });
  } catch {
    return res.status(400).json({ message: "This file is not a valid CSV." });
  }
  if (!rows.length || rows.length > 2000) return res.status(400).json({ message: "Upload between 1 and 2,000 SKU rows." });

  const known = new Map(catalogRows(await productModel.find({}).lean()).map((row) => [row.sku, row]));
  const errors = [];
  const writes = new Map();
  const seen = new Set();
  rows.forEach((row, index) => {
    const source = known.get(row.sku);
    const stock = Number(row.stock);
    const price = Number(row.price);
    const revision = Number(row.version);
    if (!source || seen.has(row.sku) || !/^\d+$/.test(row.stock ?? "") || !Number.isSafeInteger(stock)
        || !/^\d+(\.\d{1,2})?$/.test(row.price ?? "") || !Number.isSafeInteger(Math.round(price * 100))
        || !/^\d+$/.test(row.version ?? "") || revision !== source.version) {
      errors.push("Row " + (index + 2) + ": check the SKU, stock, price and version against a fresh export.");
      return;
    }
    seen.add(row.sku);
    const id = source.id.toString();
    const update = writes.get(id) ?? { id, revision, price, stock: {} };
    if (update.price !== price) {
      errors.push("Row " + (index + 2) + ": all sizes and colors of a product must have the same price.");
      return;
    }
    update.stock["stock." + source.key] = stock;
    writes.set(id, update);
  });
  if (errors.length || !apply) return res.json({ errors: errors.slice(0, 50), rows: rows.length, products: writes.size, applied: false });
  try {
    await mongoose.connection.transaction(async (session) => {
      for (const { id, revision, price, stock } of writes.values()) {
        const filter = revision ? { _id: id, inventoryVersion: revision }
          : { _id: id, $or: [{ inventoryVersion: 0 }, { inventoryVersion: { $exists: false } }] };
        const result = await productModel.updateOne(filter, { $set: { price, ...stock }, $inc: { inventoryVersion: 1 } }, { session });
        if (!result.matchedCount) throw new Error("Catalog changed");
      }
    });
  } catch {
    return res.status(409).json({ message: "The catalog changed. Download a fresh CSV and preview it again." });
  }
  res.json({ errors: [], rows: rows.length, products: writes.size, applied: true });
}
