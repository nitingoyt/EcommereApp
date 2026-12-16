import mongoose from "mongoose";

const schema = new mongoose.Schema({
  type: { type: String, enum: ["product_view", "add_to_cart", "checkout_start"], required: true },
  visit: { type: String, required: true },
  productId: { type: String, default: "" },
  day: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
});

schema.index({ day: 1, type: 1, productId: 1, visit: 1 }, { unique: true });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.ShopEvent || mongoose.model("ShopEvent", schema);
