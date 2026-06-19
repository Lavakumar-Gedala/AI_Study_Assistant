require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const Document = require('./models/Document');
const Chat = require('./models/Chat');
const Quiz = require('./models/Quiz');
const Flashcard = require('./models/Flashcard');
const ActivityLog = require('./models/ActivityLog');
const Settings = require('./models/Settings');

const app = express();
const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ai_study_assistant';

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' })); // Support large notes/PDF texts

// Serve static frontend files from parent directory
const path = require('path');
app.use(express.static(path.join(__dirname, '../')));

// Connect to MongoDB
mongoose.connect(MONGODB_URI)
  .then(() => console.log('Successfully connected to MongoDB.'))
  .catch(err => console.error('MongoDB connection error:', err));

// --- API ROUTES ---

// Health & Status Check
app.get('/api/status', (req, res) => {
  const isDbConnected = mongoose.connection.readyState === 1;
  res.json({
    status: 'ok',
    database: isDbConnected ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString()
  });
});

// --- DOCUMENTS ENDPOINTS ---
app.get('/api/documents', async (req, res) => {
  try {
    const docs = await Document.find({}).sort({ updatedAt: -1 });
    res.json(docs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/documents', async (req, res) => {
  try {
    const { id, name, content, size, uploadDate } = req.body;
    if (!id || !name || content === undefined) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    const doc = await Document.findOneAndUpdate(
      { id },
      { id, name, content, size, uploadDate },
      { new: true, upsert: true }
    );
    res.json(doc);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/documents/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await Document.findOneAndDelete({ id });
    // Clean up chats, quizzes, and flashcards associated with this doc
    await Chat.findOneAndDelete({ docId: id });
    await Quiz.deleteMany({ docId: id });
    await Flashcard.deleteMany({ docId: id });
    res.json({ success: true, message: `Deleted document ${id} and related resources` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- CHATS ENDPOINTS ---
app.get('/api/chats/:docId', async (req, res) => {
  try {
    const { docId } = req.params;
    const chat = await Chat.findOne({ docId });
    res.json(chat || { docId, messages: [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/chats', async (req, res) => {
  try {
    const { docId, messages } = req.body;
    if (!docId || !Array.isArray(messages)) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    const chat = await Chat.findOneAndUpdate(
      { docId },
      { docId, messages },
      { new: true, upsert: true }
    );
    res.json(chat);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/chats/:docId', async (req, res) => {
  try {
    const { docId } = req.params;
    await Chat.findOneAndDelete({ docId });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- QUIZZES ENDPOINTS ---
app.get('/api/quizzes', async (req, res) => {
  try {
    const quizzes = await Quiz.find({}).sort({ updatedAt: -1 });
    res.json(quizzes);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/quizzes/:id', async (req, res) => {
  try {
    const quiz = await Quiz.findOne({ id: req.params.id });
    if (!quiz) return res.status(404).json({ error: 'Quiz not found' });
    res.json(quiz);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/quizzes', async (req, res) => {
  try {
    const quizData = req.body;
    if (!quizData.id || !quizData.docId || !quizData.title) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    const quiz = await Quiz.findOneAndUpdate(
      { id: quizData.id },
      quizData,
      { new: true, upsert: true }
    );
    res.json(quiz);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/quizzes/:id', async (req, res) => {
  try {
    await Quiz.findOneAndDelete({ id: req.params.id });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- FLASHCARDS ENDPOINTS ---
app.get('/api/flashcards', async (req, res) => {
  try {
    const decks = await Flashcard.find({}).sort({ updatedAt: -1 });
    res.json(decks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/flashcards/:id', async (req, res) => {
  try {
    const deck = await Flashcard.findOne({ id: req.params.id });
    if (!deck) return res.status(404).json({ error: 'Flashcard deck not found' });
    res.json(deck);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/flashcards', async (req, res) => {
  try {
    const deckData = req.body;
    if (!deckData.id || !deckData.docId || !deckData.title) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    const deck = await Flashcard.findOneAndUpdate(
      { id: deckData.id },
      deckData,
      { new: true, upsert: true }
    );
    res.json(deck);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/flashcards/:id', async (req, res) => {
  try {
    await Flashcard.findOneAndDelete({ id: req.params.id });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- ACTIVITY LOGS ENDPOINTS ---
app.get('/api/logs', async (req, res) => {
  try {
    const logs = await ActivityLog.find({}).sort({ timestamp: -1 });
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/logs', async (req, res) => {
  try {
    const { type, details, xpEarned, timestamp } = req.body;
    const log = new ActivityLog({ type, details, xpEarned, timestamp });
    await log.save();
    res.json(log);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- SETTINGS ENDPOINTS ---
app.get('/api/settings', async (req, res) => {
  try {
    let settings = await Settings.findOne({ userId: 'default' });
    if (!settings) {
      settings = new Settings({ userId: 'default' });
      await settings.save();
    }
    res.json(settings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/settings', async (req, res) => {
  try {
    const settingsData = req.body;
    const settings = await Settings.findOneAndUpdate(
      { userId: 'default' },
      { $set: settingsData },
      { new: true, upsert: true }
    );
    res.json(settings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- GEMINI PROXY ROUTE ---
app.post('/api/gemini/call', async (req, res) => {
  try {
    const { systemPrompt, userPrompt, isJson } = req.body;
    
    // Retrieve settings (specifically API Key and Model) from DB
    const settings = await Settings.findOne({ userId: 'default' });
    if (!settings || !settings.apiKey) {
      return res.status(400).json({ error: 'Gemini API Key is missing. Please open settings and save your key first.' });
    }

    const apiKey = settings.apiKey;
    const model = settings.model || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

    const payload = {
      contents: [
        {
          role: 'user',
          parts: [{ text: userPrompt }]
        }
      ],
      generationConfig: {
        temperature: 0.3
      }
    };

    if (systemPrompt) {
      payload.systemInstruction = {
        parts: [{ text: systemPrompt }]
      };
    }

    if (isJson) {
      payload.generationConfig.responseMimeType = 'application/json';
    }

    // Call Gemini API from backend Node.js
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const errorMessage = errorData.error?.message || `HTTP ${response.status} Error`;
      return res.status(response.status).json({ error: errorMessage });
    }

    const data = await response.json();
    const candidateText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    
    if (!candidateText) {
      return res.status(500).json({ error: 'Empty response received from AI model.' });
    }

    res.json({ result: candidateText });
  } catch (err) {
    console.error('Gemini proxy error:', err);
    res.status(500).json({ error: err.message });
  }
});

// --- BULK SYNC ENDPOINTS ---

// Upload local data to MongoDB (overwrite database)
app.post('/api/sync/upload', async (req, res) => {
  try {
    const { settings, documents, chats, quizzes, flashcards, logs } = req.body;

    // 1. Settings
    if (settings) {
      await Settings.findOneAndUpdate(
        { userId: 'default' },
        { $set: settings },
        { upsert: true }
      );
    }

    // 2. Documents
    await Document.deleteMany({});
    if (Array.isArray(documents) && documents.length > 0) {
      await Document.insertMany(documents);
    }

    // 3. Chats
    await Chat.deleteMany({});
    if (Array.isArray(chats) && chats.length > 0) {
      await Chat.insertMany(chats);
    }

    // 4. Quizzes
    await Quiz.deleteMany({});
    if (Array.isArray(quizzes) && quizzes.length > 0) {
      await Quiz.insertMany(quizzes);
    }

    // 5. Flashcards
    await Flashcard.deleteMany({});
    if (Array.isArray(flashcards) && flashcards.length > 0) {
      await Flashcard.insertMany(flashcards);
    }

    // 6. Logs
    await ActivityLog.deleteMany({});
    if (Array.isArray(logs) && logs.length > 0) {
      await ActivityLog.insertMany(logs);
    }

    res.json({ success: true, message: 'Cloud database successfully overwritten with client data.' });
  } catch (err) {
    console.error('Upload sync error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Download cloud data to client
app.get('/api/sync/download', async (req, res) => {
  try {
    const settings = await Settings.findOne({ userId: 'default' });
    const documents = await Document.find({});
    const chats = await Chat.find({});
    const quizzes = await Quiz.find({});
    const flashcards = await Flashcard.find({});
    const logs = await ActivityLog.find({});

    res.json({
      settings: settings || {},
      documents,
      chats,
      quizzes,
      flashcards,
      logs
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Start Server
app.listen(PORT, () => {
  console.log(`AI Study Assistant server running on port ${PORT}`);
});
