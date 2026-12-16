import express from "express";
import cors from "cors";
import "dotenv/config";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import { onlinePaymentsEnabled, storefrontCurrency, stripeWebhook } from "./services/onlinePayments.js";
import { deliveryQuote } from "./services/delivery.js";
import connectDB from "./config/mongodb.js";
import { demoProducts, seedDemoCatalog } from "./demo/catalog.js";
import { uploadDirectory } from "./middleware/multer.js";
import { listDemo } from "./services/catalogQuery.js";
import { fitReviewModel, stockAlertModel } from "./models/merchandisingModels.js";
import { sendDueStockAlerts } from "./controllers/merchandisingController.js";
import promotionModel from "./models/promotionModel.js";
import storeManagement from "./routes/storeManagementRoute.js";
import userRouter from "./routes/userRoute.js";
import productRouter from "./routes/productRoute.js";
import cartRouter from "./routes/cartRoutes.js";
import orderRouter from "./routes/orderRoute.js";
import { recordShopEvent } from "./controllers/shopAnalytics.js";
import shopEventModel from "./models/shopEventModel.js";
import orderModel from "./models/orderModel.js";
import productModel from "./models/productModel.js";
import userModel from "./models/userModel.js";

const app = express();
const port = Number(process.env.PORT ?? 4000);
const fromBackend = (path) => fileURLToPath(new URL(path, import.meta.url));
let databaseInitialized = false;

const databaseReady = () => databaseInitialized && mongoose.connection.readyState === 1;
app.locals.databaseReady = databaseReady;

const storefrontOrigin = process.env.STOREFRONT_URL ? new URL(process.env.STOREFRONT_URL).origin : null;
app.use(cors((req, done) => {
  const trusted = storefrontOrigin && req.headers.origin === storefrontOrigin;
  done(null, trusted ? { origin: storefrontOrigin, credentials: true } : {});
}));
app.post("/api/webhooks/stripe", express.raw({ type: "application/json" }), stripeWebhook);
app.use("/api/store/catalog.csv", express.json({ limit: "700kb" }));
app.use(express.json());
app.get("/api/payment-methods", (req, res) => res.json({ online: onlinePaymentsEnabled() }));
app.get("/api/delivery/quote", (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const quote = deliveryQuote(req.query.country, req.query.postalCode);
    res.status(quote.message ? 422 : 200).json(quote);
  } catch {
    res.status(503).json({ message: "Delivery estimates are temporarily unavailable." });
  }
});
app.use("/uploads", express.static(uploadDirectory));
app.use("/demo-products", express.static(fromBackend("./demo/images/")));

app.get("/", (req, res) => res.send("API Running"));
app.get("/api/health", (req, res) => {
  const ready = databaseReady();
  res.set("Cache-Control", "no-store").status(ready ? 200 : 503)
    .json({ database: ready ? "connected" : "unavailable" });
});

app.get("/api/product/list", (req, res, next) => {
  if (databaseReady()) return next();
  res.json({ success: true, ...listDemo(demoProducts, req.query), demoPreview: true, currency: storefrontCurrency() });
});

app.post("/api/product/lookup", (req, res, next) => {
  if (databaseReady()) return next();
  const ids = new Set(Array.isArray(req.body.ids) ? req.body.ids.slice(0, 100) : []);
  res.json({ success: true, products: demoProducts.filter((product) => ids.has(product._id)) });
});

app.use("/api", (req, res, next) => {
  if (databaseReady() || ["/user/login", "/user/session", "/user/admin", "/user/admin/session", "/user/admin/logout"].includes(req.path)) return next();
  res.status(503).json({ success: false, message: "The database is temporarily unavailable. Please try again shortly." });
});
app.post("/api/storefront/event", (req, res, next) => recordShopEvent(req, res).catch((error) =>
  next(Object.assign(new Error("Could not record storefront activity."), { status: 500, cause: error }))));
app.use("/api/store", storeManagement);
app.use("/api/user", userRouter);
app.use("/api/product", productRouter);
app.use("/api/cart", cartRouter);
app.use("/api/order", orderRouter);
app.use("/api", (error, req, res, next) => {
  if (res.headersSent) return next(error);
  const message = error.code === "LIMIT_FILE_SIZE" ? "Images must be 10 MB or smaller." : error.message;
  res.status(error.status ?? 400).json({ success: false, message });
});

const adminDist = fromBackend("./admin/dist/");
app.use("/admin", express.static(adminDist));
app.get(["/admin", "/admin/add", "/admin/list", "/admin/orders", "/admin/operations"], (req, res) => {
  res.sendFile("index.html", { root: adminDist });
});

async function initializeDatabase() {
  try {
    await connectDB();
    await Promise.all([orderModel.init(), productModel.init(), userModel.init(), promotionModel.init(), fitReviewModel.init(), stockAlertModel.init(), shopEventModel.init()]);
    if (process.env.SEED_DEMO_CATALOG === "true" && !await productModel.exists({})) {
      const { upsertedCount } = await seedDemoCatalog();
      if (upsertedCount) console.log(`Added ${upsertedCount} demo products`);
    }
    databaseInitialized = true;
  } catch (error) {
    const setupFailure = error.code === 85 || error.code === 86
      ? `Database setup failed (${error.code}): an existing index conflicts with the application schema.`
      : `Database setup failed (${error.code ?? error.name})`;
    console.error(error.cause ? error.message : setupFailure);
    await mongoose.disconnect();
    setTimeout(initializeDatabase, 30000).unref();
  }
}

for (const variable of process.env.ADMIN_ACCOUNTS ? ["JWT_SECRET"] : ["JWT_SECRET", "ADMIN_EMAIL", "ADMIN_PASSWORD"]) {
  if (!process.env[variable]) throw new Error(`Set ${variable} in backend/.env`);
}

app.listen(port, () => console.log(`API and admin listening on http://localhost:${port}`));
initializeDatabase();
setInterval(() => sendDueStockAlerts().catch(() => console.error("Stock alert check failed")), 60000).unref();
