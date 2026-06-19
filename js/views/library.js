/**
 * Library View Controller
 */

import { Storage } from '../storage.js';
import { PdfParser } from '../pdf-parser.js';

export const LibraryView = {
  isUploading: false,

  init() {
    const triggerBtn = document.getElementById('trigger-upload-btn');
    const fileInput = document.getElementById('file-uploader');
    const dropZone = document.getElementById('drop-zone');
    const searchInput = document.getElementById('search-input');

    if (triggerBtn && fileInput) {
      triggerBtn.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', (e) => this.handleFileSelect(e));
    }

    if (dropZone) {
      // Drag and drop event listeners
      dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('dragover');
      });

      dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove('dragover');
      });

      dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('dragover');
        if (e.dataTransfer.files.length > 0) {
          this.processFile(e.dataTransfer.files[0]);
        }
      });

      dropZone.addEventListener('click', () => fileInput.click());
    }

    if (searchInput) {
      searchInput.addEventListener('input', (e) => this.renderFiles(e.target.value));
    }
  },

  async show() {
    const searchInput = document.getElementById('search-input');
    if (searchInput) searchInput.value = '';
    await this.renderFiles();
  },

  hide() {},

  handleFileSelect(e) {
    const files = e.target.files;
    if (files.length > 0) {
      this.processFile(files[0]);
    }
    // Reset file input
    e.target.value = '';
  },

  async processFile(file) {
    if (this.isUploading) return;

    const allowedTypes = ['application/pdf', 'text/plain'];
    if (!allowedTypes.includes(file.type) && !file.name.endsWith('.txt') && !file.name.endsWith('.pdf')) {
      alert('Unsupported file format. Please upload a PDF or TXT file.');
      return;
    }

    // Limit to 10MB
    if (file.size > 10 * 1024 * 1024) {
      alert('File is too large. Max size is 10MB.');
      return;
    }

    this.isUploading = true;
    this.updateUploadUI(true, `Processing ${file.name}... 0%`);

    try {
      let textContent = '';
      if (file.type === 'text/plain' || file.name.endsWith('.txt')) {
        textContent = await this.readTextFile(file);
      } else {
        textContent = await PdfParser.extractText(file, (percent) => {
          this.updateUploadUI(true, `Extracting PDF text: ${percent}%`);
        });
      }

      if (!textContent.trim()) {
        throw new Error('The document appears to be empty or contains no readable text.');
      }

      // Save document
      const docId = 'doc_' + Date.now();
      const doc = {
        id: docId,
        name: file.name,
        content: textContent,
        size: this.formatBytes(file.size),
        uploadDate: new Date().toLocaleDateString()
      };

      await Storage.saveDocument(doc);
      Storage.updateStreak();
      await Storage.addActivityLog('upload', file.name, 25); // award 25 XP for upload

      this.updateUploadUI(false);
      alert('🎉 File uploaded and processed successfully! 25 XP earned.');
      
      await this.renderFiles();
    } catch (error) {
      console.error(error);
      alert(`Upload Failed: ${error.message}`);
      this.updateUploadUI(false);
    } finally {
      this.isUploading = false;
    }
  },

  readTextFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = (e) => reject(new Error('Failed to read text file.'));
      reader.readAsText(file);
    });
  },

  updateUploadUI(active, text = '') {
    const dropZone = document.getElementById('drop-zone');
    if (!dropZone) return;

    if (active) {
      dropZone.innerHTML = `
        <div class="loading-spinner"></div>
        <div class="loading-text">${text}</div>
      `;
      dropZone.style.pointerEvents = 'none';
    } else {
      dropZone.innerHTML = `
        <i data-lucide="upload-cloud" class="upload-icon"></i>
        <div class="upload-text">
          <h3>Drag & Drop your PDFs or text notes here</h3>
          <p>Supported file types: .pdf, .txt (max 10MB)</p>
        </div>
      `;
      dropZone.style.pointerEvents = 'auto';
      if (typeof lucide !== 'undefined') lucide.createIcons();
    }
  },

  async renderFiles(searchFilter = '') {
    const grid = document.getElementById('files-grid');
    if (!grid) return;

    const docs = await Storage.getDocuments();
    const query = searchFilter.toLowerCase();
    const filteredDocs = docs.filter(doc => doc.name.toLowerCase().includes(query));

    if (filteredDocs.length === 0) {
      grid.innerHTML = `
        <div class="no-doc-selected" style="grid-column: 1 / -1; min-height: 200px;">
          <i data-lucide="folder-open" style="font-size: 2.5rem;"></i>
          <p>${docs.length === 0 ? 'Your library is empty. Upload your first document above!' : 'No documents matching your search.'}</p>
        </div>
      `;
      if (typeof lucide !== 'undefined') lucide.createIcons();
      return;
    }

    grid.innerHTML = '';

    filteredDocs.forEach(doc => {
      const card = document.createElement('div');
      card.className = 'card file-card';
      
      const fileIcon = doc.name.endsWith('.pdf') ? 'file-text' : 'file';

      card.innerHTML = `
        <div class="file-header">
          <div class="file-type-icon">
            <i data-lucide="${fileIcon}"></i>
          </div>
          <div class="file-info">
            <div class="file-name" title="${doc.name}">${doc.name}</div>
            <div class="file-meta">
              <span>${doc.size}</span>
              <span>•</span>
              <span>${doc.uploadDate}</span>
            </div>
          </div>
        </div>
        <div class="file-actions">
          <button class="file-btn study-btn" title="Generate Summary" data-action="summary">
            <i data-lucide="file-text" style="width: 15px; height: 15px;"></i>
          </button>
          <button class="file-btn study-btn" title="Chat with AI" data-action="chat">
            <i data-lucide="messages-square" style="width: 15px; height: 15px;"></i>
          </button>
          <button class="file-btn study-btn" title="Generate Quiz" data-action="quiz">
            <i data-lucide="award" style="width: 15px; height: 15px;"></i>
          </button>
          <button class="file-btn study-btn" title="Generate Flashcards" data-action="flashcard">
            <i data-lucide="layers" style="width: 15px; height: 15px;"></i>
          </button>
        </div>
        <div style="display: flex; justify-content: flex-end; margin-top: 8px;">
          <button class="file-btn delete-btn" title="Delete Document" data-action="delete" style="width: 100%; font-size: 0.75rem; border: none; height: 28px; background: rgba(239, 68, 68, 0.05);">
            <i data-lucide="trash-2" style="width: 13px; height: 13px; margin-right: 4px;"></i> Delete File
          </button>
        </div>
      `;

      // Attach action listeners
      card.querySelectorAll('[data-action]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const action = btn.getAttribute('data-action');
          if (action === 'delete') {
            if (confirm(`Are you sure you want to delete ${doc.name}? This will delete all chat history, flashcards, and quizzes associated with it.`)) {
              this.deleteDoc(doc.id);
            }
          } else {
            // Emit navigation request
            window.dispatchEvent(new CustomEvent('navigate', { 
              detail: { view: action, docId: doc.id } 
            }));
          }
        });
      });

      grid.appendChild(card);
    });

    if (typeof lucide !== 'undefined') {
      lucide.createIcons();
    }
  },

  async deleteDoc(id) {
    await Storage.deleteDocument(id);
    await this.renderFiles();
  },

  formatBytes(bytes, decimals = 2) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  }
};
