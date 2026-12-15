const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    userName: { type: String, default: "", trim: true, maxlength: 120 },
    userEmail: { type: String, default: "", trim: true, lowercase: true, maxlength: 160 },

    method: {
      type: String,
      enum: ["easypaisa", "jazzcash"],
      required: true,
    },
    plan: {
      type: String,
      enum: ["pro", "premium"],
      default: "pro",
    },
    amountPkr: { type: Number, required: true, default: 1500 },

    // Manual payment reference entered by the user after sending money
    transactionId: { type: String, required: true, trim: true, maxlength: 80 },
    senderPhone: { type: String, default: "", trim: true, maxlength: 40 },
    note: { type: String, default: "", trim: true, maxlength: 500 },

    // Optional screenshot of the payment receipt (stored in-memory buffer)
    screenshotName: { type: String, default: "", trim: true, maxlength: 200 },
    screenshotMime: { type: String, default: "", maxlength: 80 },
    screenshotSize: { type: Number, default: 0 },
    screenshotData: { type: Buffer, default: undefined },

    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      index: true,
    },
    reviewedAt: { type: Date },
    createdAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

paymentSchema.index({ status: 1, createdAt: -1 });
paymentSchema.index({ transactionId: 1 });

module.exports = mongoose.model("Payment", paymentSchema);
