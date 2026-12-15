const mongoose = require('mongoose');

const cvFileSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    uploaderEmail: { type: String, required: true },
    uploaderName: { type: String, required: true },
    filename: { type: String, required: true },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    path: { type: String, default: '' },
    data: { type: Buffer },
    uploadedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

cvFileSchema.index({ userId: 1, uploadedAt: -1 });
cvFileSchema.index({ uploaderEmail: 1 });

module.exports = mongoose.model('CvFile', cvFileSchema);
