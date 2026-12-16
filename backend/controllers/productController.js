import { unlink } from "node:fs/promises";
import { isObjectIdOrHexString } from "mongoose";
import { catalogOptions, readCatalogQuery, stockKeysAbove } from "../services/catalogQuery.js";
import { storefrontCurrency } from "../services/onlinePayments.js";
import { parseVariants } from "../services/variants.js";
import orderModel from "../models/orderModel.js";
import productModel from "../models/productModel.js";

const addProduct = async (req, res) => {
  const { name, description, price, category, subCategory, sizes, bestseller, stock, id, version,
    material, care, measurements, dimensionsCm, fit, modelHeightCm, modelSize } = req.body;
  const images = ["image1", "image2", "image3", "image4"].flatMap((field) => req.files?.[field] ?? []);
  let saved = false;

  try {
    let selectedSizes;
    let counts;
    let garmentMeasurements;
    let dimensions;
    try {
      selectedSizes = JSON.parse(sizes);
      counts = JSON.parse(stock);
      if (dimensionsCm !== undefined) dimensions = JSON.parse(dimensionsCm);
      if (measurements !== undefined) garmentMeasurements = JSON.parse(measurements);
    } catch {
      return res.json({ success: false, message: "Select the available product sizes" });
    }
    const cents = Math.round(Number(price) * 100);
    if (![name, description, category, subCategory].every((field) => typeof field === "string" && field.trim())
        || typeof price !== "string" || !price.trim() || Number(price) < 0 || !Number.isSafeInteger(cents)
        || !Array.isArray(selectedSizes) || !selectedSizes.length
        || !selectedSizes.every((size) => typeof size === "string" && /^[A-Za-z0-9_-]+$/.test(size)
          && !["__proto__", "prototype", "constructor"].includes(size)
          && Number.isSafeInteger(counts?.[size]) && counts[size] >= 0)
        || (!id && !images.length)) {
      return res.json({ success: false, message: "Enter product details, set a price, and add a size and image" });
    }

    const details = {
      name: name.trim(),
      description: description.trim(),
      price: cents / 100,
      category: category.trim(),
      subCategory: subCategory.trim(),
      sizes: [...new Set(selectedSizes.map((size) => size.trim()))],
      stock: Object.fromEntries(selectedSizes.map((size) => [size, counts[size]])),
      bestseller: bestseller === "true",
    };
    if ((material !== undefined && (typeof material !== "string" || material.length > 160)) ||
        (care !== undefined && (typeof care !== "string" || care.length > 500)) ||
        (measurements !== undefined && (!garmentMeasurements || typeof garmentMeasurements !== "object" ||
          Array.isArray(garmentMeasurements) || selectedSizes.some((size) => {
            if (!Object.hasOwn(garmentMeasurements, size)) return false;
            const value = garmentMeasurements[size];
            return typeof value !== "string" || value.length > 240;
          })))) {
      return res.status(400).json({ success: false, message: "Check your fabric, care, and measurement details." });
    }
    if (dimensionsCm !== undefined) {
      if (!dimensions || typeof dimensions !== "object" || Array.isArray(dimensions)) {
        return res.status(400).json({ success: false, message: "Enter garment dimensions in centimetres." });
      }
      const rows = {};
      for (const size of details.sizes) {
        if (!Object.hasOwn(dimensions, size)) continue;
        const row = dimensions[size];
        if (!row || typeof row !== "object" || Array.isArray(row) || Object.entries(row).some(([key, value]) =>
          !["chest", "waist", "length"].includes(key) || !Number.isFinite(value) || value <= 0 || value > 350)) {
          return res.status(400).json({ success: false, message: "Garment dimensions must be between 0 and 350 cm." });
        }
        if (Object.keys(row).length) rows[size] = row;
      }
      details.dimensionsCm = rows;
    }
    if (fit !== undefined) {
      if (!["", "Slim", "Regular", "Relaxed", "Oversized"].includes(fit)) return res.status(400).json({ success: false, message: "Choose a listed fit." });
      details.fit = fit;
    }
    if (modelHeightCm !== undefined) {
      const height = modelHeightCm === "" ? null : Number(modelHeightCm);
      if (height !== null && (!Number.isFinite(height) || height < 50 || height > 250)) {
        return res.status(400).json({ success: false, message: "Enter the model's height in centimetres." });
      }
      details.modelHeightCm = height;
    }
    if (modelSize !== undefined) {
      if (modelSize !== "" && !details.sizes.includes(modelSize)) return res.status(400).json({ success: false, message: "Model size must be one of the selected sizes." });
      details.modelSize = modelSize;
    }
    if (material !== undefined) details.material = material.trim();
    if (care !== undefined) details.care = care.trim();
    if (measurements !== undefined) {
      details.measurements = Object.fromEntries(selectedSizes.flatMap((size) => {
        const value = Object.hasOwn(garmentMeasurements, size) ? garmentMeasurements[size].trim() : "";
        return value ? [[size, value]] : [];
      }));
    }
    if (id && !isObjectIdOrHexString(id)) return res.status(400).json({ success: false, message: "Invalid product ID." });
    const current = id ? await productModel.findById(id).select("variants stock sizes image") : null;
    if (req.body.variants !== undefined) {
      try {
        const rows = parseVariants(req.body.variants, details.sizes);
        const photoCount = images.length || current?.image.length || 0;
        if (rows.some((row) => row.imageIndex >= photoCount)) throw new Error("Choose an uploaded photo for each color.");
        details.variants = rows.map(({ stock: quantity, ...variant }) => {
          details.stock[variant.sku] = quantity;
          return variant;
        });
      } catch (error) {
        return res.status(400).json({ success: false, message: error.message });
      }
    } else if (id) {
      for (const row of current?.variants ?? []) {
        if (!details.sizes.includes(row.size)) return res.status(400).json({ success: false, message: "Keep sizes assigned to existing SKUs." });
        details.stock[row.sku] = current.stock?.get(row.sku) ?? 0;
      }
    }
    if (current) {
      const changed = (current.variants ?? []).filter((row) => {
        const replacement = details.variants?.find((variant) => variant.sku === row.sku);
        return (details.variants && (!replacement || replacement.size !== row.size || replacement.color !== row.color));
      }).map((row) => row.sku);
      const removedSizes = current.sizes.filter((size) => !details.sizes.includes(size));
      if ([...changed, ...removedSizes].length && await orderModel.exists({
        stockReserved: true,
        $or: [
          { items: { $elemMatch: { _id: id, option: { $in: [...changed, ...removedSizes] } } } },
          { items: { $elemMatch: { _id: id, option: { $exists: false }, size: { $in: removedSizes } } } },
          { "items._id": id, exchanges: { $elemMatch: { option: { $in: changed }, status: { $ne: "Declined" } } } },
        ],
      })) return res.status(409).json({ success: false, message: "Keep sizes and SKUs referenced by existing orders or exchanges." });
    }
    if (images.length && details.variants === undefined && current?.variants?.some((row) => row.imageIndex >= images.length)) {
      return res.status(400).json({ success: false, message: "Keep an uploaded photo for each color." });
    }
    if (images.length) details.image = images.map((image) => "/uploads/" + image.filename);
    if (id) {
      const revision = Number(version);
      if (!isObjectIdOrHexString(id) || !Number.isSafeInteger(revision) || revision < 0) {
        return res.json({ success: false, message: "Invalid product or version" });
      }
      const filter = revision === 0
        ? { _id: id, $or: [{ inventoryVersion: 0 }, { inventoryVersion: { $exists: false } }] }
        : { _id: id, inventoryVersion: revision };
      const result = await productModel.updateOne(filter, {
        $set: details, $inc: { inventoryVersion: 1 },
      });
      if (!result.matchedCount) return res.status(409).json({ success: false, message: "The product or stock changed. Reload the listing before editing again." });
    } else {
      await productModel.create({ ...details, date: Date.now() });
    }
    saved = true;
    res.json({ success: true, message: id ? "Product updated" : "Product added" });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: "That SKU is already used by another product." });
    res.status(500).json({ success: false, message: "Could not save the product" });
  } finally {
    if (!saved) await Promise.allSettled(images.map((image) => unlink(image.path)));
  }
};

const listProducts = async (req, res) => {
  try {
    if (req.query.page !== undefined) {
      const { filter, sort, skip, limit } = readCatalogQuery(req.query);
      const products = await productModel.find(filter).sort(sort).skip(skip).limit(limit + 1);
      return res.json({ success: true, products: products.slice(0, limit), hasNext: products.length > limit, currency: storefrontCurrency() });
    }
    const products = await productModel.find({}).sort({ date: -1, _id: 1 });
    res.json({ success: true, products, currency: storefrontCurrency() });
  } catch {
    res.status(500).json({ success: false, message: "Could not load the catalog" });
  }
};

const listAdminProducts = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const filter = req.query.restock === "true" ? {
      $expr: {
        $not: [{ $setIsSubset: [{ $map: { input: catalogOptions, in: "$$this.key" } }, stockKeysAbove(5)] }],
      },
    } : {};
    const products = await productModel.find(filter).sort({ date: -1, _id: 1 }).skip((page - 1) * 25).limit(26);
    res.json({ success: true, products: products.slice(0, 25), hasNext: products.length > 25, currency: storefrontCurrency() });
  } catch {
    res.status(500).json({ success: false, message: "Could not load products" });
  }
};

const removeProduct = async (req, res) => {
  try {
    const { id } = req.body;
    if (!isObjectIdOrHexString(id)) return res.json({ success: false, message: "Invalid product ID" });
    if (await orderModel.exists({ "items._id": id, stockReserved: true })) {
      return res.status(409).json({ success: false, message: "This product has order history. Set stock to zero to stop selling it." });
    }
    const product = await productModel.findByIdAndDelete(id);
    if (!product) return res.json({ success: false, message: "Product could not be found" });
    res.json({ success: true, message: "Product removed" });
  } catch {
    res.status(500).json({ success: false, message: "Could not remove the product" });
  }
};

const singleProduct = async (req, res) => {
  try {
    const { productId } = req.body;
    if (!isObjectIdOrHexString(productId)) return res.json({ success: false, message: "Invalid product ID" });
    const product = await productModel.findById(productId);
    if (!product) return res.json({ success: false, message: "Product could not be found" });
    res.json({ success: true, product });
  } catch {
    res.status(500).json({ success: false, message: "Could not load the product" });
  }
};

const lookupProducts = async (req, res) => {
  const ids = req.body.ids;
  if (!Array.isArray(ids) || ids.length > 100 || !ids.every(isObjectIdOrHexString)) {
    return res.status(400).json({ success: false, message: "Invalid product lookup" });
  }
  try {
    res.json({ success: true, products: await productModel.find({ _id: { $in: ids } }) });
  } catch {
    res.status(500).json({ success: false, message: "Could not load the products" });
  }
};

export { lookupProducts, addProduct, listProducts, listAdminProducts, removeProduct, singleProduct };

export async function catalogColors(req, res) {
  const colors = await productModel.distinct("variants.color");
  res.json({ colors: colors.filter((color) => typeof color === "string").sort((a, b) => a.localeCompare(b)).slice(0, 150) });
}
