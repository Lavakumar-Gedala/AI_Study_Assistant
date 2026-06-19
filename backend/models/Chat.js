const mongoose = require('mongoose');

const ChatSchema = new mongoose.Schema({
  docId: { type: String, required: true, unique: true },
  messages: [
    {
      role: { type: String, required: true },
      content: { type: String, required: true },
      timestamp: { type: String, default: '' }
    }
  ]
}, { timestamps: true });

module.exports = mongoose.model('Chat', ChatSchema);
