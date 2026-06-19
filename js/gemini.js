/**
 * Service module for calling Google's Gemini API directly from the browser.
 */

import { Storage } from './storage.js';

// Helper to parse JSON that might be wrapped in markdown code blocks
function parseCleanJson(text) {
  let cleanText = text.trim();
  if (cleanText.startsWith('```')) {
    const startIdx = cleanText.indexOf('{');
    const endIdx = cleanText.lastIndexOf('}');
    if (startIdx !== -1 && endIdx !== -1) {
      cleanText = cleanText.substring(startIdx, endIdx + 1);
    }
  }
  return JSON.parse(cleanText);
}

// Helper to make API calls to Gemini via backend proxy
async function callGeminiAPI(systemPrompt, userPrompt, isJson = false) {
  const serverUrl = localStorage.getItem('mongodb_server_url') || 'http://localhost:5000';
  const url = `${serverUrl}/api/gemini/call`;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ systemPrompt, userPrompt, isJson })
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const errorMessage = errorData.error || `HTTP ${response.status} Error`;
      throw new Error(errorMessage);
    }

    const data = await response.json();
    return data.result;
  } catch (error) {
    console.error('Gemini proxy API Call failed:', error);
    throw error;
  }
}

export const Gemini = {
  /**
   * Generates a study summary from notes text.
   */
  async generateSummary(docName, docText) {
    const systemPrompt = `You are a professional AI study assistant. Your task is to analyze the user's notes/document and generate a high-quality, comprehensive study summary. 
Use Markdown structure. Organize it into the following sections:
1. # Executive Overview (Summarize the entire document in 2-3 paragraphs)
2. # 📌 Key Concepts & Definitions (List important terms, definitions, and concepts in bullet points)
3. # 🗺️ Detailed Study Outline (A hierarchical, structured outline of the topics discussed)
4. # 💡 Key Takeaways (3-5 highly actionable and conceptual points to remember)

Make sure the summary is detailed, neat, and formatted with clean Markdown. Use tables if appropriate.`;

    const userPrompt = `Document Name: ${docName}\n\nContent:\n${docText}`;
    return await callGeminiAPI(systemPrompt, userPrompt, false);
  },

  /**
   * Chats with document context.
   */
  async chatWithDocument(docText, history, newMessage) {
    const systemPrompt = `You are an expert AI study assistant tutor. You are helping the user study the provided document.
Rules:
1. Base your answers strictly on the facts, concepts, and information mentioned in the provided notes.
2. If the user asks something outside the scope of the document, mention that it's not in the text, but you can answer generally if they want.
3. Be helpful, clear, and structured. Use Markdown for equations, lists, and highlighting.
4. Keep explanations educational, breaking down complex topics.`;

    // Construct the conversational message context
    // We concatenate history and the current document text for context
    let conversationContext = `Below is the document/notes you are helping the user study:\n\n[START DOCUMENT]\n${docText}\n[END DOCUMENT]\n\nHere is the recent chat history:\n`;
    
    history.forEach(msg => {
      conversationContext += `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}\n`;
    });
    
    conversationContext += `User: ${newMessage}\nAssistant:`;

    return await callGeminiAPI(systemPrompt, conversationContext, false);
  },

  /**
   * Generates an interactive multiple-choice quiz from document.
   */
  async generateQuiz(docName, docText, questionCount = 5) {
    const systemPrompt = `You are a professional education specialist. Generate a multiple-choice quiz based on the user's study document.
Generate exactly ${questionCount} questions.
You MUST output your response in JSON format matching the schema below. Do NOT output any markdown tags like \`\`\`json or anything else. Just the raw JSON.

JSON Schema:
{
  "title": "Quiz Title based on document content",
  "questions": [
    {
      "question": "The text of the question?",
      "options": [
        "Option A text",
        "Option B text",
        "Option C text",
        "Option D text"
      ],
      "answer": "Option A text", 
      "explanation": "Detailed explanation of why this option is correct and why other options are incorrect based on the text."
    }
  ]
}

Note: The "answer" field MUST exactly match one of the items inside the "options" array. Make the questions challenging but fair.`;

    const userPrompt = `Document Name: ${docName}\n\nContent:\n${docText}`;
    const result = await callGeminiAPI(systemPrompt, userPrompt, true);
    try {
      return parseCleanJson(result);
    } catch (e) {
      console.error('Failed to parse quiz JSON:', result);
      throw new Error('Failed to parse quiz response. Please try again.');
    }
  },

  /**
   * Generates a deck of spaced-repetition flashcards.
   */
  async generateFlashcards(docName, docText) {
    const systemPrompt = `You are a study expert. Create a deck of flashcards from the user's notes.
Each card should test a single key concept, vocabulary word, formula, or detail.
Create between 8 and 12 flashcards.
You MUST output your response in JSON format matching the schema below. Do NOT output any markdown tags like \`\`\`json or anything else. Just the raw JSON.

JSON Schema:
{
  "title": "Flashcard Deck Title",
  "cards": [
    {
      "question": "Clear, concise question or term on front",
      "answer": "Short, comprehensive answer or definition on back"
    }
  ]
}

Ensure questions cover diverse topics from the text and are optimal for quick recall practice.`;

    const userPrompt = `Document Name: ${docName}\n\nContent:\n${docText}`;
    const result = await callGeminiAPI(systemPrompt, userPrompt, true);
    try {
      return parseCleanJson(result);
    } catch (e) {
      console.error('Failed to parse flashcards JSON:', result);
      throw new Error('Failed to parse flashcard response. Please try again.');
    }
  }
};
