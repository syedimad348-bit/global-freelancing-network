const express = require("express");
const router = express.Router();
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const User = require("../models/User");
const Application = require("../models/Application");
const CvFile = require("../models/CvFile");
const { protect, ownerOnly } = require("../middleware/authMiddleware");

const OWNER_EMAIL = "syedimad348@gmail.com";
const ROOT = path.join(__dirname, "..", "data", "total_users");

function ensureDir() {
  fs.mkdirSync(ROOT, { recursive: true });
}

// All admin routes require a valid access token AND owner email
router.use(protect, ownerOnly);

// GET /api/admin/dashboard - Admin dashboard stats
router.get("/dashboard", ownerOnly, async (req, res) => {
  try {
    // Read user registry
    const jsonlPath = path.join(ROOT, "registry.jsonl");
    let registry = [];
    if (fs.existsSync(jsonlPath)) {
      const data = fs.readFileSync(jsonlPath, "utf8").split("\n").filter(Boolean);
      registry = data.map((line) => JSON.parse(line));
    }

    // Get all users from DB if available
    let dbUsers = [];
    if (mongoose.connection.readyState === 1) {
      dbUsers = await User.find({}, "name email plan createdAt").lean().sort({ createdAt: -1 });
    }

    // Calculate stats
    const totalUsers = dbUsers.length + registry.length;
    const newUsersLast7Days = registry.filter(
      (r) => new Date(r.registeredAt) >= new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    ).length;

    // Sources breakdown
    const sourceBreakdown = {};
    registry.forEach((r) => {
      sourceBreakdown[r.email] = (sourceBreakdown[r.email] || 0) + 1;
    });

    // Daily registrations (last 30 days)
    const dailyRegistrations = {};
    const now = new Date();
    for (let i = 0; i < 30; i++) {
      const date = new Date(now);
      date.setDate(date.getDate() - i);
      const dateKey = date.toISOString().split("T")[0];
      dailyRegistrations[dateKey] = 0;
    }
    registry.forEach((r) => {
      const dateKey = new Date(r.registeredAt).toISOString().split("T")[0];
      if (dailyRegistrations[dateKey] !== undefined) {
        dailyRegistrations[dateKey]++;
      }
    });

    res.json({
      dashboard: {
        totalUsers,
        newUsersLast7Days,
        dailyRegistrations,
        sourceBreakdown: Object.entries(sourceBreakdown).length,
      },
      registry: registry.slice(0, 100),  // Last 100 registrations
      dbUsersCount: dbUsers.length,
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error getting admin dashboard' });
  }
});

// GET /api/admin/users - All user details (enhanced)
// Returns: name, email, provider, registered date, last login, CV uploaded, saved jobs count, status
router.get("/users", async (req, res) => {
  try {
    let users = [];
    if (mongoose.connection.readyState === 1) {
      const rawUsers = await User.find({}, "name email plan createdAt lastLoginAt usage blocked tokenVersion provider savedJobs cvProfile")
        .lean()
        .sort({ createdAt: -1 })
        .limit(1000);

      // Determine CV uploaded for each user
      const cvUserIds = await CvFile.distinct("userId");

      users = rawUsers.map((u) => ({
        id: String(u._id),
        _id: u._id,
        name: u.name,
        email: u.email,
        plan: u.plan || "free",
        provider: u.provider || "local",
        createdAt: u.createdAt,
        lastLoginAt: u.lastLoginAt || null,
        cvUploaded: cvUserIds.includes(String(u._id)) || !!(u.cvProfile?.skills?.length),
        savedJobsCount: (u.savedJobs || []).length,
        blocked: !!u.blocked,
        applies: u.usage?.appliesLeft || 0,
      }));
    }
    res.json({ users, totalUsers: users.length });
  } catch (err) {
    res.status(500).json({ message: 'Server error getting users' });
  }
});

// GET /api/admin/registry - Raw user registration registry
router.get("/registry", async (req, res) => {
  try {
    const jsonlPath = path.join(ROOT, "registry.jsonl");
    let registry = [];
    if (fs.existsSync(jsonlPath)) {
      const data = fs.readFileSync(jsonlPath, "utf8").split("\n").filter(Boolean);
      registry = data.map((line) => JSON.parse(line));
    }
    res.json({ registry });
  } catch (err) {
    res.status(500).json({ message: 'Server error getting registry' });
  }
});

// POST /api/admin/users/block - Bulk block users
// Body: { userIds: [...] } or { ids: [...] }
// Owner can NEVER be blocked — enforced server-side
router.post("/users/block", async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ message: "Database offline" });
    }
    const ids = (req.body?.userIds || req.body?.ids || []).map(String).filter(Boolean);
    if (!ids.length) return res.status(400).json({ message: "userIds required" });

    // Safety: never block the owner — check emails
    const targetUsers = await User.find({ _id: { $in: ids } }).select("_id email").lean();
    const ownerIds = targetUsers.filter((u) => u.email?.toLowerCase() === OWNER_EMAIL).map((u) => String(u._id));
    const blockedIds = ids.filter((id) => !ownerIds.includes(id));

    if (!blockedIds.length) {
      return res.json({ ok: true, blocked: 0, skippedOwner: ownerIds.length });
    }

    await User.updateMany({ _id: { $in: blockedIds } }, { $set: { blocked: true }, $inc: { tokenVersion: 1 } });

    res.json({ ok: true, blocked: blockedIds.length, skippedOwner: ownerIds.length });
  } catch (err) {
    res.status(500).json({ message: 'Bulk block failed', error: err.message });
  }
});

// POST /api/admin/users/unblock - Bulk unblock users
router.post("/users/unblock", async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ message: "Database offline" });
    }
    const ids = (req.body?.userIds || req.body?.ids || []).map(String).filter(Boolean);
    if (!ids.length) return res.status(400).json({ message: "userIds required" });

    await User.updateMany({ _id: { $in: ids } }, { $set: { blocked: false } });
    res.json({ ok: true, unblocked: ids.length });
  } catch (err) {
    res.status(500).json({ message: 'Bulk unblock failed', error: err.message });
  }
});

// POST /api/admin/users/delete - Bulk delete users (+ their applications & CV files)
// Owner can NEVER be deleted — enforced server-side
router.post("/users/delete", async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ message: "Database offline" });
    }
    const ids = (req.body?.userIds || req.body?.ids || []).map(String).filter(Boolean);
    if (!ids.length) return res.status(400).json({ message: "userIds required" });

    // Safety: never delete the owner
    const targetUsers = await User.find({ _id: { $in: ids } }).select("_id email").lean();
    const ownerIds = targetUsers.filter((u) => u.email?.toLowerCase() === OWNER_EMAIL).map((u) => String(u._id));
    const deletableIds = ids.filter((id) => !ownerIds.includes(id));

    if (!deletableIds.length) {
      return res.json({ ok: true, deleted: 0, skippedOwner: ownerIds.length });
    }

    // Delete user's applications and CV files
    await Application.deleteMany({ userId: { $in: deletableIds } });
    await CvFile.deleteMany({ userId: { $in: deletableIds } });
    await User.deleteMany({ _id: { $in: deletableIds } });

    res.json({ ok: true, deleted: deletableIds.length, skippedOwner: ownerIds.length });
  } catch (err) {
    res.status(500).json({ message: 'Bulk delete failed', error: err.message });
  }
});

// POST /api/admin/users/remove-all - Remove ALL users except owner
// Body: { confirm: "REMOVE_ALL" } required for safety
router.post("/users/remove-all", async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ message: "Database offline" });
    }
    if (req.body?.confirm !== "REMOVE_ALL") {
      return res.status(400).json({ message: 'Confirmation "REMOVE_ALL" required' });
    }

    const nonOwnerUsers = await User.find({ email: { $ne: OWNER_EMAIL } }).select("_id").lean();
    const ids = nonOwnerUsers.map((u) => String(u._id));

    if (!ids.length) {
      return res.json({ ok: true, deleted: 0, message: "No non-owner users to remove" });
    }

    // Delete all orphaned data for those users
    await Application.deleteMany({ userId: { $in: ids } });
    await CvFile.deleteMany({ userId: { $in: ids } });
    await User.deleteMany({ _id: { $in: ids }, email: { $ne: OWNER_EMAIL } });

    res.json({ ok: true, deleted: ids.length });
  } catch (err) {
    res.status(500).json({ message: 'Remove all failed', error: err.message });
  }
});

module.exports = router;