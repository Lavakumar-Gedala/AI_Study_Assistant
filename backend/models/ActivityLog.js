const mongoose = require('mongoose');

const ActivityLogSchema = new mongoose.Schema({
  type: { type: String, required: true },
  details: { type: String, required: true },
  xpEarned: { type: Number, required: true },
  timestamp: { type: String, required: true }
}, { timestamps: true });

module.exports = mongoose.model('ActivityLog', ActivityLogSchema);
