import jwt from "jsonwebtoken";
import { isObjectIdOrHexString } from "mongoose";

import userModel from "../models/userModel.js";

const authUser = async (req, res, next) => {
  try {
    const claims = jwt.verify(req.headers.token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
    if (claims.role === "customer" && isObjectIdOrHexString(claims.id)) {
      const user = await userModel.findById(claims.id).select("sessionVersion");
      if (user && (user.sessionVersion ?? 0) === (claims.version ?? 0)) {
        req.userId = claims.id;
        return next();
      }
    }
  } catch {
    // Every invalid or expired token receives the same response.
  }
  res.status(401).json({ success: false, message: "Please sign in again" });
};

export default authUser;
