import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { allocateDiscount } from "../services/orderAmounts.js";
import { deliveryQuote } from "../services/delivery.js";
import { normalizeAddress, rememberAddress } from "./addressController.js";
import { customerOrder, dispatchOrderEmail, guestCheckoutOwner, guestOrderPath, guestOrderQuery, trackingUrl } from "../services/orderAccess.js";
import { getOption } from "../services/variants.js";
import promotionModel from "../models/promotionModel.js";
import { calculatePromotion } from "../services/promotions.js";
import { createPaymentSession, openPayment, onlinePaymentsEnabled, storefrontCurrency } from "../services/onlinePayments.js";
import validator from "validator";
import orderModel, { orderStatuses } from "../models/orderModel.js";
import productModel from "../models/productModel.js";
import userModel from "../models/userModel.js";

class CheckoutError extends Error {}

const placeOrder = async (req, res) => {
  const { items, checkoutId, expectedTotalCents, promoCode, quoteOnly, paymentMethod = "COD", guestKey, saveAddress } = req.body;
  const guest = !req.userId;
  const currency = storefrontCurrency();

  if (!["COD", "STRIPE"].includes(paymentMethod) || (paymentMethod === "STRIPE" && !onlinePaymentsEnabled())) {
    return res.status(503).json({ success: false, message: "This payment method is unavailable." });
  }

  if (!Array.isArray(items) || items.length === 0) {
    return res.json({ success: false, message: "Your cart is empty" });
  }
  if (typeof checkoutId !== "string" || !validator.isUUID(checkoutId, 4)) {
    return res.json({ success: false, message: "Invalid checkout reference" });
  }
  const address = normalizeAddress(req.body.address);
  if (!address) return res.json({ success: false, message: "Enter a complete delivery address, valid email and phone number." });
  if (guest && (typeof guestKey !== "string" || !validator.isUUID(guestKey, 4))) {
    return res.status(400).json({ message: "Could not start guest checkout. Refresh and try again." });
  }
  if (!Number.isSafeInteger(expectedTotalCents) || expectedTotalCents < 0) {
    return res.json({ success: false, message: "Review your order total before placing the order" });
  }
  const lines = new Set();
  for (const item of items) {
    if (!item || !mongoose.isObjectIdOrHexString(item._id)
        || typeof item.size !== "string" || !/^[A-Za-z0-9_-]+$/.test(item.size)
        || !Number.isSafeInteger(item.quantity) || item.quantity < 1) {
      return res.json({ success: false, message: "Check the products, sizes, and quantities in your cart" });
    }
    const key = JSON.stringify([item._id.toLowerCase(), item.size]);
    if (lines.has(key)) {
      return res.json({ success: false, message: "Combine matching products and sizes before checking out" });
    }
    lines.add(key);
  }

  const userId = guest ? guestCheckoutOwner(checkoutId, guestKey) : req.userId;
  const orderReference = { userId, checkoutId };
  const paymentOrderId = paymentMethod === "STRIPE"
    ? createHash("sha256").update(userId + "|" + checkoutId).digest("hex").slice(0, 24)
    : undefined;

  try {
    const checkout = (paymentSession) => mongoose.connection.transaction(async (session) => {
      const user = guest ? null : await userModel.findById(userId).select("+addresses").session(session);
      if (!guest && !user) throw new CheckoutError("Your account could not be found");

      if (!quoteOnly) {
        const existing = await orderModel.findOne(orderReference).session(session);
        if (existing) {
          if (existing.paymentMethod !== paymentMethod) throw new CheckoutError("This checkout already uses a different payment method.");
          return { orderId: existing.id, cartData: user?.cartData, pendingOrder: existing.status === "Awaiting payment" ? existing : null };
        }
      }

      const products = await productModel.find({ _id: { $in: items.map((item) => item._id) } }).session(session);
      const byId = new Map(products.map((product) => [product.id, product]));
      const delivery = deliveryQuote(address.country, address.zipcode);
      if (delivery.message) throw new CheckoutError(delivery.message);
      let total = delivery.feeCents;
      const cartData = structuredClone(user?.cartData ?? {});

      const orderItems = items.map(({ _id, size, quantity }) => {
        const product = byId.get(_id.toLowerCase());
        const variant = getOption(product, size);
        if (!variant) throw new CheckoutError("A product or size is no longer available");
        if ((product.stock?.get(size) ?? 0) < quantity) {
          throw new CheckoutError(product.name + " in size " + size + " has insufficient stock");
        }

        const priceCents = Math.round(product.price * 100);
        total += priceCents * quantity;
        if (priceCents < 0 || !Number.isSafeInteger(total)) {
          throw new CheckoutError("An item has an invalid price or quantity");
        }

        const sizes = cartData[product.id];
        if (sizes && Object.hasOwn(sizes, size)) {
          const remaining = sizes[size] - quantity;
          if (remaining > 0) sizes[size] = remaining;
          else delete sizes[size];
          if (!Object.keys(sizes).length) delete cartData[product.id];
        }

        return { _id: product.id, name: product.name, image: variant.color && product.image[variant.imageIndex] ? [product.image[variant.imageIndex]] : product.image, price: priceCents / 100, size: variant.size, option: size, sku: variant.sku, color: variant.color, subCategory: product.subCategory, quantity };
      });

      const { offer, discountCents = 0, error } = await calculatePromotion(promoCode, orderItems, session);
      if (error) throw new CheckoutError(error);
      total -= discountCents;
      const minimum = currency === "inr" ? 100 : 50;
      if (paymentMethod === "STRIPE" && total < minimum) throw new CheckoutError("The total is below the minimum for online payment.");
      if (quoteOnly === true || total !== expectedTotalCents) return { quote: total, discountCents, delivery };

      if (paymentMethod === "STRIPE" && !paymentSession) {
        return { preparePayment: { id: paymentOrderId, amount: total / 100, currency, address, guest } };
      }
      if (offer) {
        const claimed = await promotionModel.updateOne({ _id: offer.id, uses: offer.uses }, { $inc: { uses: 1 } }, { session });
        if (!claimed.modifiedCount) throw new CheckoutError("This offer changed. Review your updated order.");
      }
      for (const { _id, option, quantity } of orderItems) {
        const key = "stock." + option;
        const result = await productModel.updateOne(
          { _id, [key]: { $gte: quantity } },
          { $inc: { [key]: -quantity, inventoryVersion: 1 } },
          { session },
        );
        if (!result.modifiedCount) throw new CheckoutError("Stock changed. Review your cart and try again.");
      }

      const itemDiscounts = allocateDiscount(orderItems, discountCents, (item) =>
        !offer?.subCategory || item.subCategory === offer.subCategory);
      const order = new orderModel({
        _id: paymentOrderId,
        stockReserved: true,
        guest,
        userId,
        checkoutId,
        items: orderItems.map((item, index) => ({ ...item, discountCents: itemDiscounts[index] })),
        amount: total / 100,
        currency,
        address,
        delivery,
        paymentMethod,
        stripeSessionId: paymentSession?.id,
        status: paymentMethod === "STRIPE" ? "Awaiting payment" : "Order Placed",
        promotionId: offer?.id,
        promotionCode: offer?.code,
        discountCents,
        payment: false,
        date: Date.now(),
      });
      await order.save({ session });
      if (user) {
        const changes = { cartData };
        if (saveAddress === true) changes.addresses = rememberAddress(user, address);
        await userModel.updateOne({ _id: userId }, { $set: changes }, { session });
      }
      return { orderId: order.id, cartData, receiptOrder: paymentMethod === "COD" ? order : null,
        pendingOrder: paymentMethod === "STRIPE" ? order : null };
    });

    let result = await checkout();
    let paymentSession;
    if (result.preparePayment) {
      // Keep the hosted URL private until the second transaction commits the order and stock.
      try {
        paymentSession = await createPaymentSession(result.preparePayment);
        if (paymentSession.status !== "open" || !paymentSession.url ||
            paymentSession.amount_total !== expectedTotalCents || paymentSession.currency !== currency) {
          throw new Error("Stripe did not return the expected open Checkout Session");
        }
      } catch {
        return res.status(503).json({ success: false, paymentSetupFailed: true,
          message: "Online payment could not start. Try again or choose cash on delivery." });
      }
      result = await checkout(paymentSession);
    }
    if (result.quote !== undefined) {
      return res.status(quoteOnly === true ? 200 : 409).json({ success: quoteOnly === true, quote: result.quote, discountCents: result.discountCents, delivery: result.delivery, message: "Review the updated total before confirming." });
    }
    const { receiptOrder, pendingOrder, ...response } = result;
    if (guest) response.guestPath = guestOrderPath(result.orderId);
    if (pendingOrder) {
      if (paymentSession?.id === pendingOrder.stripeSessionId && paymentSession?.url) {
        return res.json({ success: true, ...response, paymentUrl: paymentSession.url });
      }
      let paymentUrl;
      try {
        paymentUrl = await openPayment(pendingOrder);
      } catch {
        return res.json({ success: true, ...response, paymentPending: true });
      }
      return res.json({ success: true, ...response, paymentUrl });
    }
    if (receiptOrder) dispatchOrderEmail(receiptOrder, "Your NEVER order",
      "Order " + receiptOrder.id + " was placed. Cash on delivery total: " + currency.toUpperCase() + " " + receiptOrder.amount.toFixed(2));
    res.json({ success: true, message: "Order placed", ...response });
  } catch (error) {
    if (error instanceof CheckoutError) return res.json({ success: false, message: error.message });
    res.status(500).json({ success: false, message: "Could not place the order. Please try again." });
  }
};

const resumePayment = async (req, res) => {
  if (!onlinePaymentsEnabled()) return res.status(503).json({ success: false, message: "Online payment is unavailable." });
  if (!mongoose.isObjectIdOrHexString(req.body.orderId)) return res.status(400).json({ success: false, message: "Invalid order." });
  try {
    const owner = req.userId ? { _id: req.body.orderId, userId: req.userId } : guestOrderQuery(req.body.orderId, req.body.accessToken);
    const order = owner && await orderModel.findOne({ ...owner, status: "Awaiting payment", paymentMethod: "STRIPE" });
    if (!order) return res.status(404).json({ success: false, message: "This order is no longer awaiting payment." });
    const paymentUrl = await openPayment(order);
    if (!paymentUrl) return res.status(409).json({ success: false, message: "This payment session has closed. Refresh your orders." });
    res.json({ success: true, paymentUrl });
  } catch {
    res.status(503).json({ success: false, message: "Unable to open payment. Try again." });
  }
};

const onlinePaymentUnavailable = (req, res) => {
  res.status(501).json({ success: false, message: "Cash on delivery is the available payment method" });
};

const allOrders = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const orders = await orderModel.find({}).sort({ date: -1, _id: -1 }).skip((page - 1) * 25).limit(26);
    res.json({ success: true, orders: orders.slice(0, 25), transitions, hasNext: orders.length > 25 });
  } catch {
    res.status(500).json({ success: false, message: "Could not load orders" });
  }
};

const userOrders = async (req, res) => {
  try {
    const orders = await orderModel.find({ userId: req.userId }).sort({ date: -1 });
    res.json({ success: true, orders: orders.map(customerOrder) });
  } catch {
    res.status(500).json({ success: false, message: "Could not load your orders" });
  }
};

const transitions = {
  "Order Placed": ["Packing", "Cancelled"],
  Packing: ["Shipped", "Cancelled"],
  Shipped: ["Out for delivery"],
  "Out for delivery": ["Delivered"],
  Delivered: ["Return requested"],
  "Return requested": ["Returned", "Delivered"],
};

const updateStatus = async (req, res) => {
  const { orderId, status } = req.body;
  const { userId } = req;
  const { payment, trackingNumber, trackingLink } = userId ? {} : req.body;
  if (userId && !["Cancelled", "Return requested"].includes(status)) {
    return res.json({ success: false, message: "Choose cancellation or return." });
  }
  if (!mongoose.isObjectIdOrHexString(orderId) ||
      (status !== undefined && !orderStatuses.includes(status)) ||
      (payment !== undefined && typeof payment !== "boolean") ||
      (trackingLink !== undefined && trackingLink !== "" && !trackingUrl(trackingLink)) ||
      (trackingNumber !== undefined && (typeof trackingNumber !== "string" || trackingNumber.length > 100))) {
    return res.json({ success: false, message: "Invalid order update" });
  }
  try {
    const updated = await mongoose.connection.transaction(async (session) => {
      const order = await orderModel.findOne(userId ? { _id: orderId, userId } : { _id: orderId }).session(session);
      if (!order) throw new CheckoutError("Order could not be found");
      if (order.paymentMethod === "STRIPE" && (payment !== undefined || status === "Cancelled")) {
        throw new CheckoutError("Online payments and cancellations must be reconciled through the payment provider.");
      }
      if (status === "Return requested" && order.exchanges.some((row) => row.status !== "Declined")) {
        throw new CheckoutError("Contact support about returns for an order with an exchange.");
      }
      if (["Return requested", "Returned"].includes(status) &&
          order.returns.some((entry) => entry.status !== "Declined")) {
        throw new CheckoutError("Manage this order's individual item returns instead.");
      }
      const next = status ?? order.status;
      if (next !== order.status && !transitions[order.status]?.includes(next)) {
        throw new CheckoutError("That status change is unavailable");
      }
      if (next !== order.status && ["Cancelled", "Returned"].includes(next) && order.stockReserved) {
        for (const item of order.items) {
          await productModel.updateOne({ _id: item._id, ["stock." + (item.option ?? item.size)]: { $exists: true } }, {
            $inc: { ["stock." + (item.option ?? item.size)]: item.quantity, inventoryVersion: 1 },
          }, { session });
        }
        if (next === "Cancelled" && order.promotionId) {
          await promotionModel.updateOne({ _id: order.promotionId, uses: { $gt: 0 } }, { $inc: { uses: -1 } }, { session });
        }
        order.stockReserved = false;
      }
      const notify = next !== order.status && ["Shipped", "Out for delivery", "Delivered"].includes(next);
      order.status = next;
      if (payment !== undefined) order.payment = payment;
      if (trackingNumber !== undefined) order.trackingNumber = trackingNumber.trim();
      if (trackingLink !== undefined) order.trackingLink = trackingUrl(trackingLink) ?? "";
      await order.save({ session });
      return { order, notify };
    });
    if (updated.notify) dispatchOrderEmail(updated.order, "NEVER order " + updated.order.status.toLowerCase(),
      "Order " + updated.order.id + " · " + updated.order.status);
    res.json({ success: true, order: userId ? customerOrder(updated.order) : updated.order, status: updated.order.status });
  } catch (error) {
    if (error instanceof CheckoutError) return res.json({ success: false, message: error.message });
    res.status(500).json({ success: false, message: "Could not update the order" });
  }
};

export { placeOrder, resumePayment, onlinePaymentUnavailable, userOrders, updateStatus, allOrders };
