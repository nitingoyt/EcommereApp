import { requestExchange, resolveExchange } from "../controllers/exchangeController.js";
import express from "express";
import {
  allOrders,
  placeOrder,
  resumePayment,
  onlinePaymentUnavailable,
  updateStatus,
  userOrders,
} from "../controllers/orderController.js";
import adminAuth from "../middleware/adminAuth.js";
import authUser from "../middleware/auth.js";

const orderRouter = express.Router();

// Admin Features
orderRouter.post("/list", adminAuth, allOrders);
orderRouter.post("/exchange/resolve", adminAuth, resolveExchange);
orderRouter.post("/exchange", authUser, async (req, res, next) => {
  try {
    await requestExchange(req, res);
  } catch {
    next(Object.assign(new Error("Could not request the exchange."), { status: 500 }));
  }
});
orderRouter.post("/status", adminAuth, updateStatus);

// Payment Features
orderRouter.post("/place", authUser, placeOrder);
orderRouter.post("/payment-link", authUser, resumePayment);
orderRouter.post("/razorpay", authUser, onlinePaymentUnavailable);

// User Features
orderRouter.post("/userorders", authUser, userOrders);
orderRouter.post("/customer-status", authUser, updateStatus);

export default orderRouter;
