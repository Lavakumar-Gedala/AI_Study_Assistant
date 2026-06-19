const mongoose = require('mongoose');

const DocumentSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  content: { type: String, required: true },
  size: { type: String, required: true },
  uploadDate: { type: String, required: true }
}, { timestamps: true });

module.exports = mongoose.model('Document', DocumentSchema);
