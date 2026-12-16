import Stripe from "stripe";
import mongoose from "mongoose";
import orderModel from "../models/orderModel.js";
import productModel from "../models/productModel.js";
import { dispatchOrderEmail, guestOrderPath } from "./orderAccess.js";
import promotionModel from "../models/promotionModel.js";

export function storefrontCurrency() {
  return process.env.STORE_CURRENCY?.toLowerCase() === "inr" ? "inr" : "usd";
}

export function onlinePaymentsEnabled() {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET && process.env.STOREFRONT_URL);
}

const stripe = () => new Stripe(process.env.STRIPE_SECRET_KEY, { timeout: 8000, maxNetworkRetries: 1 });

export async function createPaymentSession(order) {
  const returnUrl = (payment) => new URL(order.guest ? guestOrderPath(order.id, payment) : "/orders?payment=" + payment,
    process.env.STOREFRONT_URL).href;
  return stripe().checkout.sessions.create({
    mode: "payment",
    adaptive_pricing: { enabled: false },
    customer_email: order.address.email,
    client_reference_id: order.id,
    success_url: returnUrl("return"),
    cancel_url: returnUrl("cancel"),
    line_items: [{
      price_data: {
        currency: order.currency,
        unit_amount: Math.round(order.amount * 100),
        product_data: { name: "NEVER order " + order.id },
      },
      quantity: 1,
    }],
  }, { idempotencyKey: "never-order-" + order.id });
}

export async function openPayment(order) {
  if (order.stripeSessionId) {
    const existing = await stripe().checkout.sessions.retrieve(order.stripeSessionId);
    return existing.status === "open" ? existing.url : null;
  }

  const session = await createPaymentSession(order);
  await orderModel.updateOne({ _id: order.id, paymentMethod: "STRIPE" }, { $set: { stripeSessionId: session.id } });
  return session.status === "open" ? session.url : null;
}

export async function stripeWebhook(req, res) {
  if (!onlinePaymentsEnabled()) return res.sendStatus(503);
  let event;
  try {
    event = stripe().webhooks.constructEvent(req.body, req.headers["stripe-signature"], process.env.STRIPE_WEBHOOK_SECRET);
  } catch {
    return res.sendStatus(400);
  }
  if (!["checkout.session.completed", "checkout.session.async_payment_succeeded",
    "checkout.session.expired", "checkout.session.async_payment_failed"].includes(event.type)) return res.sendStatus(200);

  const payment = event.data.object;
  if (!mongoose.isObjectIdOrHexString(payment.client_reference_id)) return res.sendStatus(200);
  try {
    const paidOrder = await mongoose.connection.transaction(async (session) => {
      const order = await orderModel.findOne({
        _id: payment.client_reference_id, paymentMethod: "STRIPE", status: "Awaiting payment",
        $or: [{ stripeSessionId: payment.id }, { stripeSessionId: { $exists: false } }],
      }).session(session);
      if (!order) return;
      if (payment.amount_total !== Math.round(order.amount * 100) || payment.currency !== order.currency) {
        throw new Error("Payment amount or currency did not match the order");
      }
      if (payment.payment_status === "paid") {
        order.payment = true;
        order.status = "Order Placed";
      } else if (["checkout.session.expired", "checkout.session.async_payment_failed"].includes(event.type)) {
        for (const item of order.items) {
          const stockKey = "stock." + (item.option ?? item.size);
          await productModel.updateOne({ _id: item._id, [stockKey]: { $exists: true } },
            { $inc: { [stockKey]: item.quantity, inventoryVersion: 1 } }, { session });
        }
        if (order.promotionId) {
          await promotionModel.updateOne({ _id: order.promotionId, uses: { $gt: 0 } }, { $inc: { uses: -1 } }, { session });
        }
        order.stockReserved = false;
        order.status = "Cancelled";
      } else return;
      order.stripeSessionId = payment.id;
      await order.save({ session });
      return order.payment ? order : null;
    });
    if (paidOrder) dispatchOrderEmail(paidOrder, "Your NEVER order", "Payment confirmed for order " + paidOrder.id);
    res.sendStatus(200);
  } catch {
    res.sendStatus(503);
  }
}
