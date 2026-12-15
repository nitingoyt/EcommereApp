import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import productModel from "../models/productModel.js";

const catalog = JSON.parse(await readFile(new URL("catalog.json", import.meta.url), "utf8"));

export const demoProducts = catalog.map(({ key, ...product }) => ({
  _id: createHash("sha256").update(`never-demo-product:${key}`).digest("hex").slice(0, 24),
  ...product,
  stock: Object.fromEntries(product.sizes.map((size) => [size, 25])),
})).sort((a, b) => b.date - a.date);

export async function seedDemoCatalog() {
  const result = await productModel.bulkWrite(demoProducts.map(({ _id, ...product }) => ({
    updateOne: { filter: { _id }, update: { $setOnInsert: product }, upsert: true },
  })), { ordered: false });
  await productModel.bulkWrite(demoProducts.map(({ _id, stock }) => ({
    updateOne: { filter: { _id, stock: { $exists: false } }, update: { $set: { stock }, $inc: { inventoryVersion: 1 } } },
  })), { ordered: false });
  return result;
}
