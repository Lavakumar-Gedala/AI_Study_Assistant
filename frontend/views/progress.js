/**
 * Progress & Analytics View Controller
 */

import { Storage } from '../storage.js';

export const ProgressView = {
  xpChart: null,
  quizChart: null,

  init() {
    // Listen for level-up or XP events to refresh progress view if active
    window.addEventListener('xp-gained', () => {
      if (document.getElementById('progress-view').classList.contains('active')) {
        this.show();
      }
    });
  },

  async show() {
    await this.renderCharts();
    await this.checkAchievements();
  },

  hide() {
    // Destroy charts to free memory
    if (this.xpChart) {
      this.xpChart.destroy();
      this.xpChart = null;
    }
    if (this.quizChart) {
      this.quizChart.destroy();
      this.quizChart = null;
    }
  },

  async renderCharts() {
    const logs = await Storage.getActivityLogs();
    const quizzes = await Storage.getQuizzes();
    const settings = Storage.getSettings();

    // Setup Theme colors based on active theme
    const isDark = !document.body.classList.contains('light-theme');
    const accentCyan = isDark ? '#00f0ff' : '#0284c7';
    const accentViolet = isDark ? '#d000ff' : '#7c3aed';
    const gridColor = isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)';
    const textColor = isDark ? '#9ca3af' : '#4b5563';

    // Chart 1: XP Gained Over Last 7 Days
    const canvasXP = document.getElementById('xpHistoryChart');
    if (canvasXP) {
      if (this.xpChart) this.xpChart.destroy();

      // Generate last 7 days labels
      const days = [];
      const xpValues = [];
      
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().split('T')[0];
        
        // Label format (e.g., "Jun 19")
        const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        days.push(label);

        // Sum XP for that day
        const dayXP = logs
          .filter(log => log.timestamp.startsWith(dateStr))
          .reduce((sum, log) => sum + (log.xpEarned || 0), 0);
        xpValues.push(dayXP);
      }

      this.xpChart = new Chart(canvasXP, {
        type: 'line',
        data: {
          labels: days,
          datasets: [{
            label: 'XP Gained',
            data: xpValues,
            borderColor: accentCyan,
            backgroundColor: isDark ? 'rgba(0, 240, 255, 0.1)' : 'rgba(2, 132, 199, 0.1)',
            fill: true,
            tension: 0.3,
            borderWidth: 3,
            pointBackgroundColor: accentCyan,
            pointHoverRadius: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false }
          },
          scales: {
            x: {
              grid: { color: gridColor },
              ticks: { color: textColor }
            },
            y: {
              grid: { color: gridColor },
              ticks: { color: textColor, stepSize: 20 },
              min: 0
            }
          }
        }
      });
    }

    // Chart 2: Quiz Score Performance
    const canvasQuiz = document.getElementById('quizPerformanceChart');
    if (canvasQuiz) {
      if (this.quizChart) this.quizChart.destroy();

      const completedQuizzes = quizzes
        .filter(q => q.status === 'completed')
        .slice(-6); // Last 6 completed quizzes

      const labels = completedQuizzes.map((q, idx) => `Q${idx + 1}: ${q.title.substring(0, 10)}...`);
      const scores = completedQuizzes.map(q => Math.round((q.score / q.questions.length) * 100));

      if (completedQuizzes.length === 0) {
        // Draw empty indicator
        const ctx = canvasQuiz.getContext('2d');
        ctx.clearRect(0, 0, canvasQuiz.width, canvasQuiz.height);
        ctx.fillStyle = textColor;
        ctx.textAlign = 'center';
        ctx.font = '14px Inter';
        ctx.fillText('Complete quizzes to view score history.', canvasQuiz.width / 2, canvasQuiz.height / 2);
      } else {
        this.quizChart = new Chart(canvasQuiz, {
          type: 'bar',
          data: {
            labels: labels,
            datasets: [{
              label: 'Score (%)',
              data: scores,
              backgroundColor: isDark ? 'rgba(208, 0, 255, 0.6)' : 'rgba(124, 58, 237, 0.6)',
              borderColor: accentViolet,
              borderWidth: 1.5,
              borderRadius: 4
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false }
            },
            scales: {
              x: {
                grid: { color: gridColor },
                ticks: { color: textColor }
              },
              y: {
                grid: { color: gridColor },
                ticks: { color: textColor },
                min: 0,
                max: 100
              }
            }
          }
        });
      }
    }
  },

  async checkAchievements() {
    const docs = await Storage.getDocuments();
    const quizzes = await Storage.getQuizzes();
    const logs = await Storage.getActivityLogs();
    const settings = Storage.getSettings();

    const achievements = {
      'achievement-first-upload': docs.length >= 1,
      'achievement-first-chat': logs.some(l => l.type === 'chat'),
      'achievement-first-quiz': quizzes.some(q => q.status === 'completed'),
      'achievement-first-perfect-score': quizzes.some(q => q.status === 'completed' && q.score === q.questions.length),
      'achievement-level-5': settings.level >= 5,
      'achievement-streak-3': settings.streak >= 3
    };

    // Toggle unlocked class in UI
    Object.keys(achievements).forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        if (achievements[id]) {
          el.classList.add('unlocked');
        } else {
          el.classList.remove('unlocked');
        }
      }
    });
  }
};
