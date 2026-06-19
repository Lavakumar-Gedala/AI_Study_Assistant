/**
 * Main Application Router & Shell Controller
 */

import { Storage } from './js/storage.js';
import { DashboardView } from './js/views/dashboard.js';
import { LibraryView } from './js/views/library.js';
import { ChatView } from './js/views/chat.js';
import { SummarizerView } from './js/views/summarizer.js';
import { QuizView } from './js/views/quiz.js';
import { FlashcardView } from './js/views/flashcard.js';
import { ProgressView } from './js/views/progress.js';

const views = {
  dashboard: DashboardView,
  library: LibraryView,
  chat: ChatView,
  summary: SummarizerView,
  quiz: QuizView,
  flashcard: FlashcardView,
  progress: ProgressView
};

const viewTitles = {
  dashboard: 'Study Dashboard',
  library: 'Study Library',
  chat: 'Ask Notes (Chat)',
  summary: 'Document Summary',
  quiz: 'AI Quizzes',
  flashcard: 'Flashcard Decks',
  progress: 'Study Progress'
};

let activeViewName = 'dashboard';

function initApp() {
  // Initialize Storage Streak
  Storage.updateStreak();

  // Apply Theme on Load
  const settings = Storage.getSettings();
  applyTheme(settings.theme);

  // Check MongoDB connection on startup
  if (settings.mongodbServerUrl) {
    Storage.checkServerConnection(settings.mongodbServerUrl).then(isConnected => {
      console.log('MongoDB server connection on startup:', isConnected ? 'CONNECTED' : 'DISCONNECTED');
    });
  }

  // Initialize View Controllers
  Object.values(views).forEach(view => {
    if (view && typeof view.init === 'function') {
      view.init();
    }
  });

  // Setup Sidebar Navigation Listeners
  document.querySelectorAll('#sidebar .nav-links .nav-item').forEach(item => {
    item.addEventListener('click', () => {
      const viewName = item.getAttribute('data-view');
      navigateTo(viewName);
    });
  });

  // Global custom navigation listener
  window.addEventListener('navigate', (e) => {
    const { view, docId } = e.detail;
    navigateTo(view, docId);
  });

  // Mobile Sidebar Toggle
  const sidebarToggle = document.getElementById('sidebar-toggle');
  const sidebar = document.getElementById('sidebar');
  if (sidebarToggle && sidebar) {
    sidebarToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      sidebar.classList.toggle('active');
    });

    // Close mobile sidebar when clicking outside
    document.addEventListener('click', (e) => {
      if (sidebar.classList.contains('active') && !sidebar.contains(e.target) && e.target !== sidebarToggle) {
        sidebar.classList.remove('active');
      }
    });
  }

  // Theme Toggle Button
  const themeToggleBtn = document.getElementById('theme-toggle');
  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', () => {
      const currentSettings = Storage.getSettings();
      const newTheme = currentSettings.theme === 'dark' ? 'light' : 'dark';
      
      Storage.saveSettings({ theme: newTheme });
      applyTheme(newTheme);
      
      // Refresh Progress charts if visible (to update colors)
      if (activeViewName === 'progress') {
        ProgressView.renderCharts();
      }
    });
  }

  // Settings Modal Controls
  setupSettingsModal();

  // Load default view
  navigateTo('dashboard');
}

function navigateTo(viewName, param = null) {
  if (!views[viewName]) return;

  // Call hide on current view
  if (views[activeViewName] && typeof views[activeViewName].hide === 'function') {
    views[activeViewName].hide();
  }

  // Update Nav links Active State in Sidebar
  document.querySelectorAll('#sidebar .nav-links .nav-item').forEach(item => {
    if (item.getAttribute('data-view') === viewName) {
      item.classList.add('active');
    } else {
      item.classList.remove('active');
    }
  });

  // Update View active states in DOM
  document.querySelectorAll('.view-container').forEach(container => {
    container.classList.remove('active');
  });

  const targetContainerId = `${viewName}-view`;
  const targetContainer = document.getElementById(targetContainerId);
  if (targetContainer) {
    targetContainer.classList.add('active');
  }

  // Update Title in Header
  const titleEl = document.getElementById('current-view-title');
  if (titleEl) {
    titleEl.innerText = viewTitles[viewName] || 'AI Study Assistant';
  }

  // Call show on target view
  activeViewName = viewName;
  views[viewName].show(param);

  // Close mobile sidebar if open
  const sidebar = document.getElementById('sidebar');
  if (sidebar && sidebar.classList.contains('active')) {
    sidebar.classList.remove('active');
  }

  // Force scroll to top of view
  if (targetContainer) targetContainer.scrollTop = 0;
}

function applyTheme(theme) {
  const themeToggleBtn = document.getElementById('theme-toggle');
  
  if (theme === 'light') {
    document.body.classList.add('light-theme');
    if (themeToggleBtn) {
      themeToggleBtn.innerHTML = '<i data-lucide="sun"></i>';
    }
  } else {
    document.body.classList.remove('light-theme');
    if (themeToggleBtn) {
      themeToggleBtn.innerHTML = '<i data-lucide="moon"></i>';
    }
  }
  
  if (typeof lucide !== 'undefined') {
    lucide.createIcons();
  }
}

function setupSettingsModal() {
  const modal = document.getElementById('settings-modal');
  const btn = document.getElementById('settings-btn');
  const closeBtn = document.getElementById('settings-close');
  const cancelBtn = document.getElementById('settings-cancel-btn');
  const saveBtn = document.getElementById('settings-save-btn');
  const toggleKeyBtn = document.getElementById('toggle-api-visibility');
  const clearDataBtn = document.getElementById('clear-all-data-btn');

  const apiKeyInput = document.getElementById('settings-api-key');
  const modelSelect = document.getElementById('settings-model-select');
  const mongodbUrlInput = document.getElementById('settings-mongodb-url');

  const uploadBtn = document.getElementById('sync-upload-btn');
  const downloadBtn = document.getElementById('sync-download-btn');

  if (!modal) return;

  // Connection Indicator Helpers
  const updateConnectionIndicator = (status, text) => {
    const indicator = document.getElementById('mongodb-connection-status');
    const actionButtons = document.getElementById('settings-mongodb-actions');
    if (!indicator) return;
    
    indicator.className = 'connection-status';
    if (status === 'checking') {
      indicator.classList.add('status-checking');
    } else if (status === 'connected') {
      indicator.classList.add('status-connected');
      if (actionButtons) actionButtons.style.display = 'flex';
    } else {
      indicator.classList.add('status-disconnected');
      if (actionButtons) actionButtons.style.display = 'none';
    }
    indicator.innerText = text;
  };

  const checkDbConnection = async (url) => {
    if (!url) {
      updateConnectionIndicator('disconnected', 'Offline Mode');
      return;
    }
    const isConnected = await Storage.checkServerConnection(url);
    if (isConnected) {
      updateConnectionIndicator('connected', 'Connected');
    } else {
      updateConnectionIndicator('disconnected', 'No Server');
    }
  };

  let connectionTimeout;
  if (mongodbUrlInput) {
    mongodbUrlInput.addEventListener('input', () => {
      clearTimeout(connectionTimeout);
      const url = mongodbUrlInput.value.trim();
      updateConnectionIndicator('checking', 'Checking...');
      connectionTimeout = setTimeout(() => {
        checkDbConnection(url);
      }, 600);
    });
  }

  // Open modal
  const openModal = () => {
    const settings = Storage.getSettings();
    if (apiKeyInput) apiKeyInput.value = settings.apiKey;
    if (modelSelect) modelSelect.value = settings.model;
    if (mongodbUrlInput) {
      mongodbUrlInput.value = settings.mongodbServerUrl;
      checkDbConnection(settings.mongodbServerUrl);
    }
    modal.classList.add('active');
  };

  if (btn) btn.addEventListener('click', openModal);

  // Close modal
  const closeModal = () => modal.classList.remove('active');
  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeModal);

  // Save Settings
  if (saveBtn) {
    saveBtn.addEventListener('click', () => {
      const apiKey = apiKeyInput ? apiKeyInput.value.trim() : '';
      const model = modelSelect ? modelSelect.value : 'gemini-2.5-flash';
      const mongodbServerUrl = mongodbUrlInput ? mongodbUrlInput.value.trim() : '';

      Storage.saveSettings({ apiKey, model, mongodbServerUrl });
      closeModal();
      alert('Settings saved successfully!');
      
      // Refresh current view (e.g. Dashboard)
      navigateTo(activeViewName);
    });
  }

  // Manual Sync - Upload
  if (uploadBtn) {
    uploadBtn.addEventListener('click', async () => {
      // Save current input URL to storage first so it is configured
      const currentUrl = mongodbUrlInput ? mongodbUrlInput.value.trim() : '';
      if (currentUrl) {
        Storage.saveSettings({ mongodbServerUrl: currentUrl });
      }

      if (confirm('Are you sure you want to backup all browser study data to the MongoDB database? This will overwrite the data on the server.')) {
        try {
          uploadBtn.disabled = true;
          uploadBtn.innerText = 'Uploading...';
          await Storage.uploadToCloud();
          alert('Local data successfully backed up to MongoDB!');
        } catch (e) {
          alert('Upload failed: ' + e.message);
        } finally {
          uploadBtn.disabled = false;
          uploadBtn.innerHTML = '<i data-lucide="upload" style="width: 12px; height: 12px;"></i> Upload to Cloud';
          if (typeof lucide !== 'undefined') lucide.createIcons();
        }
      }
    });
  }

  // Manual Sync - Download
  if (downloadBtn) {
    downloadBtn.addEventListener('click', async () => {
      // Save current input URL to storage first so it is configured
      const currentUrl = mongodbUrlInput ? mongodbUrlInput.value.trim() : '';
      if (currentUrl) {
        Storage.saveSettings({ mongodbServerUrl: currentUrl });
      }

      if (confirm('⚠️ WARNING: This will completely replace your browser\'s local study data (documents, chat histories, quizzes, progress) with data from the MongoDB database. This cannot be undone. Proceed?')) {
        try {
          downloadBtn.disabled = true;
          downloadBtn.innerText = 'Downloading...';
          await Storage.downloadFromCloud();
          alert('Data loaded from MongoDB! Reloading application...');
          location.reload();
        } catch (e) {
          alert('Download failed: ' + e.message);
          downloadBtn.disabled = false;
          downloadBtn.innerHTML = '<i data-lucide="download" style="width: 12px; height: 12px;"></i> Download from Cloud';
          if (typeof lucide !== 'undefined') lucide.createIcons();
        }
      }
    });
  }

  // Toggle API Key visibility
  if (toggleKeyBtn && apiKeyInput) {
    toggleKeyBtn.addEventListener('click', () => {
      const type = apiKeyInput.getAttribute('type') === 'password' ? 'text' : 'password';
      apiKeyInput.setAttribute('type', type);
      const icon = toggleKeyBtn.querySelector('i');
      if (icon) {
        icon.setAttribute('data-lucide', type === 'password' ? 'eye' : 'eye-off');
        if (typeof lucide !== 'undefined') lucide.createIcons();
      }
    });
  }

  // Clear data
  if (clearDataBtn) {
    clearDataBtn.addEventListener('click', async () => {
      if (confirm('⚠️ WARNING: This will permanently delete ALL documents, chat histories, quizzes, flashcards, and progress statistics. This action CANNOT be undone. Are you sure you want to proceed?')) {
        await Storage.clearAllData();
        alert('All study data has been reset.');
        location.reload();
      }
    });
  }
}

// Start application
window.addEventListener('DOMContentLoaded', initApp);
export { navigateTo };
