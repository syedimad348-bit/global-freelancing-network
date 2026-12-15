const LeadSubmission = require("../models/LeadSubmission");

async function recordLeadSubmission({
  name = "",
  email = "",
  phone = "",
  message = "",
  formType = "other",
  sourcePage = "unknown",
  details = {},
  userId = "",
  userEmail = "",
  ipAddress = "",
}) {
  const submission = new LeadSubmission({
    name,
    email,
    phone,
    message,
    formType,
    sourcePage,
    details,
    userId,
    userEmail,
    ipAddress,
  });
  await submission.save();

  // Email owner if SMTP is configured (non-fatal)
  try {
    const { sendOwnerNotificationEmail } = require("./alerts");
    await sendOwnerNotificationEmail(name, email, phone, message, formType, sourcePage);
  } catch (_e) {
    // mail failure is non-fatal
  }
}

module.exports = { recordLeadSubmission };
