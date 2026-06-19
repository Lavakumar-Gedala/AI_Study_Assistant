/**
 * Chat View Controller
 */

import { Storage } from '../storage.js';
import { Gemini } from '../gemini.js';

export const ChatView = {
  currentDocId: null,
  currentDoc: null,
  chatMessages: [],

  init() {
    const sendBtn = document.getElementById('chat-send-btn');
    const inputField = document.getElementById('chat-user-input');
    const clearBtn = document.getElementById('clear-chat-history');
    const goToLibraryBtn = document.getElementById('chat-go-to-library-btn');

    if (sendBtn && inputField) {
      sendBtn.addEventListener('click', () => this.sendMessage());
      inputField.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
          this.sendMessage();
        }
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        if (this.currentDocId && confirm('Clear chat history for this document?')) {
          this.clearChat();
        }
      });
    }

    if (goToLibraryBtn) {
      goToLibraryBtn.addEventListener('click', () => {
        window.dispatchEvent(new CustomEvent('navigate', { detail: { view: 'library' } }));
      });
    }
  },

  async show(docId = null) {
    const docs = await Storage.getDocuments();
    const layout = document.getElementById('chat-layout');
    const emptyState = document.getElementById('chat-empty-state');

    if (docs.length === 0) {
      if (layout) layout.style.display = 'none';
      if (emptyState) emptyState.style.display = 'flex';
      return;
    }

    if (layout) layout.style.display = 'grid';
    if (emptyState) emptyState.style.display = 'none';

    // Determine which document to load
    let selectedId = docId || this.currentDocId;
    if (!selectedId || !docs.some(d => d.id === selectedId)) {
      selectedId = docs[0].id; // Fallback to first document
    }

    this.currentDocId = selectedId;
    this.currentDoc = docs.find(d => d.id === selectedId);

    // Setup UI components
    const viewer = document.getElementById('chat-document-viewer');
    const titleEl = document.getElementById('chat-doc-title');
    const inputField = document.getElementById('chat-user-input');
    const sendBtn = document.getElementById('chat-send-btn');

    if (viewer) viewer.innerText = this.currentDoc.content;
    if (titleEl) titleEl.innerText = this.currentDoc.name;
    if (inputField) inputField.disabled = false;
    if (sendBtn) sendBtn.disabled = false;

    // Load Chat History
    const chatData = await Storage.getChat(this.currentDocId);
    this.chatMessages = chatData.messages || [];
    this.renderChatMessages();
  },

  hide() {},

  renderChatMessages() {
    const container = document.getElementById('chat-messages-container');
    if (!container) return;

    if (this.chatMessages.length === 0) {
      container.innerHTML = `
        <div class="message-bubble assistant">
          Hello! I am your AI study assistant. Ask me anything about <strong>${this.currentDoc.name}</strong>.
        </div>
      `;
      return;
    }

    container.innerHTML = '';
    this.chatMessages.forEach(msg => {
      const bubble = document.createElement('div');
      bubble.className = `message-bubble ${msg.role}`;
      bubble.innerHTML = this.parseMarkdown(msg.content);
      container.appendChild(bubble);
    });

    this.scrollToBottom();
  },

  async sendMessage() {
    const inputField = document.getElementById('chat-user-input');
    const sendBtn = document.getElementById('chat-send-btn');
    const query = inputField ? inputField.value.trim() : '';

    if (!query) return;

    // Check Settings for API Key
    const settings = Storage.getSettings();
    if (!settings.apiKey) {
      alert('⚠️ Gemini API Key is missing. Please open Settings (gear icon) and add your API key.');
      // Open settings modal
      const modal = document.getElementById('settings-modal');
      if (modal) modal.classList.add('active');
      return;
    }

    // Add User Message
    const userMsg = { role: 'user', content: query };
    this.chatMessages.push(userMsg);
    this.renderChatMessages();

    if (inputField) {
      inputField.value = '';
      inputField.disabled = true;
    }
    if (sendBtn) sendBtn.disabled = true;

    // Render loading bubble
    const container = document.getElementById('chat-messages-container');
    const loadingBubble = document.createElement('div');
    loadingBubble.className = 'message-bubble assistant';
    loadingBubble.innerHTML = `
      <div style="display:flex; align-items:center; gap:8px;">
        <div class="loading-spinner" style="width:16px; height:16px; border-width:2px;"></div>
        <span style="font-size:0.85rem; color:var(--text-muted);">Tutor is thinking...</span>
      </div>
    `;
    container.appendChild(loadingBubble);
    this.scrollToBottom();

    try {
      // Call Gemini API
      const responseText = await Gemini.chatWithDocument(
        this.currentDoc.content,
        this.chatMessages.slice(0, -1), // Chat history excluding current question
        query
      );

      // Remove loading bubble
      container.removeChild(loadingBubble);

      // Add Assistant Message
      const assistantMsg = { role: 'assistant', content: responseText };
      this.chatMessages.push(assistantMsg);
      this.renderChatMessages();

      // Save to IndexedDB
      await Storage.saveChat(this.currentDocId, this.chatMessages);
      
      // Update stats and award XP
      Storage.updateStreak();
      await Storage.addActivityLog('chat', this.currentDoc.name, 10); // 10 XP per chat turn
    } catch (error) {
      console.error(error);
      if (container.contains(loadingBubble)) {
        container.removeChild(loadingBubble);
      }
      
      const errorBubble = document.createElement('div');
      errorBubble.className = 'message-bubble assistant';
      errorBubble.style.borderColor = 'var(--status-error)';
      errorBubble.innerHTML = `<span style="color:var(--status-error);">⚠️ Error: ${error.message}</span>`;
      container.appendChild(errorBubble);
      this.scrollToBottom();
      
      // Remove failed query
      this.chatMessages.pop();
    } finally {
      if (inputField) {
        inputField.disabled = false;
        inputField.focus();
      }
      if (sendBtn) sendBtn.disabled = false;
    }
  },

  async clearChat() {
    this.chatMessages = [];
    await Storage.saveChat(this.currentDocId, []);
    this.renderChatMessages();
  },

  scrollToBottom() {
    const container = document.getElementById('chat-messages-container');
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  },

  // Simplified Markdown parser for styling the response bubble
  parseMarkdown(text) {
    let html = text;

    // Handle escape HTML tags
    html = html.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

    // Code Blocks (```code```)
    html = html.replace(/```([\s\S]*?)```/g, '<pre style="background:var(--bg-secondary); border:1px solid var(--card-border); padding:10px; border-radius:var(--radius-sm); overflow-x:auto; margin:10px 0;"><code>$1</code></pre>');

    // Inline code (`code`)
    html = html.replace(/`([^`]+)`/g, '<code style="background:rgba(255,255,255,0.08); padding:2px 4px; border-radius:3px; font-family:monospace;">$1</code>');

    // Bold text (**text**)
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

    // Bullet Points (lines starting with * or -)
    const lines = html.split('\n');
    let inList = false;
    const parsedLines = lines.map(line => {
      const match = line.match(/^(\s*)([*\-])\s+(.*)$/);
      if (match) {
        let prefix = '';
        if (!inList) {
          inList = true;
          prefix = '<ul style="margin-left:20px; margin-bottom:10px;">';
        }
        return `${prefix}<li style="margin-bottom:4px;">${match[3]}</li>`;
      } else {
        let suffix = '';
        if (inList) {
          inList = false;
          suffix = '</ul>';
        }
        return suffix + line;
      }
    });

    html = parsedLines.join('\n');
    if (inList) html += '</ul>';

    // Paragraphs / Breaks
    html = html.replace(/\n/g, '<br>');

    return html;
  }
};
