const express = require("express");
const mongoose = require("mongoose");
const multer = require("multer");
const router = express.Router();
const Payment = require("../models/Payment");
const User = require("../models/User");
const { protect, ownerOnly } = require("../middleware/authMiddleware");
const asyncHandler = require("../middleware/asyncHandler");
const AppError = require("../utils/appError");
const { createRateLimiter } = require("../middleware/rateLimit");
const { sendOwnerNotificationEmail } = require("../services/alerts");
const LeadSubmission = require("../models/LeadSubmission");

// Payment price: PKR 1,500 (≈ $5) for Pro
const PAYMENT_AMOUNT_PKR = 1500;
const PAYMENT_PLANS = ["pro", "premium"];
const PAYMENT_METHODS = ["easypaisa", "jazzcash"];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype);
    cb(ok ? null : new Error("Only JPG, PNG or WEBP screenshots are allowed"), ok);
  },
});

const paymentRateLimit = createRateLimiter({
  windowMs: 60000,
  max: 10,
  message: "Too many payment submissions. Please wait a moment.",
});

// POST /api/payments/submit — user submits a manual Easypaisa/JazzCash payment
// Fields: method, plan, transactionId, senderPhone (optional), note (optional), screenshot (optional image)
router.post("/submit", protect, paymentRateLimit, upload.single("screenshot"), asyncHandler(async (req, res) => {
  const { method, plan, transactionId, senderPhone, note } = req.body || {};

  const normalizedMethod = String(method || "").toLowerCase();
  if (!PAYMENT_METHODS.includes(normalizedMethod)) {
    throw new AppError("Payment method must be Easypaisa or JazzCash.", 400, "VALIDATION_ERROR");
  }
  const normalizedPlan = PAYMENT_PLANS.includes(String(plan || "").toLowerCase())
    ? String(plan).toLowerCase() : "pro";

  const txnId = String(transactionId || "").trim();
  if (!txnId || txnId.length < 6) {
    throw new AppError("Please enter a valid transaction ID from your payment receipt.", 400, "VALIDATION_ERROR");
  }

  if (mongoose.connection.readyState !== 1) {
    throw new AppError("Payment submission requires database connection.", 503, "DB_REQUIRED");
  }

  // Reject obvious duplicates (same transaction ID submitted twice)
  const duplicate = await Payment.findOne({ transactionId: txnId, status: "pending" }).lean();
  if (duplicate) {
    throw new AppError("This transaction ID has already been submitted and is awaiting review.", 409, "DUPLICATE_TRANSACTION");
  }

  let userName = "";
  let userEmail = req.user?.email || "";
  try {
    const dbUser = await User.findById(req.user.id).select("name email").lean();
    if (dbUser) {
      userName = dbUser.name || "";
      userEmail = dbUser.email || userEmail;
    }
  } catch (_e) { /* fall back to token identity */ }

  const payment = await Payment.create({
    userId: String(req.user.id),
    userName,
    userEmail,
    method: normalizedMethod,
    plan: normalizedPlan,
    amountPkr: PAYMENT_AMOUNT_PKR,
    transactionId: txnId,
    senderPhone: String(senderPhone || "").trim().slice(0, 40),
    note: String(note || "").trim().slice(0, 500),
    screenshotName: req.file ? req.file.originalname : "",
    screenshotMime: req.file ? req.file.mimetype : "",
    screenshotSize: req.file ? req.file.size : 0,
    screenshotData: req.file ? req.file.buffer : undefined,
    status: "pending",
  });

  res.status(201).json({
    ok: true,
    payment: {
      _id: payment._id,
      method: payment.method,
      plan: payment.plan,
      amountPkr: payment.amountPkr,
      transactionId: payment.transactionId,
      status: payment.status,
      createdAt: payment.createdAt,
    },
    message: "Payment submitted. The owner will verify your transaction ID and activate your plan.",
  });
}));

// GET /api/payments — owner-only list of all payment submissions
router.get("/", protect, ownerOnly, asyncHandler(async (_req, res) => {
  if (mongoose.connection.readyState !== 1) {
    return res.json({ payments: [], total: 0 });
  }
  const payments = await Payment.find({}).sort({ createdAt: -1 }).limit(200).lean();
  const shaped = payments.map((p) => ({
    ...p,
    screenshotData: undefined,
    screenshotUrl: p.screenshotName ? `/api/payments/${p._id}/screenshot` : "",
  }));
  res.json({ payments: shaped, total: shaped.length });
}));

// GET /api/payments/mine — current user's own submissions
router.get("/mine", protect, asyncHandler(async (req, res) => {
  if (mongoose.connection.readyState !== 1) {
    return res.json({ payments: [], total: 0 });
  }
  const payments = await Payment.find({ userId: String(req.user.id) }).sort({ createdAt: -1 }).limit(50).lean();
  const shaped = payments.map((p) => ({ ...p, screenshotData: undefined, screenshotUrl: "" }));
  res.json({ payments: shaped, total: shaped.length });
}));

// GET /api/payments/:id/screenshot — owner-only screenshot download
router.get("/:id/screenshot", protect, ownerOnly, asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError("Payment not found", 404, "NOT_FOUND");
  }
  const payment = await Payment.findById(id).lean();
  if (!payment || !payment.screenshotData) {
    throw new AppError("No screenshot for this payment", 404, "NOT_FOUND");
  }
  res.setHeader("Content-Type", payment.screenshotMime || "image/png");
  res.setHeader("Content-Disposition", `inline; filename="${payment.screenshotName || "receipt.png"}"`);
  res.send(payment.screenshotData);
}));

// PATCH /api/payments/:id — owner approves/rejects a payment
router.patch("/:id", protect, ownerOnly, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body || {};
  if (!["approved", "rejected", "pending"].includes(status)) {
    throw new AppError("Status must be approved, rejected or pending.", 400, "VALIDATION_ERROR");
  }
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError("Payment not found", 404, "NOT_FOUND");
  }
  const payment = await Payment.findByIdAndUpdate(
    id,
    { status, reviewedAt: new Date() },
    { new: true }
  ).lean();
  if (!payment) {
    throw new AppError("Payment not found", 404, "NOT_FOUND");
  }

  // When approved, upgrade the user's plan on their account record(s).
  if (status === "approved") {
    const upgraded = [];
    try {
      // 1) Upgrade the account that submitted the payment (payment.userId).
      const byId = await User.findById(payment.userId);
      if (byId) {
        byId.plan = payment.plan;
        await byId.save();
        upgraded.push({ _id: String(byId._id), email: byId.email, name: byId.name });
      }
      // 2) Also upgrade any account whose email matches the payment's userEmail
      //    (covers users who paid while logged into a different ObjectId).
      if (payment.userEmail && String(payment.userEmail).trim()) {
        const normEmail = String(payment.userEmail).toLowerCase().trim();
        const byEmail = await User.findOne({
          email: normEmail,
          _id: { $nin: upgraded.map((u) => String(u._id)) },
        });
        if (byEmail) {
          byEmail.plan = payment.plan;
          await byEmail.save();
          upgraded.push({ _id: String(byEmail._id), email: byEmail.email, name: byEmail.name });
        }
      }
    } catch (_e) {
      // Non-fatal: payment still marked approved even if plan sync failed.
    }

    // Notify each upgraded user via email (if SMTP configured) and create an in-app
    // notification record so they can see the plan change on their dashboard.
    for (const u of upgraded) {
      try {
        const transporter = (await import("nodemailer")).default;
        const t = transporter.createTransport({
          host: process.env.SMTP_HOST,
          port: Number(process.env.SMTP_PORT || 587),
          secure: false,
          auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
        });
        if (t) {
          await t.sendMail({
            from: process.env.SMTP_FROM || process.env.SMTP_USER,
            to: u.email,
            subject: "Your Pro plan is now active",
            html: `<h2>Hi ${u.name || "there"}</h2><p>Your payment was approved and your plan has been upgraded to <strong>${payment.plan}</strong>. Log in to your dashboard to enjoy Pro features.</p>`,
          });
        }
      } catch (_e) {
        // Email is non-fatal; the plan upgrade already succeeded.
      }
      try {
        await LeadSubmission.create({
          name: u.name || "Account",
          email: u.email,
          phone: "",
          message: `Your account plan has been upgraded to ${payment.plan}. Transaction: ${payment.transactionId || "—"}.`,
          formType: "payment_approved",
          sourcePage: "admin payment approval",
          userId: u._id,
          userEmail: u.email,
          status: "new",
        });
      } catch (_e) {
        // Non-fatal.
      }
    }
  }

  const { screenshotData, ...safe } = payment;
  res.json({ ok: true, payment: { ...safe, screenshotUrl: safe.screenshotName ? `/api/payments/${safe._id}/screenshot` : "" } });
}));

module.exports = router;
