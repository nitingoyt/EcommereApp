import { createHmac, timingSafeEqual } from "node:crypto";
import { isObjectIdOrHexString } from "mongoose";
import orderModel from "../models/orderModel.js";
import { sendEmail } from "./email.js";

function accessDigest(purpose, value) {
  return createHmac("sha256", process.env.JWT_SECRET).update(purpose + ":" + value).digest("hex");
}

export function guestCheckoutOwner(checkoutId, guestKey) {
  return "guest:" + accessDigest("checkout", checkoutId + ":" + guestKey);
}

export function guestOrderToken(id) {
  return accessDigest("order", id);
}

export function guestOrderPath(id, payment = "") {
  return "/guest-order" + (payment ? "?payment=" + payment : "") + "#" + id + "." + guestOrderToken(id);
}

export function guestOrderQuery(orderId, accessToken) {
  if (typeof orderId !== "string" || !isObjectIdOrHexString(orderId) || typeof accessToken !== "string" ||
      !/^[a-f0-9]{64}$/.test(accessToken)) return null;
  return timingSafeEqual(Buffer.from(accessToken, "hex"), Buffer.from(guestOrderToken(orderId), "hex"))
    ? { _id: orderId, guest: true } : null;
}

export function trackingUrl(value) {
  if (typeof value !== "string" || value.length > 500) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function customerOrder(order) {
  const { _id, items, status, payment, paymentMethod, date, currency, amount, trackingNumber, trackingLink,
    delivery, returns, exchanges } = order;
  return { _id, items, status, payment, paymentMethod, date, currency, amount, trackingNumber, trackingLink,
    delivery, returns: returns?.map(({ id, line, quantity, status, refund }) =>
      ({ id, line, quantity, status, refundedCents: refund?.amountCents })), exchanges };
}

export function dispatchOrderEmail(order, subject, message) {
  const origin = process.env.STOREFRONT_URL;
  const path = order.guest ? guestOrderPath(order.id) : "/orders";
  const link = origin ? "\nView your order: " + new URL(path, origin).href : "";
  const tracking = order.trackingLink ? "\nTrack your shipment: " + order.trackingLink : "";
  void sendEmail(order.address.email, subject, message + link + tracking)
    .catch(() => console.error("Order email could not be sent"));
}

export async function guestOrderDetails(req, res, next) {
  try {
    const query = guestOrderQuery(req.body.orderId, req.body.accessToken);
    const order = query && await orderModel.findOne(query);
    if (!order) return res.status(404).json({ message: "This order link is unavailable." });
    res.set("Cache-Control", "no-store").json({ order: customerOrder(order) });
  } catch (error) {
    next(error);
  }
}
