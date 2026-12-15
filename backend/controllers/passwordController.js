import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcrypt";
import validator from "validator";
import userModel from "../models/userModel.js";
import { emailConfigured, sendEmail } from "../services/email.js";

const hashToken = (value) => createHash("sha256").update(value).digest("hex");
const message = "If an account exists for that email, a reset link will be sent.";

export async function requestPasswordReset(req, res) {
  if (!emailConfigured() || !process.env.STOREFRONT_URL) {
    return res.status(503).json({ success: false, message: "Password reset email is currently unavailable." });
  }
  const { email } = req.body;
  if (typeof email !== "string" || !validator.isEmail(email.trim())) {
    return res.status(400).json({ success: false, message: "Enter a valid email." });
  }
  const token = randomBytes(32).toString("hex");
  const address = email.trim();
  try {
    const url = new URL("/reset-password", process.env.STOREFRONT_URL);
    url.hash = token;
    const result = await userModel.updateOne({ email: address }, {
      $set: { resetHash: hashToken(token), resetExpires: new Date(Date.now() + 30 * 60_000) },
    });
    if (result.matchedCount) {
      void sendEmail(address, "Reset your NEVER password", "Use this link within 30 minutes: " + url.href)
        .catch(() => console.error("Password reset email could not be sent"));
    }
    res.json({ success: true, message });
  } catch {
    res.status(503).json({ success: false, message: "Password reset is currently unavailable." });
  }
}

export async function resetPassword(req, res) {
  const { token, password } = req.body;
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token) ||
      typeof password !== "string" || password.length < 8 || Buffer.byteLength(password) > 72) {
    return res.status(400).json({ success: false, message: "Use a valid reset link and a password of 8 to 72 bytes." });
  }
  try {
    const result = await userModel.updateOne(
      { resetHash: hashToken(token), resetExpires: { $gt: new Date() } },
      { $set: { password: await bcrypt.hash(password, 10) }, $unset: { resetHash: 1, resetExpires: 1 }, $inc: { sessionVersion: 1 } },
    );
    if (!result.matchedCount) return res.status(400).json({ success: false, message: "This reset link is invalid or expired." });
    res.json({ success: true, message: "Password updated. Sign in with your new password." });
  } catch {
    res.status(503).json({ success: false, message: "Password reset is currently unavailable." });
  }
}
