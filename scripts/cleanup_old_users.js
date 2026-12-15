#!/usr/bin/env node
// One-time production cleanup script:
// - Deletes ALL non-owner users and their orphaned data (applications, CV files)
// - KEEPS: owner account syedimad348@gmail.com, entire Job catalog (Part 1), owner notifications/leads history
// Usage: node scripts/cleanup_old_users.js
// Requires: MONGO_URL or MONGO_URI env var

const mongoose = require("mongoose");
const User = require("../backend/models/User");
const Application = require("../backend/models/Application");
const CvFile = require("../backend/models/CvFile");

const OWNER_EMAIL = "syedimad348@gmail.com";

async function main() {
  const mongoUri = process.env.MONGO_URL || process.env.MONGO_URI;
  if (!mongoUri) {
    console.error("No MONGO_URL or MONGO_URI set");
    process.exit(1);
  }

  await mongoose.connect(mongoUri);
  console.log("Connected to MongoDB");

  const nonOwnerCount = await User.countDocuments({ email: { $ne: OWNER_EMAIL } });
  console.log(`Found ${nonOwnerCount} non-owner user(s) in DB`);

  if (nonOwnerCount === 0) {
    console.log("No non-owner users to remove. Cleanup complete.");
    await mongoose.disconnect();
    process.exit(0);
  }

  const nonOwnerUsers = await User.find({ email: { $ne: OWNER_EMAIL } }, "_id email").lean();
  const userIds = nonOwnerUsers.map((u) => String(u._id));

  let totalApps = 0;
  let totalCvFiles = 0;
  for (const u of nonOwnerUsers) {
    const apps = await Application.countDocuments({ userId: String(u._id) });
    const cvFiles = await CvFile.countDocuments({ userId: String(u._id) });
    totalApps += apps;
    totalCvFiles += cvFiles;
    console.log(`  ${u.email}: ${apps} applications, ${cvFiles} CV files`);
  }

  console.log("\nSummary of data to remove:");
  console.log(` Users:      ${nonOwnerCount}`);
  console.log(` Applications: ${totalApps}`);
  console.log(` CV files:     ${totalCvFiles}`);

  // Confirmation
  const readline = require("readline").createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const confirmed = await new Promise((resolve) => {
    readline.question(
      `This will PERMANENTLY delete ${nonOwnerCount} user(s) and ${totalApps} application(s) and ${totalCvFiles} CV file(s). Owner account preserved. Continue? [y/N]: `,
      (answer) => {
        resolve(answer.trim().toLowerCase() === "y" || answer.trim().toLowerCase() === "yes");
      }
    );
  });

  if (!confirmed) {
    console.log("Cleanup aborted.");
    await mongoose.disconnect();
    readline.close();
    process.exit(0);
  }

  console.log("\nDeleting orphaned applications...");
  await Application.deleteMany({ userId: { $in: userIds } });
  console.log(` Removed ${totalApps} application(s).`);

  console.log("Deleting orphaned CV files...");
  await CvFile.deleteMany({ userId: { $in: userIds } });
  console.log(` Removed ${totalCvFiles} CV file(s).`);

  console.log("Deleting non-owner users...");
  const deleteResult = await User.deleteMany({ email: { $ne: OWNER_EMAIL } });
  console.log(` Removed ${deleteResult.deletedCount} user(s). Owner account preserved.`);

  await User.updateMany({}, { $set: { tokenVersion: 0 } });
  console.log("Reset tokenVersion for all accounts — stale tokens invalidated.");

  const remainingCount = await User.countDocuments({});
  console.log("\nCleanup complete.");
  console.log(` Remaining users: ${remainingCount}`);
  console.log(` Owner preserved: ${await User.exists({ email: OWNER_EMAIL }) ? "YES" : "NO"}`);

  await mongoose.disconnect();
  process.exit(0);
}

main().catch((err) => {
  console.error("Cleanup script failed:", err);
  process.exit(1);
});
