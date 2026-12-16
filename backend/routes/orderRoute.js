import { requestItemReturn, resolveItemReturn } from "../controllers/returnController.js";
import { guestOrderDetails } from "../services/orderAccess.js";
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
const handleReturn = (handler) => (req, res, next) => handler(req, res).catch((error) =>
  next(Object.assign(new Error("Could not complete the return."), { status: 500, cause: error })));

orderRouter.post("/return", authUser, handleReturn(requestItemReturn));
orderRouter.post("/guest/return", handleReturn(requestItemReturn));
orderRouter.post("/return/resolve", adminAuth, handleReturn(resolveItemReturn));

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
orderRouter.post("/guest/place", placeOrder);
orderRouter.post("/guest/status", guestOrderDetails);
orderRouter.post("/guest/payment-link", resumePayment);
orderRouter.post("/payment-link", authUser, resumePayment);
orderRouter.post("/razorpay", authUser, onlinePaymentUnavailable);

// User Features
orderRouter.post("/userorders", authUser, userOrders);
orderRouter.post("/customer-status", authUser, updateStatus);

export default orderRouter;
