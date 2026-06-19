const mongoose = require('mongoose');

const QuizSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  docId: { type: String, required: true },
  docName: { type: String, required: true },
  title: { type: String, required: true },
  questions: [
    {
      id: { type: String, default: '' },
      question: { type: String, required: true },
      options: [{ type: String }],
      answer: { type: String, required: true },
      answerIndex: { type: Number, default: null },
      explanation: { type: String },
      userAnswer: { type: Number, default: null }
    }
  ],
  score: { type: Number, default: null },
  dateTaken: { type: String, default: null },
  xpEarned: { type: Number, default: 0 },
  status: { type: String, default: 'pending' }
}, { timestamps: true });

module.exports = mongoose.model('Quiz', QuizSchema);
