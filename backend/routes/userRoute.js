import authUser from "../middleware/auth.js";
import { listAddresses, removeAddress } from "../controllers/addressController.js";
import express from "express";
import { loginUser, registerUser, adminLogin } from "../controllers/userController.js";
import adminAuth, { adminCookie, adminCookieOptions, hasAdminSession } from "../middleware/adminAuth.js";
import { requestPasswordReset, resetPassword } from "../controllers/passwordController.js";
import { rateLimit } from "express-rate-limit";

const userRouter = express.Router();

const loginLimit = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { success: false, message: "Too many attempts. Try again later." },
});
userRouter.post('/register', loginLimit, registerUser)
userRouter.post("/password/forgot", loginLimit, requestPasswordReset);
userRouter.post("/password/reset", loginLimit, resetPassword);
userRouter.post('/login', loginLimit, loginUser)
userRouter.post('/admin', loginLimit, adminLogin)
userRouter.post("/admin/logout", (req, res) => {
  res.clearCookie(adminCookie, adminCookieOptions).json({ success: true });
});
userRouter.get('/admin/session', adminAuth, (req, res) => res.json({ success: true }));
userRouter.get("/session", (req, res) => {
  res.set("Cache-Control", "no-store").json({ admin: hasAdminSession(req) });
});


const addressAction = (handler) => (req, res, next) => handler(req, res).catch(next);
userRouter.get("/addresses", authUser, addressAction(listAddresses));
userRouter.delete("/addresses/:id", authUser, addressAction(removeAddress));

export default userRouter;

