const mongoose = require("mongoose");

const leadSubmissionSchema = new mongoose.Schema(
  {
    // Required submission fields
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 160 },
    phone: { type: String, trim: true, default: "", maxlength: 40 },
    message: { type: String, required: true, trim: true, maxlength: 2000 },

    // Metadata
    formType: {
      type: String,
      enum: ["contact", "feedback", "callback", "newsletter", "support", "facebook", "whatsapp", "other"],
      required: true,
      index: true,
    },
    sourcePage: { type: String, trim: true, default: "", maxlength: 160 },
    // Free-form details (varies by form type)
    details: { type: Object, default: {} },
    userId: { type: String, default: "" },
    userEmail: { type: String, default: "" },

    // Lifecycle
    status: { type: String, enum: ["new", "read", "archived"], default: "new" },
    ipAddress: { type: String, default: "" },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

leadSubmissionSchema.index({ status: 1, createdAt: -1 });
leadSubmissionSchema.index({ email: 1 });

module.exports = mongoose.model("LeadSubmission", leadSubmissionSchema);
