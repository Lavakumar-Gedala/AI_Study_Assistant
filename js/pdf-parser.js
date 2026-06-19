/**
 * Client-side PDF text extractor utilizing PDF.js (loaded via CDN in index.html)
 */

export const PdfParser = {
  /**
   * Extracts text content from a PDF file.
   * @param {File} file - The file object from <input type="file">
   * @param {Function} onProgress - Callback function (progressPercent)
   * @returns {Promise<string>} - Extracted text
   */
  async extractText(file, onProgress = () => {}) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onerror = () => reject(new Error('Failed to read file as ArrayBuffer.'));
      reader.onload = async () => {
        try {
          const arrayBuffer = reader.result;
          
          // Verify pdfjsLib is loaded
          if (typeof pdfjsLib === 'undefined') {
            throw new Error('PDF.js library is not loaded. Check internet connection or CDN link.');
          }

          // Setup worker path
          pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js';

          const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
          
          loadingTask.onProgress = (progressData) => {
            if (progressData && progressData.total > 0) {
              const percent = Math.round((progressData.loaded / progressData.total) * 100);
              onProgress(percent);
            }
          };

          const pdf = await loadingTask.promise;
          const maxPages = pdf.numPages;
          let fullText = '';

          for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
            const page = await pdf.getPage(pageNum);
            const textContent = await page.getTextContent();
            
            // Reconstruct text from text items
            const pageText = textContent.items
              .map(item => item.str)
              .join(' ');
            
            fullText += `--- Page ${pageNum} ---\n${pageText}\n\n`;
            
            // Reporting extraction progress
            onProgress(Math.round((pageNum / maxPages) * 100));
          }

          resolve(fullText.trim());
        } catch (error) {
          console.error('PDF parsing error:', error);
          reject(new Error('Unable to parse PDF. Ensure it is not password protected or corrupted.'));
        }
      };

      reader.readAsArrayBuffer(file);
    });
  }
};
