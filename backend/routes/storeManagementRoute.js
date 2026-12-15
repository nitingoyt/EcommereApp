import express from "express";
import adminAuth from "../middleware/adminAuth.js";
import { reports, listPromotions, savePromotion, disablePromotion, exportCatalog, importCatalog } from "../controllers/storeManagement.js";

const router = express.Router();
router.use(adminAuth);
const safe = (handler) => async (req, res, next) => {
  try {
    await handler(req, res);
  } catch (error) {
    next(Object.assign(new Error("The store operation could not be completed."), { status: 500, cause: error }));
  }
};

router.get("/reports", safe(reports));
router.get("/promotions", safe(listPromotions));
router.post("/promotions", safe(savePromotion));
router.post("/promotions/disable", safe(disablePromotion));
router.get("/catalog.csv", safe(exportCatalog));
router.post("/catalog.csv", safe(importCatalog));
export default router;
