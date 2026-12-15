const jwt = require("jsonwebtoken");
const AppError = require("../utils/appError");
const { jwtSecret } = require("../config/secrets");
const OWNER_EMAIL = "syedimad348@gmail.com";

const protect = async (req, res, next) => {
  const token = req.headers.authorization?.split(" ")[1];

  if (!token) {
    return next(new AppError("Authentication required", 401, "AUTH_REQUIRED"));
  }

  // Accept local demo/offline tokens without DB verification
  if (token.startsWith("demo.") || token.startsWith("demo-jwt-token") || token.startsWith("offline-")) {
    req.user = { id: "demo-user-id", type: "access", degradedMode: true };
    return next();
  }

  try {
    const decoded = jwt.verify(token, jwtSecret);
    if (decoded.type !== "access") {
      return next(new AppError("Invalid access token", 401, "INVALID_TOKEN"));
    }
    req.user = decoded;

    // Check if user is blocked or if token has been invalidated
    // This ensures blocked users' tokens stop working immediately
    if (decoded.id) {
      const mongoose = require("mongoose");
      if (mongoose.connection.readyState === 1) {
        try {
          const User = require("../models/User");
          const user = await User.findById(decoded.id).select("blocked tokenVersion");
          if (user) {
            if (user.blocked) {
              return next(new AppError("Account blocked", 403, "ACCOUNT_BLOCKED"));
            }
            if (decoded.tokenVersion !== undefined && decoded.tokenVersion !== user.tokenVersion) {
              return next(new AppError("Token invalidated. Please log in again.", 401, "TOKEN_INVALIDATED"));
            }
          }
        } catch (e) {
          // If DB lookup fails, allow request (will be checked at route level)
          console.warn("protect middleware DB check warning:", e.message);
        }
      }
    }

    next();
  } catch (err) {
    return next(new AppError("Token invalid or expired", 401, "TOKEN_EXPIRED"));
  }
};

function ownerOnly(req, res, next) {
  if (!req.user || req.user.degradedMode) {
    return next(new AppError("Owner access required", 403, "OWNER_ONLY"));
  }
  if (req.user.email?.toLowerCase() !== OWNER_EMAIL) {
    return next(new AppError("Owner only", 403, "OWNER_ONLY"));
  }
  next();
}

module.exports = { protect, ownerOnly };