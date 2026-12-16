import { randomUUID } from "node:crypto";
import validator from "validator";
import userModel from "../models/userModel.js";

export const addressFields = [
  "firstName", "lastName", "email", "street", "city", "state", "zipcode", "country", "phone",
];

export function normalizeAddress(address) {
  if (!address || addressFields.some((key) => typeof address[key] !== "string" || !address[key].trim() ||
      address[key].length > 200)) return null;
  const normalized = Object.fromEntries(addressFields.map((key) => [key, address[key].trim()]));
  if (!validator.isEmail(normalized.email) || !/^[+()\d .-]{7,25}$/.test(normalized.phone) ||
      normalized.phone.replace(/\D/g, "").length < 7) return null;
  return normalized;
}

export async function listAddresses(req, res) {
  const user = await userModel.findById(req.userId).select("addresses");
  res.set("Cache-Control", "no-store").json({ addresses: user?.addresses ?? [] });
}

export function rememberAddress(user, address) {
  const addresses = user.addresses ?? [];
  const existing = addresses.find((saved) => addressFields.every((field) => saved[field] === address[field]));
  return [existing ?? { id: randomUUID(), ...address }, ...addresses.filter((saved) => saved !== existing)].slice(0, 8);
}

export async function removeAddress(req, res) {
  if (typeof req.params.id !== "string" || !validator.isUUID(req.params.id, 4)) {
    return res.status(400).json({ message: "Invalid saved address." });
  }
  const user = await userModel.findOneAndUpdate({ _id: req.userId },
    { $pull: { addresses: { id: req.params.id } } }, { new: true }).select("addresses");
  res.json({ addresses: user?.addresses ?? [] });
}
