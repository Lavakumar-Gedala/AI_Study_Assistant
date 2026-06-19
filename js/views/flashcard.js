/**
 * Flashcards View Controller
 */

import { Storage } from '../storage.js';
import { Gemini } from '../gemini.js';

export const FlashcardView = {
  currentDeck: null,
  sessionCards: [], // Queue of cards to review in this session
  reviewedCount: 0,
  totalSessionCards: 0,
  currentCard: null,
  isFlipped: false,

  init() {
    const cardEl = document.getElementById('flashcard');
    const exitBtn = document.getElementById('flashcard-exit');
    
    if (cardEl) {
      cardEl.addEventListener('click', () => this.flipCard());
    }

    if (exitBtn) {
      exitBtn.addEventListener('click', () => {
        if (confirm('Exit flashcard review? Session progress will be lost.')) {
          this.exitToDashboard();
        }
      });
    }

    // Rating buttons
    document.querySelectorAll('#rating-bar button').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation(); // Avoid double flipping
        const rate = btn.getAttribute('data-rate');
        this.submitRating(rate);
      });
    });
  },

  async show(docId = null) {
    if (docId) {
      const docs = await Storage.getDocuments();
      const doc = docs.find(d => d.id === docId);
      if (doc) {
        await this.generateDeckForDoc(doc);
        return;
      }
    }

    this.showDashboard();
  },

  hide() {
    this.exitToDashboard(false);
  },

  async showDashboard() {
    document.getElementById('flashcard-dashboard').style.display = 'block';
    document.getElementById('flashcard-player').style.display = 'none';
    await this.renderDecks();
  },

  async renderDecks() {
    const grid = document.getElementById('flashcards-grid');
    if (!grid) return;

    const decks = await Storage.getFlashcardDecks();
    const docs = await Storage.getDocuments();

    grid.innerHTML = '';

    if (decks.length > 0) {
      decks.forEach(deck => {
        const card = document.createElement('div');
        card.className = 'card file-card';
        card.style.height = 'auto';

        card.innerHTML = `
          <div class="file-header" style="margin-bottom: 12px;">
            <div class="file-type-icon" style="background-color:rgba(0, 240, 255, 0.1); color:var(--accent-cyan);">
              <i data-lucide="layers"></i>
            </div>
            <div class="file-info">
              <div class="file-name" title="${deck.title}">${deck.title}</div>
              <div class="file-meta">
                <span>Notes: ${deck.docName}</span>
              </div>
            </div>
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px; font-size:0.85rem; color:var(--text-secondary);">
            <span>Cards: ${deck.cards.length}</span>
            <span>Created: ${new Date(deck.id.split('_')[1] * 1).toLocaleDateString()}</span>
          </div>
          <div style="display:grid; grid-template-columns: 1fr auto; gap:8px;">
            <button class="btn btn-primary" style="padding: 8px 12px; font-size:0.8rem;" data-action="review">
              Review Deck
            </button>
            <button class="btn btn-danger" style="padding: 8px 12px; font-size:0.8rem; border:none;" data-action="delete">
              <i data-lucide="trash-2" style="width:14px; height:14px;"></i>
            </button>
          </div>
        `;

        card.querySelector('[data-action="review"]').addEventListener('click', () => this.startSession(deck));
        card.querySelector('[data-action="delete"]').addEventListener('click', async () => {
          if (confirm('Delete this flashcard deck?')) {
            await Storage.deleteFlashcardDeck(deck.id);
            await this.renderDecks();
          }
        });

        grid.appendChild(card);
      });
    }

    // Document trigger list
    if (docs.length > 0) {
      const header = document.createElement('div');
      header.className = 'library-actions';
      header.style.gridColumn = '1 / -1';
      header.style.marginTop = '20px';
      header.innerHTML = '<h3>Generate Flashcards from Library</h3>';
      grid.appendChild(header);

      docs.forEach(doc => {
        const card = document.createElement('div');
        card.className = 'card file-card';
        card.style.height = 'auto';

        card.innerHTML = `
          <div class="file-header" style="margin-bottom: 15px;">
            <div class="file-type-icon">
              <i data-lucide="file-text"></i>
            </div>
            <div class="file-info">
              <div class="file-name" title="${doc.name}">${doc.name}</div>
              <div class="file-meta">
                <span>Create digital flashcards</span>
              </div>
            </div>
          </div>
          <button class="btn btn-secondary" style="width:100%;" data-action="generate">
            <i data-lucide="sparkles"></i> Generate AI Flashcards
          </button>
        `;

        card.querySelector('[data-action="generate"]').addEventListener('click', () => this.generateDeckForDoc(doc));
        grid.appendChild(card);
      });
    }

    if (docs.length === 0 && decks.length === 0) {
      grid.innerHTML = `
        <div class="no-doc-selected" style="grid-column: 1 / -1;">
          <i data-lucide="layers" style="font-size: 2.5rem;"></i>
          <p>No study notes available. Go to the Library and upload a PDF to generate flashcards!</p>
          <button class="btn btn-primary" onclick="window.dispatchEvent(new CustomEvent('navigate', { detail: { view: 'library' } }))">
            Go to Library
          </button>
        </div>
      `;
    }

    if (typeof lucide !== 'undefined') {
      lucide.createIcons();
    }
  },

  async generateDeckForDoc(doc) {
    const settings = Storage.getSettings();
    if (!settings.apiKey) {
      alert('⚠️ Gemini API Key is missing. Please open Settings and add your API key to generate flashcards.');
      const modal = document.getElementById('settings-modal');
      if (modal) modal.classList.add('active');
      return;
    }

    const grid = document.getElementById('flashcards-grid');
    if (grid) {
      grid.innerHTML = `
        <div class="full-page-loader" style="grid-column: 1 / -1;">
          <div class="loading-spinner"></div>
          <div class="loading-text">Gemini AI is scanning "${doc.name}" and extracting key concepts to create flashcards...</div>
          <div style="font-size:0.75rem; color:var(--text-muted); margin-top:4px;">This takes about 5-8 seconds.</div>
        </div>
      `;
    }

    try {
      const deckData = await Gemini.generateFlashcards(doc.name, doc.content);
      const deckId = 'deck_' + Date.now();
      
      const cards = deckData.cards.map((card, idx) => ({
        id: `card_${idx}_${Date.now()}`,
        question: card.question,
        answer: card.answer,
        box: 1, // Leitner system box (1 to 5)
        lastReviewed: null,
        nextReview: null
      }));

      const newDeck = {
        id: deckId,
        docId: doc.id,
        docName: doc.name,
        title: deckData.title || `${doc.name} Flashcards`,
        cards: cards
      };

      await Storage.saveFlashcardDeck(newDeck);
      this.startSession(newDeck);
    } catch (error) {
      console.error(error);
      alert(`Flashcards Generation Failed: ${error.message}`);
      this.showDashboard();
    }
  },

  startSession(deck) {
    this.currentDeck = deck;
    this.reviewedCount = 0;
    this.isFlipped = false;

    // Reset card flip styling
    const cardEl = document.getElementById('flashcard');
    if (cardEl) cardEl.classList.remove('flipped');

    // Create session review queue: we sort cards so harder ones (box 1) or due ones appear first
    // In our simplified system, we review all cards in the deck in this session.
    // If a card is rated "Hard", it goes to the end of the session queue to be repeated.
    this.sessionCards = [...deck.cards];
    this.totalSessionCards = this.sessionCards.length;

    document.getElementById('flashcard-dashboard').style.display = 'none';
    document.getElementById('flashcard-player').style.display = 'block';

    const titleEl = document.getElementById('deck-player-title');
    if (titleEl) titleEl.innerText = deck.title;

    this.renderNextCard();
  },

  renderNextCard() {
    if (this.sessionCards.length === 0) {
      this.finishSession();
      return;
    }

    this.isFlipped = false;
    const cardEl = document.getElementById('flashcard');
    if (cardEl) cardEl.classList.remove('flipped');

    // Hide rating controls until flipped
    const ratingBar = document.getElementById('rating-bar');
    if (ratingBar) ratingBar.style.visibility = 'hidden';

    // Get first card in queue
    this.currentCard = this.sessionCards[0];

    // Populate text
    const frontText = document.getElementById('card-front-text');
    const backText = document.getElementById('card-back-text');
    const counter = document.getElementById('flashcard-counter');
    const progressFill = document.getElementById('flashcard-progress-fill');

    if (frontText) frontText.innerText = this.currentCard.question;
    if (backText) backText.innerText = this.currentCard.answer;

    if (counter) {
      const remainingCount = this.sessionCards.length;
      counter.innerText = `${remainingCount} card${remainingCount === 1 ? '' : 's'} remaining in this session`;
    }

    if (progressFill) {
      const progressPct = (this.reviewedCount / Math.max(this.totalSessionCards, 1)) * 100;
      progressFill.style.width = `${progressPct}%`;
    }
  },

  flipCard() {
    this.isFlipped = !this.isFlipped;
    const cardEl = document.getElementById('flashcard');
    if (cardEl) {
      cardEl.classList.toggle('flipped', this.isFlipped);
    }

    // Show rating controls once flipped
    const ratingBar = document.getElementById('rating-bar');
    if (ratingBar) {
      ratingBar.style.visibility = this.isFlipped ? 'visible' : 'hidden';
    }
  },

  async submitRating(rate) {
    // Spaced repetition math
    const originalCard = this.currentDeck.cards.find(c => c.id === this.currentCard.id);
    const today = new Date().toISOString().split('T')[0];

    if (rate === 'easy') {
      // Advance to next box, schedule review far away
      originalCard.box = Math.min(originalCard.box + 1, 5);
      originalCard.lastReviewed = today;
      // schedule next review: Box 2 = 2 days, Box 3 = 4 days, Box 4 = 8 days, Box 5 = 16 days
      const days = Math.pow(2, originalCard.box - 1);
      const nextDate = new Date();
      nextDate.setDate(nextDate.getDate() + days);
      originalCard.nextReview = nextDate.toISOString().split('T')[0];

      // Remove from current session queue
      this.sessionCards.shift();
      this.reviewedCount++;
    } else if (rate === 'good') {
      // Keep box same, schedule medium review
      originalCard.lastReviewed = today;
      const nextDate = new Date();
      nextDate.setDate(nextDate.getDate() + 2); // 2 days
      originalCard.nextReview = nextDate.toISOString().split('T')[0];

      // Remove from current session queue
      this.sessionCards.shift();
      this.reviewedCount++;
    } else if (rate === 'hard') {
      // Revert to Box 1, schedule immediate repeat
      originalCard.box = 1;
      originalCard.lastReviewed = today;
      originalCard.nextReview = today; // review today/tomorrow

      // Leitner detail: put card back at the end of the session queue to review again!
      const failedCard = this.sessionCards.shift();
      this.sessionCards.push(failedCard);
      // We do not increment reviewedCount, so progress percentage doesn't count it yet
    }

    // Save updated deck
    await Storage.saveFlashcardDeck(this.currentDeck);

    // Fade card out/in animation transition
    const wrapper = document.getElementById('flashcard-wrapper');
    if (wrapper) {
      wrapper.style.opacity = '0';
      wrapper.style.transform = 'scale(0.95)';
      
      setTimeout(() => {
        this.renderNextCard();
        wrapper.style.opacity = '1';
        wrapper.style.transform = 'scale(1)';
      }, 300);
    } else {
      this.renderNextCard();
    }
  },

  async finishSession() {
    // XP awarded: 1 XP per review attempt. +15 XP deck completion bonus
    const xpEarned = this.reviewedCount + 15;

    Storage.updateStreak();
    await Storage.addActivityLog('flashcard_review', `${this.currentDeck.title} completed`, xpEarned);

    alert(`🎉 Flashcard Review Complete! Earned ${xpEarned} XP.`);
    window.dispatchEvent(new CustomEvent('xp-gained'));
    this.exitToDashboard();
  },

  exitToDashboard(refresh = true) {
    if (refresh) this.showDashboard();
  }
};
