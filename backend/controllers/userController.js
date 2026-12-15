import userModel from "../models/userModel.js";
import validator from "validator";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { verify } from "otplib";
import { adminCookie, adminCookieOptions } from "../middleware/adminAuth.js";

const createToken = (claims) => jwt.sign(claims, process.env.JWT_SECRET, {
  algorithm: "HS256",
  expiresIn: "1d",
});

const findAdmin = (email) => {
  const accounts = process.env.ADMIN_ACCOUNTS ? JSON.parse(process.env.ADMIN_ACCOUNTS) : null;
  const key = email.trim().toLowerCase();
  if (accounts) return accounts.find((account) => account.email.toLowerCase() === key);
  if (process.env.ADMIN_EMAIL?.toLowerCase() !== key) return undefined;
  return { email: process.env.ADMIN_EMAIL, totpSecret: process.env.ADMIN_TOTP_SECRET };
};

const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (typeof email === "string" && findAdmin(email)) return adminLogin(req, res);
    if (!req.app.locals.databaseReady()) {
      return res.status(503).json({ success: false, message: "Customer sign-in is temporarily unavailable." });
    }
    const user = typeof email === "string" && typeof password === "string"
      ? await userModel.findOne({ email: email.trim() })
      : null;

    if (!user || !await bcrypt.compare(password, user.password)) {
      return res.json({ success: false, message: "Invalid email or password" });
    }

    res.clearCookie(adminCookie, adminCookieOptions);
    res.json({ success: true, token: createToken({ id: user.id, role: "customer", version: user.sessionVersion ?? 0 }) });
  } catch {
    res.status(500).json({ success: false, message: "Could not sign in" });
  }
};

const registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (typeof name !== "string" || !name.trim()) {
      return res.json({ success: false, message: "Enter a name" });
    }
    if (typeof email !== "string" || !validator.isEmail(email.trim())) {
      return res.json({ success: false, message: "Enter a valid email" });
    }
    if (findAdmin(email)) {
      return res.json({ success: false, message: "Sign in with your existing account." });
    }
    if (typeof password !== "string" || password.length < 8 || Buffer.byteLength(password) > 72) {
      return res.json({ success: false, message: "Use at least 8 characters and at most 72 bytes for your password" });
    }

    const user = await userModel.create({
      name: name.trim(),
      email: email.trim(),
      password: await bcrypt.hash(password, 10),
    });
    res.json({ success: true, token: createToken({ id: user.id, role: "customer", version: user.sessionVersion ?? 0 }) });
  } catch (error) {
    if (error.code === 11000) {
      return res.json({ success: false, message: "An account already exists with that email" });
    }
    res.status(500).json({ success: false, message: "Could not create account" });
  }
};

const adminLogin = async (req, res) => {
  const { email, password, code } = req.body;
  if (typeof email !== "string" || typeof password !== "string") {
    return res.json({ success: false, message: "Invalid credentials" });
  }
  try {
    const account = findAdmin(email);
    const matched = account && (process.env.ADMIN_ACCOUNTS
      ? await bcrypt.compare(password, account.passwordHash)
      : password === process.env.ADMIN_PASSWORD);
    if (!matched) return res.json({ success: false, message: "Invalid credentials" });
    const secret = account.totpSecret;
    if (process.env.ADMIN_ACCOUNTS && !secret) {
      return res.status(503).json({ success: false, message: "This admin account needs an authenticator before it can sign in." });
    }
    if (secret) {
      if (typeof code !== "string" || !/^\d{6}$/.test(code) || !(await verify({ secret, token: code })).valid) {
        return res.json({ success: false, requiresCode: true, message: "Enter a valid authenticator code." });
      }
    }
    const token = jwt.sign({ role: "admin", sub: account.email }, process.env.JWT_SECRET, { algorithm: "HS256", expiresIn: "8h" });
    res.cookie(adminCookie, token, { ...adminCookieOptions, maxAge: 8 * 60 * 60 * 1000 });
    res.json({ success: true, role: "admin" });
  } catch {
    res.status(503).json({ success: false, message: "Admin sign-in is currently unavailable." });
  }
};

export { loginUser, registerUser, adminLogin };
