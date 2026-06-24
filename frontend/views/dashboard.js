/**
 * Dashboard View Controller
 */

import { Storage } from '../storage.js';

export const DashboardView = {
  init() {
    // Setup event listeners if any
    window.addEventListener('xp-gained', () => {
      this.updateStats();
    });
    window.addEventListener('level-up', (e) => {
      alert(`🎉 Level Up! You reached Level ${e.detail.level}! Keep it up!`);
      this.updateStats();
    });
  },

  async show() {
    this.updateStats();
    await this.renderRecentActivities();
    await this.checkDailyGoals();
  },

  hide() {
    // Clean up
  },

  async updateStats() {
    const settings = Storage.getSettings();
    const docs = await Storage.getDocuments();
    const quizzes = await Storage.getQuizzes();
    const logs = await Storage.getActivityLogs();
    
    // Calculate total XP earned from logs (or settings)
    const totalXp = logs.reduce((sum, log) => sum + (log.xpEarned || 0), 0);
    const completedQuizzes = quizzes.filter(q => q.status === 'completed').length;

    // Update profile panel in sidebar
    const xpNeeded = settings.level * 100;
    const xpPercent = Math.min((settings.xp / xpNeeded) * 100, 100);

    const xpBar = document.getElementById('user-xp-bar');
    const xpCurrent = document.getElementById('user-xp-current');
    const xpNext = document.getElementById('user-xp-next');
    const levelLabel = document.getElementById('user-level-label');
    const avatar = document.getElementById('user-avatar');
    
    if (xpBar) xpBar.style.width = `${xpPercent}%`;
    if (xpCurrent) xpCurrent.innerText = `${settings.xp} XP`;
    if (xpNext) xpNext.innerText = `${xpNeeded} XP`;
    if (levelLabel) levelLabel.innerText = `Level ${settings.level}`;
    if (avatar) avatar.innerText = settings.level;

    // Update Header streak
    const streakCount = document.getElementById('streak-count');
    const streakBadge = document.getElementById('streak-badge');
    if (streakCount) streakCount.innerText = settings.streak;
    if (streakBadge) {
      if (settings.streak > 0) {
        streakBadge.classList.add('active');
      } else {
        streakBadge.classList.remove('active');
      }
    }

    // Update Dashboard card stats
    const statsXp = document.getElementById('stats-xp');
    const statsFiles = document.getElementById('stats-files');
    const statsQuizzes = document.getElementById('stats-quizzes');
    const statsStreak = document.getElementById('stats-streak');

    if (statsXp) statsXp.innerText = totalXp;
    if (statsFiles) statsFiles.innerText = docs.length;
    if (statsQuizzes) statsQuizzes.innerText = completedQuizzes;
    if (statsStreak) statsStreak.innerText = `${settings.streak} day${settings.streak === 1 ? '' : 's'}`;
  },

  async renderRecentActivities() {
    const logs = await Storage.getActivityLogs();
    const listEl = document.getElementById('recent-activity-list');
    
    if (!listEl) return;

    // Sort logs by date descending and take top 5
    const recentLogs = [...logs]
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(0, 5);

    if (recentLogs.length === 0) {
      listEl.innerHTML = `
        <div class="no-doc-selected" style="height: auto; padding: 15px 0;">
          <p>No activity logged yet. Start studying to earn XP!</p>
        </div>
      `;
      return;
    }

    listEl.innerHTML = '';

    const iconMap = {
      'upload': 'file-plus',
      'chat': 'messages-square',
      'quiz': 'award',
      'flashcard_review': 'layers',
      'summary': 'file-text'
    };

    const titleMap = {
      'upload': 'Uploaded document',
      'chat': 'Asked study question',
      'quiz': 'Took a quiz',
      'flashcard_review': 'Reviewed flashcards',
      'summary': 'Generated summary'
    };

    recentLogs.forEach(log => {
      const item = document.createElement('div');
      item.className = 'activity-item';
      
      const icon = iconMap[log.type] || 'activity';
      const title = titleMap[log.type] || log.type;
      const details = log.details || '';
      
      const timeStr = this.formatTimeAgo(log.timestamp);

      item.innerHTML = `
        <div style="display: flex; align-items: center;">
          <div class="activity-icon">
            <i data-lucide="${icon}"></i>
          </div>
          <div class="activity-info">
            <div class="activity-title">${title} <span style="font-weight: normal; color: var(--text-secondary);">- ${details}</span></div>
            <div class="activity-time">${timeStr}</div>
          </div>
        </div>
        <div class="activity-xp">+${log.xpEarned} XP</div>
      `;
      
      listEl.appendChild(item);
    });

    // Reinitialize lucide icons for newly added elements
    if (typeof lucide !== 'undefined') {
      lucide.createIcons();
    }
  },

  async checkDailyGoals() {
    const logs = await Storage.getActivityLogs();
    const today = new Date().toISOString().split('T')[0];

    const todayLogs = logs.filter(log => log.timestamp.startsWith(today));

    const goals = {
      upload: todayLogs.some(log => log.type === 'upload'),
      chat: todayLogs.some(log => log.type === 'chat'),
      quiz: todayLogs.some(log => log.type === 'quiz'),
      cards: todayLogs.some(log => log.type === 'flashcard_review')
    };

    this.toggleGoalUI('goal-chk-upload', 'goal-txt-upload', goals.upload);
    this.toggleGoalUI('goal-chk-chat', 'goal-txt-chat', goals.chat);
    this.toggleGoalUI('goal-chk-quiz', 'goal-txt-quiz', goals.quiz);
    this.toggleGoalUI('goal-chk-cards', 'goal-txt-cards', goals.cards);
  },

  toggleGoalUI(chkId, txtId, isCompleted) {
    const chk = document.getElementById(chkId);
    const txt = document.getElementById(txtId);
    
    if (chk && txt) {
      if (isCompleted) {
        chk.classList.add('checked');
        txt.classList.add('checked');
        const icon = chk.querySelector('i');
        if (icon) icon.style.display = 'block';
      } else {
        chk.classList.remove('checked');
        txt.classList.remove('checked');
        const icon = chk.querySelector('i');
        if (icon) icon.style.display = 'none';
      }
    }
  },

  formatTimeAgo(isoString) {
    const now = new Date();
    const date = new Date(isoString);
    const seconds = Math.floor((now - date) / 1000);
    
    if (seconds < 60) return 'just now';
    
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    
    const days = Math.floor(hours / 24);
    if (days === 1) return 'yesterday';
    return `${days}d ago`;
  }
};
