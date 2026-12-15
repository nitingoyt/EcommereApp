import mongoose, { isObjectIdOrHexString } from "mongoose";
import productModel from "../models/productModel.js";
import { getOption } from "../services/variants.js";
import userModel from "../models/userModel.js";

const validSize = (size) => typeof size === "string" && size.length > 0
  && !/[.$\x00]/.test(size) && !["__proto__", "constructor", "prototype"].includes(size);

const changeCart = (increment) => async (req, res) => {
  const { itemId, size, quantity } = req.body;
  if (!isObjectIdOrHexString(itemId) || !validSize(size)
      || (!increment && (!Number.isSafeInteger(quantity) || quantity < 0))) {
    return res.json({ success: false, message: "Invalid cart item, size, or quantity" });
  }
  try {
    const field = `cartData.${itemId.toLowerCase()}.${size}`;
    const filter = { _id: req.userId };
    if (increment || quantity > 0) {
      const product = await productModel.findById(itemId).select("sizes stock variants");
      if (!getOption(product, size)) {
        return res.json({ success: false, message: "This product or size is no longer available" });
      }
      const stock = product.stock?.get(size) ?? 0;
      if (stock < (increment ? 1 : quantity)) {
        return res.json({ success: false, message: "That quantity is unavailable in the selected size." });
      }
      if (increment) filter.$or = [{ [field]: { $exists: false } }, { [field]: { $lt: stock } }];
    }
    const update = increment ? { $inc: { [field]: 1 } }
      : quantity > 0 ? { $set: { [field]: quantity } }
      : { $unset: { [field]: 1 } };
    const user = await userModel.findOneAndUpdate(filter, update, { new: true }).select("cartData");
    if (!user && increment && await userModel.exists({ _id: req.userId })) {
      return res.json({ success: false, message: "Your cart already contains all available units in that size." });
    }
    if (!user) return res.status(401).json({ success: false, message: "Please sign in again" });
    res.json({ success: true, cartData: user.cartData });
  } catch {
    res.status(500).json({ success: false, message: "Could not update your cart" });
  }
};

const addToCart = changeCart(true);
const updateCart = changeCart(false);

const getUserCart = async (req, res) => {
  try {
    const user = await userModel.findById(req.userId).select("cartData");
    if (!user) return res.status(401).json({ success: false, message: "Please sign in again" });
    res.json({ success: true, cartData: user.cartData });
  } catch {
    res.status(500).json({ success: false, message: "Could not load your cart" });
  }
};

const mergeGuestCart = async (req, res) => {
  const { cartItems: guestCart, mergeId } = req.body;
  if (!guestCart || typeof guestCart !== "object" || Array.isArray(guestCart) || typeof mergeId !== "string" || !/^[a-f0-9-]{36}$/i.test(mergeId)) {
    return res.json({ success: false, message: "Invalid guest cart" });
  }
  try {
    const cartData = await mongoose.connection.transaction(async (session) => {
      const user = await userModel.findById(req.userId).select("cartData +mergedGuestCarts").session(session);
      if (!user) return null;
      const cart = user.cartData ?? {};
      const previousMerges = user.mergedGuestCarts ?? [];
      if (previousMerges.includes(mergeId)) return cart;

      const ids = Object.keys(guestCart).filter(isObjectIdOrHexString);
      const products = await productModel.find({ _id: { $in: ids } }).select("sizes variants stock").session(session);
      for (const product of products) {
        for (const [size, quantity] of Object.entries(guestCart[product.id] ?? {})) {
          if (!validSize(size) || !getOption(product, size) || !Number.isSafeInteger(quantity) || quantity < 1) continue;
          const existing = cart[product.id]?.[size] ?? 0;
          const remaining = Math.max(0, (product.stock?.get(size) ?? 0) - existing);
          const added = Math.min(remaining, quantity);
          if (added > 0) {
            cart[product.id] ??= {};
            cart[product.id][size] = existing + added;
          }
        }
      }
      await userModel.updateOne({ _id: user.id }, {
        $set: { cartData: cart },
        $push: { mergedGuestCarts: { $each: [mergeId], $slice: -30 } },
      }, { session });
      return cart;
    });
    if (!cartData) return res.status(401).json({ success: false, message: "Please sign in again" });
    res.json({ success: true, cartData });
  } catch {
    res.status(500).json({ success: false, message: "Could not combine your carts" });
  }
};

export { addToCart, updateCart, getUserCart, mergeGuestCart };
