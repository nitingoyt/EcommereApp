import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/mongodb.js";
import { seedDemoCatalog } from "../demo/catalog.js";

try {
  await connectDB().catch((error) => {
    console.error(error.message);
    throw error;
  });
  const result = await seedDemoCatalog();
  console.log(`Demo catalog ready. Added ${result.upsertedCount} products and kept ${result.matchedCount} existing demo products.`);
} catch (error) {
  console.error("Could not seed the demo catalog:", error.name, error.code ?? "");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
