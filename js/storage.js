/**
 * Storage module using IndexedDB for heavy data (documents, chats, quizzes, flashcards)
 * and localStorage for settings and lightweight metadata (API keys, themes, XP).
 */

const DB_NAME = 'AIStudyAssistantDB';
const DB_VERSION = 1;

let dbInstance = null;

// Initialize IndexedDB
function getDB() {
  if (dbInstance) return Promise.resolve(dbInstance);

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = (event) => {
      console.error('IndexedDB open error:', event.target.error);
      reject(event.target.error);
    };

    request.onsuccess = (event) => {
      dbInstance = event.target.result;
      resolve(dbInstance);
    };

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      
      // Document store: stores uploaded notes/PDFs text
      if (!db.objectStoreNames.contains('documents')) {
        db.createObjectStore('documents', { keyPath: 'id' });
      }
      
      // Chat store: stores chat histories per document
      if (!db.objectStoreNames.contains('chats')) {
        db.createObjectStore('chats', { keyPath: 'docId' });
      }

      // Quiz store: stores generated quizzes and user performance
      if (!db.objectStoreNames.contains('quizzes')) {
        db.createObjectStore('quizzes', { keyPath: 'id' });
      }

      // Flashcards store: stores generated flashcards and review intervals
      if (!db.objectStoreNames.contains('flashcards')) {
        db.createObjectStore('flashcards', { keyPath: 'id' });
      }

      // General store: for logging and analytics
      if (!db.objectStoreNames.contains('logs')) {
        db.createObjectStore('logs', { keyPath: 'id', autoIncrement: true });
      }
    };
  });
}

// Helper: Generic read/write operations
async function getStore(storeName, mode = 'readonly') {
  const db = await getDB();
  const transaction = db.transaction(storeName, mode);
  return transaction.objectStore(storeName);
}

// Helper: API requests to MongoDB backend
async function apiRequest(endpoint, method, data = null) {
  const serverUrl = localStorage.getItem('mongodb_server_url');
  if (!serverUrl) return null;
  try {
    const response = await fetch(`${serverUrl}${endpoint}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: data ? JSON.stringify(data) : null
    });
    if (response.ok) return await response.json();
  } catch (e) {
    console.warn(`MongoDB backend API sync warning on ${method} ${endpoint}:`, e);
  }
  return null;
}

export const Storage = {
  // --- SETTINGS (localStorage) ---
  getSettings() {
    return {
      apiKey: localStorage.getItem('gemini_api_key') || '',
      model: localStorage.getItem('gemini_model') || 'gemini-2.5-flash',
      theme: localStorage.getItem('app_theme') || 'dark',
      xp: parseInt(localStorage.getItem('study_xp') || '0', 10),
      level: parseInt(localStorage.getItem('study_level') || '1', 10),
      streak: parseInt(localStorage.getItem('study_streak') || '0', 10),
      lastActive: localStorage.getItem('study_last_active') || '',
      mongodbServerUrl: localStorage.getItem('mongodb_server_url') || ''
    };
  },

  saveSettings(settings) {
    if (settings.apiKey !== undefined) localStorage.setItem('gemini_api_key', settings.apiKey);
    if (settings.model !== undefined) localStorage.setItem('gemini_model', settings.model);
    if (settings.theme !== undefined) localStorage.setItem('app_theme', settings.theme);
    if (settings.xp !== undefined) localStorage.setItem('study_xp', settings.xp.toString());
    if (settings.level !== undefined) localStorage.setItem('study_level', settings.level.toString());
    if (settings.streak !== undefined) localStorage.setItem('study_streak', settings.streak.toString());
    if (settings.lastActive !== undefined) localStorage.setItem('study_last_active', settings.lastActive);
    if (settings.mongodbServerUrl !== undefined) localStorage.setItem('mongodb_server_url', settings.mongodbServerUrl);

    // Sync to MongoDB backend in background
    apiRequest('/api/settings', 'POST', this.getSettings());
  },

  // --- DOCUMENTS (IndexedDB) ---
  async saveDocument(doc) {
    // doc: { id, name, content, size, uploadDate }
    const store = await getStore('documents', 'readwrite');
    return new Promise((resolve, reject) => {
      const req = store.put(doc);
      req.onsuccess = () => {
        // Sync to MongoDB backend in background
        apiRequest('/api/documents', 'POST', doc);
        resolve(doc);
      };
      req.onerror = () => reject(req.error);
    });
  },

  async getDocuments() {
    const store = await getStore('documents', 'readonly');
    return new Promise((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  },

  async getDocument(id) {
    const store = await getStore('documents', 'readonly');
    return new Promise((resolve, reject) => {
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  },

  async deleteDocument(id) {
    const store = await getStore('documents', 'readwrite');
    // Also clean up chats, quizzes, and flashcards associated with this doc
    await this.deleteChat(id);
    
    return new Promise((resolve, reject) => {
      const req = store.delete(id);
      req.onsuccess = () => {
        // Sync to MongoDB backend in background
        apiRequest(`/api/documents/${id}`, 'DELETE');
        resolve(true);
      };
      req.onerror = () => reject(req.error);
    });
  },

  // --- CHATS (IndexedDB) ---
  async getChat(docId) {
    const store = await getStore('chats', 'readonly');
    return new Promise((resolve, reject) => {
      const req = store.get(docId);
      req.onsuccess = () => resolve(req.result || { docId, messages: [] });
      req.onerror = () => reject(req.error);
    });
  },

  async saveChat(docId, messages) {
    const store = await getStore('chats', 'readwrite');
    return new Promise((resolve, reject) => {
      const req = store.put({ docId, messages });
      req.onsuccess = () => {
        // Sync to MongoDB backend in background
        apiRequest('/api/chats', 'POST', { docId, messages });
        resolve(true);
      };
      req.onerror = () => reject(req.error);
    });
  },

  async deleteChat(docId) {
    const store = await getStore('chats', 'readwrite');
    return new Promise((resolve, reject) => {
      const req = store.delete(docId);
      req.onsuccess = () => {
        // Sync to MongoDB backend in background
        apiRequest(`/api/chats/${docId}`, 'DELETE');
        resolve(true);
      };
      req.onerror = () => reject(req.error);
    });
  },

  // --- QUIZZES (IndexedDB) ---
  async saveQuiz(quiz) {
    // quiz: { id, docId, docName, title, questions: [...], score: null, dateTaken: null, xpEarned: 0, status: 'pending' }
    const store = await getStore('quizzes', 'readwrite');
    return new Promise((resolve, reject) => {
      const req = store.put(quiz);
      req.onsuccess = () => {
        // Sync to MongoDB backend in background
        apiRequest('/api/quizzes', 'POST', quiz);
        resolve(quiz);
      };
      req.onerror = () => reject(req.error);
    });
  },

  async getQuizzes() {
    const store = await getStore('quizzes', 'readonly');
    return new Promise((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  },

  async getQuiz(id) {
    const store = await getStore('quizzes', 'readonly');
    return new Promise((resolve, reject) => {
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  },

  async deleteQuiz(id) {
    const store = await getStore('quizzes', 'readwrite');
    return new Promise((resolve, reject) => {
      const req = store.delete(id);
      req.onsuccess = () => {
        // Sync to MongoDB backend in background
        apiRequest(`/api/quizzes/${id}`, 'DELETE');
        resolve(true);
      };
      req.onerror = () => reject(req.error);
    });
  },

  // --- FLASHCARDS (IndexedDB) ---
  async saveFlashcardDeck(deck) {
    // deck: { id, docId, docName, title, cards: [ { id, question, answer, difficulty, lastReviewed, nextReview } ] }
    const store = await getStore('flashcards', 'readwrite');
    return new Promise((resolve, reject) => {
      const req = store.put(deck);
      req.onsuccess = () => {
        // Sync to MongoDB backend in background
        apiRequest('/api/flashcards', 'POST', deck);
        resolve(deck);
      };
      req.onerror = () => reject(req.error);
    });
  },

  async getFlashcardDecks() {
    const store = await getStore('flashcards', 'readonly');
    return new Promise((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  },

  async getFlashcardDeck(id) {
    const store = await getStore('flashcards', 'readonly');
    return new Promise((resolve, reject) => {
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  },

  async deleteFlashcardDeck(id) {
    const store = await getStore('flashcards', 'readwrite');
    return new Promise((resolve, reject) => {
      const req = store.delete(id);
      req.onsuccess = () => {
        // Sync to MongoDB backend in background
        apiRequest(`/api/flashcards/${id}`, 'DELETE');
        resolve(true);
      };
      req.onerror = () => reject(req.error);
    });
  },

  // --- ACTIVITY LOGS (IndexedDB) ---
  async addActivityLog(type, details, xpEarned) {
    const store = await getStore('logs', 'readwrite');
    const log = {
      type, // 'upload', 'chat', 'quiz', 'flashcard_review'
      details,
      xpEarned,
      timestamp: new Date().toISOString()
    };
    return new Promise((resolve, reject) => {
      const req = store.add(log);
      req.onsuccess = () => {
        // Sync to MongoDB backend in background
        apiRequest('/api/logs', 'POST', log);
        this.addXP(xpEarned);
        resolve(req.result);
      };
      req.onerror = () => reject(req.error);
    });
  },

  async getActivityLogs() {
    const store = await getStore('logs', 'readonly');
    return new Promise((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  },

  // --- XP & STREAK MANAGEMENT ---
  addXP(amount) {
    if (amount <= 0) return;
    const settings = this.getSettings();
    let xp = settings.xp + amount;
    let level = settings.level;

    // Standard RPG XP calculation: XP needed for next level = Level * 100
    while (xp >= level * 100) {
      xp -= level * 100;
      level += 1;
      // Trigger level-up event
      const event = new CustomEvent('level-up', { detail: { level } });
      window.dispatchEvent(event);
    }

    this.saveSettings({ xp, level });
    // Trigger XP change event
    const event = new CustomEvent('xp-gained', { detail: { xp, level, amount } });
    window.dispatchEvent(event);
  },

  updateStreak() {
    const settings = this.getSettings();
    const today = new Date().toISOString().split('T')[0];
    const lastActive = settings.lastActive;

    if (!lastActive) {
      // First activity
      this.saveSettings({ streak: 1, lastActive: today });
      return;
    }

    const lastDate = new Date(lastActive);
    const currentDate = new Date(today);
    const diffTime = Math.abs(currentDate - lastDate);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays === 1) {
      // Streak continues
      const newStreak = settings.streak + 1;
      this.saveSettings({ streak: newStreak, lastActive: today });
    } else if (diffDays > 1) {
      // Streak broken
      this.saveSettings({ streak: 1, lastActive: today });
    }
    // If diffDays is 0 (same day), do nothing to streak, but update active date
    this.saveSettings({ lastActive: today });
  },

  // Clear Database
  async clearAllData() {
    localStorage.clear();
    const db = await getDB();
    dbInstance = null;
    db.close();

    return new Promise((resolve, reject) => {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  },

  // --- MONGODB CLOUD SYNC SERVICES ---
  async checkServerConnection(url) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2000); // 2 second timeout
      const response = await fetch(`${url}/api/status`, { 
        method: 'GET',
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      if (response.ok) {
        const data = await response.json();
        return data.database === 'connected';
      }
    } catch (e) {
      console.warn('Cannot reach backend server:', e);
    }
    return false;
  },

  async uploadToCloud() {
    const serverUrl = localStorage.getItem('mongodb_server_url');
    if (!serverUrl) throw new Error('No sync server configured.');
    
    // Gather all local data
    const settings = this.getSettings();
    const documents = await this.getDocuments();
    
    // For chats, we need to load them for all documents
    const chats = [];
    for (const doc of documents) {
      const chat = await this.getChat(doc.id);
      if (chat && chat.messages && chat.messages.length > 0) {
        chats.push(chat);
      }
    }
    
    const quizzes = await this.getQuizzes();
    const flashcards = await this.getFlashcardDecks();
    const logs = await this.getActivityLogs();
    
    const payload = {
      settings,
      documents,
      chats,
      quizzes,
      flashcards,
      logs
    };
    
    const response = await fetch(`${serverUrl}/api/sync/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    
    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error || 'Failed to upload database to MongoDB.');
    }
    
    return await response.json();
  },

  async downloadFromCloud() {
    const serverUrl = localStorage.getItem('mongodb_server_url');
    if (!serverUrl) throw new Error('No sync server configured.');
    
    const response = await fetch(`${serverUrl}/api/sync/download`, {
      method: 'GET'
    });
    
    if (!response.ok) {
      throw new Error('Failed to download database from MongoDB.');
    }
    
    const data = await response.json();
    
    // Now overwrite local database
    // 1. Settings
    if (data.settings) {
      const settingsToSave = { ...data.settings };
      // Don't overwrite the local server URL itself unless it is different
      if (!settingsToSave.mongodbServerUrl) {
        settingsToSave.mongodbServerUrl = serverUrl;
      }
      this.saveSettings(settingsToSave);
    }
    
    // Clear and restore IndexedDB stores
    const db = await getDB();
    
    // Helper to clear and populate a store
    const restoreStore = (storeName, items) => {
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, 'readwrite');
        const store = transaction.objectStore(storeName);
        
        // Clear existing
        const clearReq = store.clear();
        clearReq.onerror = () => reject(clearReq.error);
        clearReq.onsuccess = () => {
          if (!items || items.length === 0) {
            resolve();
            return;
          }
          
          let count = 0;
          let hasError = false;
          items.forEach(item => {
            const cleanItem = { ...item };
            delete cleanItem._id;
            delete cleanItem.__v;
            delete cleanItem.createdAt;
            delete cleanItem.updatedAt;
            
            const putReq = store.put(cleanItem);
            putReq.onerror = () => {
              if (!hasError) {
                hasError = true;
                reject(putReq.error);
              }
            };
            putReq.onsuccess = () => {
              count++;
              if (count === items.length && !hasError) {
                resolve();
              }
            };
          });
        };
      });
    };
    
    await restoreStore('documents', data.documents);
    await restoreStore('chats', data.chats);
    await restoreStore('quizzes', data.quizzes);
    await restoreStore('flashcards', data.flashcards);
    await restoreStore('logs', data.logs);
    
    return true;
  }
};
