import jwt from "jsonwebtoken";

export const adminCookie = "never_admin_session";
export const adminCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict",
  path: "/api",
};

export function hasAdminSession(req) {
  try {
    const cookie = req.headers.cookie?.split(";").map((part) => part.trim())
      .find((part) => part.startsWith(adminCookie + "="));
    const token = cookie?.slice(adminCookie.length + 1);
    const claims = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
    const accounts = process.env.ADMIN_ACCOUNTS;
    const registered = accounts
      ? JSON.parse(accounts).some((account) => account.email === claims.sub)
      : Boolean(claims.sub && claims.sub === process.env.ADMIN_EMAIL);
    return claims.role === "admin" && registered;
  } catch {
    return false;
  }
}

export default function adminAuth(req, res, next) {
  if (hasAdminSession(req)) return next();
  res.status(401).json({ success: false, message: "Please sign in as an administrator" });
}
