import authUser from "../middleware/auth.js";
import { listFitReviews, writeFitReview, subscribeToStock } from "../controllers/merchandisingController.js";
import express from "express";
import upload from "../middleware/multer.js";
import {
  addProduct,
  catalogColors,
  listProducts,
  lookupProducts,
  listAdminProducts,
  removeProduct,
  singleProduct,
} from "../controllers/productController.js";
import adminAuth from "../middleware/adminAuth.js";

const productRouter = express.Router();
const handle = (fn) => async (req, res, next) => {
  try { await fn(req, res); } catch (error) {
    next(Object.assign(new Error("Could not complete this product action."), { status: 500, cause: error }));
  }
};
productRouter.get("/:productId/fit-reviews", handle(listFitReviews));
productRouter.post("/fit-review", authUser, handle(writeFitReview));
productRouter.post("/stock-alert", authUser, handle(subscribeToStock));

productRouter.post(
  "/add",adminAuth,
  upload.fields([
    { name: "image1", maxCount: 1 },
    { name: "image2", maxCount: 1 },
    { name: "image3", maxCount: 1 },
    { name: "image4", maxCount: 1 },
  ]),
  addProduct
);
productRouter.post("/remove",adminAuth, removeProduct);
productRouter.post("/lookup", lookupProducts);
productRouter.post("/single", singleProduct);
productRouter.get("/manage", adminAuth, listAdminProducts);
productRouter.get("/colors", handle(catalogColors));
productRouter.get("/list", listProducts);

export default productRouter;
