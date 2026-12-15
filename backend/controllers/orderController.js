import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { sendEmail } from "../services/email.js";
import { getOption } from "../services/variants.js";
import promotionModel from "../models/promotionModel.js";
import { calculatePromotion } from "../services/promotions.js";
import { createPaymentSession, openPayment, onlinePaymentsEnabled, storefrontCurrency } from "../services/onlinePayments.js";
import validator from "validator";
import orderModel, { orderStatuses } from "../models/orderModel.js";
import productModel from "../models/productModel.js";
import userModel from "../models/userModel.js";

const deliveryFeeCents = 3500;
const addressFields = [
  "firstName", "lastName", "email", "street", "city", "state", "zipcode", "country", "phone",
];

class CheckoutError extends Error {}

const placeOrder = async (req, res) => {
  const { items, address, checkoutId, expectedTotalCents, promoCode, quoteOnly, paymentMethod = "COD" } = req.body;
  const userId = req.userId;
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
  if (!address || addressFields.some((key) => typeof address[key] !== "string" || !address[key].trim())
      || !validator.isEmail(address.email.trim())) {
    return res.json({ success: false, message: "Enter a complete delivery address and valid email" });
  }

  if (!Number.isSafeInteger(expectedTotalCents) || expectedTotalCents < 0) {
    return res.json({ success: false, message: "Review your order total before placing the order" });
  }
  if (addressFields.some((key) => address[key].length > 200) ||
      !/^[+()\d .-]{7,25}$/.test(address.phone.trim()) || address.phone.replace(/\D/g, "").length < 7) {
    return res.json({ success: false, message: "Check the delivery address and phone number" });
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

  const orderReference = { userId, checkoutId };
  const paymentOrderId = paymentMethod === "STRIPE"
    ? createHash("sha256").update(userId + "|" + checkoutId).digest("hex").slice(0, 24)
    : undefined;

  try {
    const checkout = (paymentSession) => mongoose.connection.transaction(async (session) => {
      const user = await userModel.findById(userId).session(session);
      if (!user) throw new CheckoutError("Your account could not be found");

      if (!quoteOnly) {
        const existing = await orderModel.findOne(orderReference).session(session);
        if (existing) {
          if (existing.paymentMethod !== paymentMethod) throw new CheckoutError("This checkout already uses a different payment method.");
          return { orderId: existing.id, cartData: user.cartData, pendingOrder: existing.status === "Awaiting payment" ? existing : null };
        }
      }

      const products = await productModel.find({ _id: { $in: items.map((item) => item._id) } }).session(session);
      const byId = new Map(products.map((product) => [product.id, product]));
      const country = address.country.trim().toLowerCase();
      const rates = process.env.SHIPPING_RATES;
      const shipping = rates
        ? Object.entries(JSON.parse(rates)).find(([name]) => name.toLowerCase() === country)?.[1]
        : deliveryFeeCents;
      if (!Number.isSafeInteger(shipping) || shipping < 0) throw new CheckoutError("Delivery is unavailable for this country");
      let total = shipping;
      const cartData = structuredClone(user.cartData ?? {});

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
      if (quoteOnly === true || total !== expectedTotalCents) return { quote: total, discountCents };

      const deliveryAddress = Object.fromEntries(addressFields.map((key) => [key, address[key].trim()]));
      if (paymentMethod === "STRIPE" && !paymentSession) {
        return { preparePayment: { id: paymentOrderId, amount: total / 100, currency, address: deliveryAddress } };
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

      const order = new orderModel({
        _id: paymentOrderId,
        stockReserved: true,
        userId,
        checkoutId,
        items: orderItems,
        amount: total / 100,
        currency,
        address: deliveryAddress,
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
      await userModel.updateOne({ _id: userId }, { $set: { cartData } }, { session });
      return { orderId: order.id, cartData, receiptAmount: paymentMethod === "COD" ? order.amount : undefined,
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
      return res.status(quoteOnly === true ? 200 : 409).json({ success: quoteOnly === true, quote: result.quote, discountCents: result.discountCents, message: "Review the updated total before confirming." });
    }
    const { receiptAmount, pendingOrder, ...response } = result;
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
    if (receiptAmount !== undefined) {
      void sendEmail(address.email.trim(), "Your NEVER order", "Order " + result.orderId +
        " was placed. Cash on delivery total: " + currency.toUpperCase() + " " + receiptAmount.toFixed(2))
        .catch(() => console.error("Order receipt email could not be sent"));
    }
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
    const order = await orderModel.findOne({ _id: req.body.orderId, userId: req.userId, status: "Awaiting payment", paymentMethod: "STRIPE" });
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
    res.json({ success: true, orders });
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
  const { payment, trackingNumber } = userId ? {} : req.body;
  if (userId && !["Cancelled", "Return requested"].includes(status)) {
    return res.json({ success: false, message: "Choose cancellation or return." });
  }
  if (!mongoose.isObjectIdOrHexString(orderId) ||
      (status !== undefined && !orderStatuses.includes(status)) ||
      (payment !== undefined && typeof payment !== "boolean") ||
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
      order.status = next;
      if (payment !== undefined) order.payment = payment;
      if (trackingNumber !== undefined) order.trackingNumber = trackingNumber.trim();
      await order.save({ session });
      return order;
    });
    res.json({ success: true, order: updated, status: updated.status });
  } catch (error) {
    if (error instanceof CheckoutError) return res.json({ success: false, message: error.message });
    res.status(500).json({ success: false, message: "Could not update the order" });
  }
};

export { placeOrder, resumePayment, onlinePaymentUnavailable, userOrders, updateStatus, allOrders };
