/**
 * Summarizer View Controller
 */

import { Storage } from '../storage.js';
import { Gemini } from '../gemini.js';
import { ChatView } from './chat.js';

export const SummarizerView = {
  currentDocId: null,
  currentDoc: null,
  rawSummary: '',

  init() {
    const copyBtn = document.getElementById('copy-summary-btn');
    const chatBtn = document.getElementById('chat-from-summary-btn');
    const backBtn = document.getElementById('back-to-library-summary');

    if (copyBtn) {
      copyBtn.addEventListener('click', () => this.copyToClipboard());
    }

    if (chatBtn) {
      chatBtn.addEventListener('click', () => {
        if (this.currentDocId) {
          window.dispatchEvent(new CustomEvent('navigate', { 
            detail: { view: 'chat', docId: this.currentDocId } 
          }));
        }
      });
    }

    if (backBtn) {
      backBtn.addEventListener('click', () => {
        window.dispatchEvent(new CustomEvent('navigate', { 
          detail: { view: 'library' } 
        }));
      });
    }
  },

  async show(docId = null) {
    if (!docId) {
      alert('No document specified for summarization.');
      window.dispatchEvent(new CustomEvent('navigate', { detail: { view: 'library' } }));
      return;
    }

    this.currentDocId = docId;
    this.currentDoc = await Storage.getDocument(docId);

    if (!this.currentDoc) {
      alert('Document not found.');
      window.dispatchEvent(new CustomEvent('navigate', { detail: { view: 'library' } }));
      return;
    }

    // Set document name
    const titleEl = document.getElementById('summary-doc-title');
    if (titleEl) titleEl.innerText = `Summary: ${this.currentDoc.name}`;

    // Check if summary is already cached
    if (this.currentDoc.summary) {
      this.rawSummary = this.currentDoc.summary;
      this.renderSummary(this.rawSummary);
    } else {
      await this.generateAndSaveSummary();
    }
  },

  hide() {},

  async generateAndSaveSummary() {
    const display = document.getElementById('summary-display');
    const copyBtn = document.getElementById('copy-summary-btn');
    const chatBtn = document.getElementById('chat-from-summary-btn');

    if (copyBtn) copyBtn.disabled = true;
    if (chatBtn) chatBtn.disabled = true;

    // Check Settings for API Key
    const settings = Storage.getSettings();
    if (!settings.apiKey) {
      alert('⚠️ Gemini API Key is missing. Please add your key in settings to summarize.');
      window.dispatchEvent(new CustomEvent('navigate', { detail: { view: 'library' } }));
      // Open settings
      const modal = document.getElementById('settings-modal');
      if (modal) modal.classList.add('active');
      return;
    }

    if (display) {
      display.innerHTML = `
        <div class="full-page-loader">
          <div class="loading-spinner"></div>
          <div class="loading-text">Analyzing note and generating comprehensive summary with Gemini AI...</div>
          <div style="font-size:0.75rem; color:var(--text-muted);">This may take a moment for large documents.</div>
        </div>
      `;
    }

    try {
      const summaryText = await Gemini.generateSummary(this.currentDoc.name, this.currentDoc.content);
      
      this.rawSummary = summaryText;
      
      // Save summary back to document object
      this.currentDoc.summary = summaryText;
      await Storage.saveDocument(this.currentDoc);

      // Log progress
      Storage.updateStreak();
      await Storage.addActivityLog('summary', this.currentDoc.name, 20); // 20 XP for summarization

      this.renderSummary(summaryText);
      
      if (copyBtn) copyBtn.disabled = false;
      if (chatBtn) chatBtn.disabled = false;
    } catch (error) {
      console.error(error);
      if (display) {
        display.innerHTML = `
          <div style="text-align:center; padding: 40px; color: var(--status-error);">
            <i data-lucide="alert-triangle" style="width: 48px; height: 48px; margin-bottom:15px;"></i>
            <h3>Summary Generation Failed</h3>
            <p style="margin-top:8px;">Error details: ${error.message}</p>
            <button class="btn btn-secondary" id="retry-summary-btn" style="margin-top:15px;">
              <i data-lucide="refresh-cw"></i> Retry Summary
            </button>
          </div>
        `;
        if (typeof lucide !== 'undefined') lucide.createIcons();
        
        const retryBtn = document.getElementById('retry-summary-btn');
        if (retryBtn) {
          retryBtn.addEventListener('click', () => this.generateAndSaveSummary());
        }
      }
    }
  },

  renderSummary(markdownText) {
    const display = document.getElementById('summary-display');
    if (display) {
      display.innerHTML = this.parseMarkdown(markdownText);
    }
  },

  copyToClipboard() {
    if (!this.rawSummary) return;

    navigator.clipboard.writeText(this.rawSummary).then(() => {
      alert('📋 Summary copied to clipboard!');
    }).catch(err => {
      console.error('Failed to copy text: ', err);
    });
  },

  // Helper Markdown parser (supports Headings, lists, bold)
  parseMarkdown(text) {
    let html = text;

    // Escape HTML tags
    html = html.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

    // Headers
    html = html.replace(/^# (.*?)$/gm, '<h1 style="margin: 24px 0 12px 0; font-family:var(--font-heading); color:var(--accent-cyan); font-size:1.6rem; border-bottom: 1px solid var(--card-border); padding-bottom:8px;">$1</h1>');
    html = html.replace(/^## (.*?)$/gm, '<h2 style="margin: 20px 0 10px 0; font-family:var(--font-heading); color:var(--accent-violet); font-size:1.3rem;">$1</h2>');
    html = html.replace(/^### (.*?)$/gm, '<h3 style="margin: 16px 0 8px 0; font-family:var(--font-heading); color:var(--text-primary); font-size:1.1rem;">$1</h3>');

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
          prefix = '<ul style="margin-left:24px; margin-bottom:16px; list-style-type: disc;">';
        }
        return `${prefix}<li style="margin-bottom:6px; line-height:1.6;">${match[3]}</li>`;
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

    // Paragraphs & Line Breaks
    html = html.replace(/\n\n/g, '<p style="margin-bottom:16px; line-height:1.7;"></p>');
    html = html.replace(/\n/g, '<br>');

    // Clean up empty tags
    html = html.replace(/<p style="margin-bottom:16px; line-height:1.7;"><\/p>/g, '<br style="margin-bottom:16px;">');

    return html;
  }
};
