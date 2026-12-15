import promotionModel from "../models/promotionModel.js";

export async function calculatePromotion(code, items, session) {
  if (!code) return {};
  if (typeof code !== "string" || !/^[A-Za-z0-9-]{2,24}$/.test(code.trim())) {
    return { error: "Enter a valid offer code." };
  }
  const offer = await promotionModel.findOne({ code: code.trim().toUpperCase(), active: true, expires: { $gt: new Date() } }).session(session);
  if (!offer || (offer.limit && offer.uses >= offer.limit)) return { error: "This offer is unavailable." };
  const eligible = items.filter((item) => !offer.subCategory || item.subCategory === offer.subCategory);
  const count = eligible.reduce((total, item) => total + item.quantity, 0);
  const cents = eligible.reduce((total, item) => total + Math.round(item.price * 100) * item.quantity, 0);
  if (count < offer.minimumItems || cents < offer.minimumCents) return { error: "Your eligible items do not meet this offer's minimum." };
  return { offer, discountCents: Math.min(cents, offer.kind === "percent" ? Math.round(cents * offer.value / 100) : offer.value) };
}
