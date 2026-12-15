import mongoose from "mongoose";

const schema = new mongoose.Schema({
  code: { type: String, required: true, unique: true },
  label: { type: String, required: true },
  kind: { type: String, enum: ["percent", "fixed"], required: true },
  value: { type: Number, required: true },
  minimumCents: { type: Number, default: 0 },
  minimumItems: { type: Number, default: 1 },
  subCategory: { type: String, default: "" },
  expires: { type: Date, required: true },
  limit: { type: Number, default: 0 },
  uses: { type: Number, default: 0 },
  active: { type: Boolean, default: true },
});

export default mongoose.models.Promotion || mongoose.model("Promotion", schema);
