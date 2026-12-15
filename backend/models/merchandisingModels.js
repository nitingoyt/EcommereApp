import mongoose from "mongoose";

const review = new mongoose.Schema({
  productId: { type: String, required: true },
  userId: { type: String, required: true },
  fit: { type: String, enum: ["Runs small", "True to size", "Runs large"], required: true },
  size: { type: String, required: true },
  color: String,
  comment: { type: String, maxlength: 400 },
}, { timestamps: true });
review.index({ productId: 1, userId: 1 }, { unique: true });

const alert = new mongoose.Schema({
  productId: { type: String, required: true },
  userId: { type: String, required: true },
  option: { type: String, required: true },
  claimUntil: Date,
  sentAt: Date,
  checkAfter: { type: Date, default: Date.now },
}, { timestamps: true });
alert.index({ productId: 1, userId: 1, option: 1 }, { unique: true });
alert.index({ sentAt: 1, checkAfter: 1 });

export const fitReviewModel = mongoose.models.FitReview || mongoose.model("FitReview", review);
export const stockAlertModel = mongoose.models.StockAlert || mongoose.model("StockAlert", alert);
