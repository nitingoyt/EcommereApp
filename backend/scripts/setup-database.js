import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/mongodb.js";
import { seedDemoCatalog } from "../demo/catalog.js";
import shopEventModel from "../models/shopEventModel.js";
import orderModel from "../models/orderModel.js";
import productModel from "../models/productModel.js";
import promotionModel from "../models/promotionModel.js";
import { fitReviewModel, stockAlertModel } from "../models/merchandisingModels.js";
import userModel from "../models/userModel.js";

try {
  await connectDB();
  const models = [userModel, productModel, orderModel, promotionModel, fitReviewModel, stockAlertModel, shopEventModel];
  await Promise.all(models.map((model) => model.init()));

  if (process.argv.includes("--seed-if-empty") && !await productModel.exists({})) {
    const result = await seedDemoCatalog();
    console.log(`Added ${result.upsertedCount} starter products.`);
  }

  console.log(`Database: ${mongoose.connection.name}`);
  for (const model of models) {
    const [count, indexes] = await Promise.all([model.countDocuments(), model.listIndexes()]);
    console.log(`${model.collection.name}: ${count} records, indexes ${indexes.map((index) => index.name).join(", ")}`);
  }
} catch (error) {
  if (error.cause) console.error(error.message);
  else console.error("Database setup failed:", error.name, error.code ?? "");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
