const express = require("express");
const mongoose = require("mongoose");
const { protect, ownerOnly } = require("../middleware/authMiddleware");
const LeadSubmission = require("../models/LeadSubmission");
const { sendOwnerNotificationEmail } = require("../services/alerts");
const AppError = require("../utils/appError");

const router = express.Router();

// ── POST /api/notifications/submit ──────────────────────────────────────
// Public endpoint — any form on the frontend can POST here.
// Validation: name required, email format, phone optional international, message required + length limit, basic rate limiting per IP.
// Stores one LeadSubmission record, emails the owner if SMTP is configured.

// Simple in-memory rate limiter: { [ip]: count, lastReset }
// In production, use Redis. This resets every 60s and allows 5 per IP per window.
const rateLimitMap = {};
function checkRateLimit(ip) {
  const now = Date.now();
  const entry = rateLimitMap[ip];
  if (!entry) {
    rateLimitMap[ip] = { count: 1, resetAt: now + 60000 };
    return { allowed: true, remaining: 4 };
  }
  if (now - entry.resetAt > 60000) {
    entry.count = 1;
    entry.resetAt = now + 60000;
    return { allowed: true, remaining: 4 };
  }
  if (entry.count >= 5) return { allowed: false, remaining: 0, message: "Too many submissions. Please wait a moment." };
  entry.count++;
  return { allowed: true, remaining: 5 - entry.count };
}

// Validate email format
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Validate Pakistani/international phone (optional)
function isValidPhone(phone) {
  if (!phone) return true; // phone is optional
  // Accept E.164 (+...), local with 0 prefix, or bare digits (e.g. US 17866001292)
  const cleaned = phone.replace(/[\s\-\(\)]/g, "");
  if (cleaned.startsWith("+")) {
    return /^\+[1-9]\d{6,14}$/.test(cleaned);
  }
  if (cleaned.startsWith("0")) {
    return /^0\d{9,14}$/.test(cleaned);
  }
  // Bare digits — any country without a + prefix (7-15 digits)
  return /^\d{7,15}$/.test(cleaned);
}

router.post("/submit", async (req, res) => {
  try {
    const { name: rawName, email: rawEmail, phone, message: rawMessage, formType, sourcePage, details, userId, userEmail } = req.body || {};
    const clientIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "";

    // Basic rate limit
    const rate = checkRateLimit(clientIp);
    if (!rate.allowed) {
      return res.status(429).json({ error: rate.message || "Too many submissions. Please wait a moment." });
    }

    // WhatsApp modal only collects a phone number — allow name/email/message to be optional for that form type.
    const isWhatsApp = formType === "whatsapp";
    const name = rawName && String(rawName).trim() ? String(rawName).trim() : isWhatsApp ? "WhatsApp user" : "";
    const email = rawEmail && String(rawEmail).trim() ? String(rawEmail).trim().toLowerCase() : isWhatsApp ? "whatsapp@nomail.local" : "";
    const message = rawMessage && String(rawMessage).trim() ? String(rawMessage).trim() : isWhatsApp ? `WhatsApp access request${details?.toolName ? ` for ${details.toolName}` : ""}` : "";

    // Validate name
    if (!name) {
      return res.status(400).json({ error: "Name is required." });
    }

    // Validate email format
    if (!email || !isValidEmail(email)) {
      return res.status(400).json({ error: "A valid email address is required." });
    }

    // Validate phone (optional but if provided must be valid)
    if (phone && !isValidPhone(phone)) {
      return res.status(400).json({ error: "Please enter a valid phone number with country code (e.g., +923001234567 or +1234567890)." });
    }

    // Validate message
    if (!message) {
      return res.status(400).json({ error: "Message is required." });
    }

    // Validate formType
    const allowedFormTypes = ["contact", "feedback", "callback", "newsletter", "support", "facebook", "whatsapp", "other"];
    if (!formType || !allowedFormTypes.includes(formType)) {
      return res.status(400).json({ error: "Invalid form type." });
    }

    // Build the record
    const submission = new LeadSubmission({
      name,
      email,
      phone: phone ? String(phone).trim() : "",
      message,
      formType,
      sourcePage: sourcePage || "unknown",
      details: details || {},
      userId: userId || "",
      userEmail: userEmail || email,
      ipAddress: String(clientIp).slice(0, 50),
    });

    await submission.save();

    // Try to email the owner if SMTP is configured
    try {
      const mailSent = await sendOwnerNotificationEmail(name, email, phone, message, formType, sourcePage);
      if (mailSent) console.log(`✅ Owner notification email sent for formType=${formType}, source=${sourcePage}`);
    } catch (mailErr) {
      console.warn("Owner notification email failed (non-fatal):", mailErr.message);
    }

    res.status(201).json({
      success: true,
      id: submission._id,
      status: submission.status,
      message: "Your submission was received successfully. We will review it and get back to you soon.",
    });
  } catch (err) {
    console.error("Notification submission error:", err);
    res.status(500).json({ error: "Failed to record your submission. Please try again." });
  }
});

// ── GET /api/notifications/me ─────────────────────────────────────────────
// Authenticated user — list their own notifications (e.g. plan upgrades).

router.get("/me", protect, async (req, res) => {
  try {
    const me = await LeadSubmission.find({ userId: String(req.user.id) })
      .sort({ status: 1, createdAt: -1 })
      .lean();
    const newCount = me.filter((n) => n.status === "new").length;
    res.json({ notifications: me, newCount, total: me.length });
  } catch (err) {
    res.status(500).json({ error: "Failed to load your notifications" });
  }
});

// ── GET /api/notifications ──────────────────────────────────────────────
// ownerOnly — list all submissions with read/archive/delete

router.get("/", protect, ownerOnly, async (req, res) => {
  try {
    const submissions = await LeadSubmission.find()
      .sort({ status: 1, createdAt: -1 })
      .lean();
    res.json({ submissions, total: submissions.length, source: "database" });
  } catch (err) {
    res.status(500).json({ error: "Failed to load submissions" });
  }
});

// ── GET /api/notifications/count ────────────────────────────────────────
// ownerOnly — unread count for badge

router.get("/count", protect, ownerOnly, async (req, res) => {
  try {
    const count = await LeadSubmission.countDocuments({ status: "new" });
    res.json({ newCount: count });
  } catch (err) {
    res.status(500).json({ error: "Failed to load count" });
  }
});

// ── PATCH /api/notifications/:id ────────────────────────────────────────
// ownerOnly — mark as read or archive

router.patch("/:id", protect, ownerOnly, async (req, res) => {
  try {
    const { status } = req.body;
    if (!status || !["new", "read", "archived"].includes(status)) {
      return res.status(400).json({ error: "Invalid status value." });
    }
    const updated = await LeadSubmission.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true, runValidators: true }
    );
    if (!updated) {
      return res.status(404).json({ error: "Submission not found." });
    }
    res.json({ ok: true, submission: updated });
  } catch (err) {
    res.status(500).json({ error: "Failed to update submission status" });
  }
});

// ── DELETE /api/notifications/:id ───────────────────────────────────────
// ownerOnly — delete a submission

router.delete("/:id", protect, ownerOnly, async (req, res) => {
  try {
    const deleted = await LeadSubmission.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: "Submission not found." });
    }
    res.json({ ok: true, message: "Submission deleted" });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete submission" });
  }
});

// ── POST /api/notifications/mark-all-read ───────────────────────────────
// ownerOnly — mark all new submissions as read

router.post("/mark-all-read", protect, ownerOnly, async (req, res) => {
  try {
    await LeadSubmission.updateMany({ status: "new" }, { $set: { status: "read" } });
    res.json({ ok: true, message: "All submissions marked as read." });
  } catch (err) {
    res.status(500).json({ error: "Failed to mark submissions as read." });
  }
});

module.exports = router;
