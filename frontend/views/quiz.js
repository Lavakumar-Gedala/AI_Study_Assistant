/**
 * Quiz View Controller
 */

import { Storage } from '../storage.js';
import { Gemini } from '../gemini.js';

export const QuizView = {
  currentQuiz: null,
  currentQuestionIndex: 0,
  selectedOption: null,
  isAnswered: false,
  userAnswers: [], // index of selected option for each question

  init() {
    const exitBtn = document.getElementById('quiz-player-exit');
    const nextBtn = document.getElementById('quiz-next-btn');
    const resultsLibraryBtn = document.getElementById('quiz-results-library');
    const resultsReviewBtn = document.getElementById('quiz-results-review');

    if (exitBtn) {
      exitBtn.addEventListener('click', () => {
        if (confirm('Are you sure you want to exit the quiz? progress will be lost.')) {
          this.exitToDashboard();
        }
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', () => this.nextQuestion());
    }

    if (resultsLibraryBtn) {
      resultsLibraryBtn.addEventListener('click', () => {
        window.dispatchEvent(new CustomEvent('navigate', { detail: { view: 'library' } }));
      });
    }

    if (resultsReviewBtn) {
      resultsReviewBtn.addEventListener('click', () => this.startAnswerReview());
    }
  },

  async show(docId = null) {
    // If a docId is passed in, directly trigger quiz generation for that document!
    if (docId) {
      const docs = await Storage.getDocuments();
      const doc = docs.find(d => d.id === docId);
      if (doc) {
        await this.generateQuizForDoc(doc);
        return;
      }
    }

    this.showDashboard();
  },

  hide() {
    this.exitToDashboard(false);
  },

  async showDashboard() {
    const dbView = document.getElementById('quiz-dashboard');
    const playerView = document.getElementById('quiz-player');
    const resultsView = document.getElementById('quiz-results');

    if (dbView) dbView.style.display = 'block';
    if (playerView) playerView.style.display = 'none';
    if (resultsView) resultsView.style.display = 'none';

    await this.renderQuizList();
  },

  async renderQuizList() {
    const grid = document.getElementById('quizzes-grid');
    if (!grid) return;

    const quizzes = await Storage.getQuizzes();
    const docs = await Storage.getDocuments();

    grid.innerHTML = '';

    // Render generated quizzes
    if (quizzes.length > 0) {
      quizzes.forEach(quiz => {
        const card = document.createElement('div');
        card.className = 'card file-card';
        card.style.height = 'auto';
        
        const scoreStr = quiz.status === 'completed' ? `${quiz.score}/${quiz.questions.length}` : 'Pending';
        const badgeColor = quiz.status === 'completed' ? 'var(--status-success)' : 'var(--status-warning)';

        card.innerHTML = `
          <div class="file-header" style="margin-bottom: 12px;">
            <div class="file-type-icon" style="background-color:rgba(208, 0, 255, 0.1); color:var(--accent-violet);">
              <i data-lucide="award"></i>
            </div>
            <div class="file-info">
              <div class="file-name" title="${quiz.title}">${quiz.title}</div>
              <div class="file-meta">
                <span>Notes: ${quiz.docName}</span>
              </div>
            </div>
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px;">
            <span style="font-size:0.8rem; color:var(--text-muted);">Score:</span>
            <span style="font-weight:700; color:${badgeColor}; font-size:1.1rem;">${scoreStr}</span>
          </div>
          <div style="display:grid; grid-template-columns: 1fr auto; gap:8px;">
            <button class="btn btn-primary" style="padding: 8px 12px; font-size:0.8rem;" data-action="take">
              ${quiz.status === 'completed' ? 'Retake Quiz' : 'Start Quiz'}
            </button>
            <button class="btn btn-danger" style="padding: 8px 12px; font-size:0.8rem; border:none;" data-action="delete">
              <i data-lucide="trash-2" style="width:14px; height:14px;"></i>
            </button>
          </div>
        `;

        card.querySelector('[data-action="take"]').addEventListener('click', () => this.startQuiz(quiz));
        card.querySelector('[data-action="delete"]').addEventListener('click', async () => {
          if (confirm('Delete this quiz?')) {
            await Storage.deleteQuiz(quiz.id);
            await this.renderQuizList();
          }
        });

        grid.appendChild(card);
      });
    }

    // If there are documents, show option to generate quiz
    if (docs.length > 0) {
      // Header for quick generate section
      const header = document.createElement('div');
      header.className = 'library-actions';
      header.style.gridColumn = '1 / -1';
      header.style.marginTop = '20px';
      header.innerHTML = '<h3>Generate Quiz from Library</h3>';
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
                <span>Generate quiz from text</span>
              </div>
            </div>
          </div>
          <button class="btn btn-secondary" style="width:100%;" data-action="generate">
            <i data-lucide="sparkles"></i> Generate AI Quiz
          </button>
        `;

        card.querySelector('[data-action="generate"]').addEventListener('click', () => this.generateQuizForDoc(doc));
        grid.appendChild(card);
      });
    }

    if (docs.length === 0 && quizzes.length === 0) {
      grid.innerHTML = `
        <div class="no-doc-selected" style="grid-column: 1 / -1;">
          <i data-lucide="award" style="font-size: 2.5rem;"></i>
          <p>No study notes available. Go to the Library and upload a PDF to generate a quiz!</p>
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

  async generateQuizForDoc(doc) {
    // Check Settings for API Key
    const settings = Storage.getSettings();
    if (!settings.apiKey) {
      alert('⚠️ Gemini API Key is missing. Please open Settings and add your API key to generate a quiz.');
      const modal = document.getElementById('settings-modal');
      if (modal) modal.classList.add('active');
      return;
    }

    // Show loading overlay
    const grid = document.getElementById('quizzes-grid');
    if (grid) {
      grid.innerHTML = `
        <div class="full-page-loader" style="grid-column: 1 / -1;">
          <div class="loading-spinner"></div>
          <div class="loading-text">Gemini AI is reading "${doc.name}" and generating challenging multiple-choice questions...</div>
          <div style="font-size:0.75rem; color:var(--text-muted); margin-top:4px;">This takes about 5-10 seconds.</div>
        </div>
      `;
    }

    try {
      const quizData = await Gemini.generateQuiz(doc.name, doc.content);
      const quizId = 'quiz_' + Date.now();
      
      const newQuiz = {
        id: quizId,
        docId: doc.id,
        docName: doc.name,
        title: quizData.title || `${doc.name} Quiz`,
        questions: quizData.questions,
        score: null,
        dateTaken: null,
        status: 'pending'
      };

      await Storage.saveQuiz(newQuiz);
      this.startQuiz(newQuiz);
    } catch (error) {
      console.error(error);
      alert(`Quiz Generation Failed: ${error.message}`);
      this.showDashboard();
    }
  },

  startQuiz(quiz) {
    this.currentQuiz = quiz;
    this.currentQuestionIndex = 0;
    this.selectedOption = null;
    this.isAnswered = false;
    this.userAnswers = [];

    // Toggle views
    document.getElementById('quiz-dashboard').style.display = 'none';
    document.getElementById('quiz-results').style.display = 'none';
    document.getElementById('quiz-player').style.display = 'block';

    const titleEl = document.getElementById('quiz-player-title');
    if (titleEl) titleEl.innerText = quiz.title;

    this.renderQuestion();
  },

  renderQuestion() {
    const questionCard = document.getElementById('quiz-question-card');
    const counter = document.getElementById('quiz-question-counter');
    const nextBtn = document.getElementById('quiz-next-btn');
    const progressFill = document.getElementById('quiz-progress-fill');

    if (!questionCard) return;

    this.isAnswered = false;
    this.selectedOption = null;
    if (nextBtn) nextBtn.style.display = 'none';

    const question = this.currentQuiz.questions[this.currentQuestionIndex];
    const totalQuestions = this.currentQuiz.questions.length;

    // Progress Bar
    const progressPct = ((this.currentQuestionIndex) / totalQuestions) * 100;
    if (progressFill) progressFill.style.width = `${progressPct}%`;
    if (counter) counter.innerText = `Question ${this.currentQuestionIndex + 1} of ${totalQuestions}`;

    // Options UI
    let optionsHtml = '';
    question.options.forEach((option, idx) => {
      optionsHtml += `
        <button class="option-btn" data-index="${idx}" data-option="${option}">
          <span style="font-weight:700; color:var(--accent-cyan); font-family:var(--font-heading); margin-right:8px;">${String.fromCharCode(65 + idx)}.</span>
          ${option}
        </button>
      `;
    });

    questionCard.innerHTML = `
      <div class="question-text">${question.question}</div>
      <div class="options-list">
        ${optionsHtml}
      </div>
      <div id="explanation-container" style="display:none;"></div>
    `;

    // Click handlers for options
    questionCard.querySelectorAll('.option-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (this.isAnswered) return;
        this.selectOption(btn);
      });
    });
  },

  selectOption(button) {
    const index = parseInt(button.getAttribute('data-index'), 10);
    const text = button.getAttribute('data-option');
    this.selectedOption = { index, text };

    // Highlight selected button
    const container = document.getElementById('quiz-question-card');
    container.querySelectorAll('.option-btn').forEach(btn => {
      btn.classList.remove('selected');
    });
    button.classList.add('selected');

    // Enable / Show Next button (auto evaluate immediately on click)
    this.evaluateAnswer();
  },

  evaluateAnswer() {
    this.isAnswered = true;
    this.userAnswers.push(this.selectedOption.text);

    const question = this.currentQuiz.questions[this.currentQuestionIndex];
    const card = document.getElementById('quiz-question-card');
    const options = card.querySelectorAll('.option-btn');
    const nextBtn = document.getElementById('quiz-next-btn');

    // Find correct answer index
    const correctIdx = question.options.indexOf(question.answer);
    
    // Highlight options
    options.forEach(btn => {
      btn.classList.add('disabled');
      const btnText = btn.getAttribute('data-option');
      if (btnText === question.answer) {
        btn.classList.add('correct');
      } else if (btnText === this.selectedOption.text) {
        btn.classList.add('wrong');
      }
    });

    // Show Explanation
    const explanationEl = document.getElementById('explanation-container');
    if (explanationEl) {
      explanationEl.style.display = 'block';
      explanationEl.innerHTML = `
        <div class="explanation-panel">
          <div class="explanation-title">
            ${this.selectedOption.text === question.answer ? '✨ Correct Answer!' : '❌ Incorrect'}
          </div>
          <p>${question.explanation}</p>
        </div>
      `;
    }

    // Set Next button text
    if (nextBtn) {
      nextBtn.style.display = 'block';
      const isLast = this.currentQuestionIndex === this.currentQuiz.questions.length - 1;
      nextBtn.innerText = isLast ? 'Show Results' : 'Next Question';
    }
  },

  nextQuestion() {
    this.currentQuestionIndex++;
    if (this.currentQuestionIndex < this.currentQuiz.questions.length) {
      this.renderQuestion();
    } else {
      this.finishQuiz();
    }
  },

  async finishQuiz() {
    // Calculate Score
    let correctCount = 0;
    this.currentQuiz.questions.forEach((q, idx) => {
      if (this.userAnswers[idx] === q.answer) {
        correctCount++;
      }
    });

    const isPerfect = correctCount === this.currentQuiz.questions.length;
    const scorePercent = Math.round((correctCount / this.currentQuiz.questions.length) * 100);

    // XP calculation: 10 XP for taking, +10 XP for each correct answer. +20 XP Perfect bonus.
    const xpEarned = 10 + (correctCount * 10) + (isPerfect ? 20 : 0);

    // Update Quiz State in database
    this.currentQuiz.score = correctCount;
    this.currentQuiz.dateTaken = new Date().toLocaleDateString();
    this.currentQuiz.status = 'completed';
    this.currentQuiz.userAnswers = this.userAnswers; // Save choices for review
    await Storage.saveQuiz(this.currentQuiz);

    // Logs
    Storage.updateStreak();
    await Storage.addActivityLog('quiz', `${this.currentQuiz.title} (${correctCount}/${this.currentQuiz.questions.length})`, xpEarned);

    // Trigger Achievements check
    // Checked inside show() or when we write achievements module
    
    // Toggle View to Results
    document.getElementById('quiz-player').style.display = 'none';
    document.getElementById('quiz-results').style.display = 'block';

    const finalScore = document.getElementById('quiz-final-score');
    const finalPct = document.getElementById('quiz-final-pct');
    const resTitle = document.getElementById('quiz-results-title');
    const resText = document.getElementById('quiz-results-text');

    if (finalScore) finalScore.innerText = `${correctCount}/${this.currentQuiz.questions.length}`;
    if (finalPct) finalPct.innerText = `${scorePercent}%`;

    // Titles based on score
    if (resTitle && resText) {
      if (scorePercent === 100) {
        resTitle.innerText = '🏆 Perfect Score!';
        resText.innerText = `Outstanding! You have mastered this content. You earned ${xpEarned} XP!`;
        // Confetti!
        if (typeof confetti !== 'undefined') {
          confetti({ particleCount: 150, spread: 80, origin: { y: 0.6 } });
        }
      } else if (scorePercent >= 80) {
        resTitle.innerText = '🌟 Great Job!';
        resText.innerText = `Excellent understanding! Keep it up. You earned ${xpEarned} XP!`;
      } else if (scorePercent >= 50) {
        resTitle.innerText = '👍 Good Effort!';
        resText.innerText = `Nice try! A little more study and you'll ace it. You earned ${xpEarned} XP!`;
      } else {
        resTitle.innerText = '📚 Study More';
        resText.innerText = `Review the notes and try again! Practice makes perfect. You earned ${xpEarned} XP.`;
      }
    }

    // Refresh dashboard stats
    window.dispatchEvent(new CustomEvent('xp-gained'));
  },

  startAnswerReview() {
    this.currentQuestionIndex = 0;
    
    document.getElementById('quiz-results').style.display = 'none';
    document.getElementById('quiz-player').style.display = 'block';

    const exitBtn = document.getElementById('quiz-player-exit');
    if (exitBtn) exitBtn.innerText = 'Close Review';

    this.renderReviewQuestion();
  },

  renderReviewQuestion() {
    const questionCard = document.getElementById('quiz-question-card');
    const counter = document.getElementById('quiz-question-counter');
    const nextBtn = document.getElementById('quiz-next-btn');
    const progressFill = document.getElementById('quiz-progress-fill');

    if (!questionCard) return;

    const question = this.currentQuiz.questions[this.currentQuestionIndex];
    const totalQuestions = this.currentQuiz.questions.length;
    const userAnswer = this.currentQuiz.userAnswers[this.currentQuestionIndex];

    // Progress Bar
    const progressPct = ((this.currentQuestionIndex + 1) / totalQuestions) * 100;
    if (progressFill) progressFill.style.width = `${progressPct}%`;
    if (counter) counter.innerText = `Reviewing Question ${this.currentQuestionIndex + 1} of ${totalQuestions}`;

    // Options UI
    let optionsHtml = '';
    question.options.forEach((option, idx) => {
      let extraClass = 'disabled';
      if (option === question.answer) {
        extraClass += ' correct';
      } else if (option === userAnswer) {
        extraClass += ' wrong';
      }
      
      optionsHtml += `
        <button class="option-btn ${extraClass}">
          <span style="font-weight:700; color:var(--accent-cyan); font-family:var(--font-heading); margin-right:8px;">${String.fromCharCode(65 + idx)}.</span>
          ${option}
        </button>
      `;
    });

    questionCard.innerHTML = `
      <div class="question-text">${question.question}</div>
      <div class="options-list">
        ${optionsHtml}
      </div>
      <div class="explanation-panel">
        <div class="explanation-title">
          ${userAnswer === question.answer ? '✨ You Answered Correctly' : '❌ You Answered Incorrectly'}
        </div>
        <p>${question.explanation}</p>
      </div>
    `;

    // Setup next review button
    if (nextBtn) {
      nextBtn.style.display = 'block';
      const isLast = this.currentQuestionIndex === totalQuestions - 1;
      nextBtn.innerText = isLast ? 'Finish Review' : 'Next Question';
      
      // Detach and attach listener
      const newNextBtn = nextBtn.cloneNode(true);
      nextBtn.parentNode.replaceChild(newNextBtn, nextBtn);
      
      newNextBtn.addEventListener('click', () => {
        if (isLast) {
          this.exitToDashboard();
        } else {
          this.currentQuestionIndex++;
          this.renderReviewQuestion();
        }
      });
    }
  },

  exitToDashboard(refresh = true) {
    const exitBtn = document.getElementById('quiz-player-exit');
    if (exitBtn) exitBtn.innerText = 'Exit Quiz';
    
    if (refresh) this.showDashboard();
  }
};
