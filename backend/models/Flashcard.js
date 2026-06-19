const mongoose = require('mongoose');

const FlashcardSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  docId: { type: String, required: true },
  docName: { type: String, required: true },
  title: { type: String, required: true },
  cards: [
    {
      id: { type: String, required: true },
      question: { type: String, required: true },
      answer: { type: String, required: true },
      difficulty: { type: String, default: null },
      lastReviewed: { type: String, default: null },
      nextReview: { type: String, default: null }
    }
  ]
}, { timestamps: true });

module.exports = mongoose.model('Flashcard', FlashcardSchema);
