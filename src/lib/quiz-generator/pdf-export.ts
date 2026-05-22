/**
 * PDF Export Utility for Quiz Results
 * Generates a downloadable PDF with quiz questions and answers
 */

export interface QuizPdfData {
  title: string;
  description?: string;
  difficulty?: string;
  timerDurationMinutes?: number;
  expirationDate?: string | null;
  questions: Array<{
    text: string;
    options: string[];
    correctAnswerIndex: number;
    correctAnswer?: string;
    explanation?: string;
    difficulty?: string;
  }>;
}

/**
 * Generates and downloads a PDF file containing the quiz
 * Uses browser's native print-to-PDF capability via a new window
 */
export function exportQuizToPdf(quiz: QuizPdfData): void {
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('Please allow popups to export the quiz as PDF');
    return;
  }

  const html = generateQuizHtml(quiz);
  
  printWindow.document.write(html);
  printWindow.document.close();
  
  // Wait for content to load then trigger print dialog
  printWindow.onload = () => {
    printWindow.print();
  };
}

/**
 * Generates HTML content for the quiz PDF
 */
function generateQuizHtml(quiz: QuizPdfData): string {
  const questionsHtml = quiz.questions.map((q, idx) => {
    const optionsHtml = q.options.map((opt, optIdx) => {
      const isCorrect = optIdx === q.correctAnswerIndex;
      return `
        <div style="margin-bottom: 8px; padding: 8px 12px; border: 1px solid #e5e7eb; border-radius: 6px; ${isCorrect ? 'background-color: #ecfdf5; border-color: #10b981;' : ''}">
          <span style="font-weight: 600; color: #6b7280;">${String.fromCharCode(65 + optIdx)}.</span>
          <span style="margin-left: 8px;">${escapeHtml(opt)}</span>
          ${isCorrect ? '<span style="margin-left: 8px; color: #059669; font-weight: 600;">✓ Correct</span>' : ''}
        </div>
      `;
    }).join('');

    return `
      <div style="margin-bottom: 24px; page-break-inside: avoid;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px;">
          <h3 style="font-size: 16px; font-weight: 600; color: #111827; margin: 0;">
            ${idx + 1}. ${escapeHtml(q.text)}
          </h3>
          ${q.difficulty ? `<span style="font-size: 12px; padding: 2px 8px; border-radius: 4px; background-color: ${getDifficultyColor(q.difficulty)}; color: white; text-transform: uppercase;">${q.difficulty}</span>` : ''}
        </div>
        <div style="margin-left: 16px;">
          ${optionsHtml}
        </div>
        ${q.explanation ? `
          <div style="margin-top: 12px; padding: 12px; background-color: #f9fafb; border-radius: 6px; border-left: 3px solid #3b82f6;">
            <span style="font-weight: 600; color: #3b82f6;">Explanation:</span>
            <span style="color: #4b5563; margin-left: 8px;">${escapeHtml(q.explanation)}</span>
          </div>
        ` : ''}
      </div>
    `;
  }).join('');

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <title>${escapeHtml(quiz.title)} - Quiz</title>
      <style>
        * {
          box-sizing: border-box;
        }
        body {
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
          line-height: 1.6;
          color: #374151;
          max-width: 800px;
          margin: 0 auto;
          padding: 40px 20px;
        }
        @media print {
          body {
            padding: 20px;
          }
          .no-print {
            display: none;
          }
        }
        h1 {
          font-size: 28px;
          font-weight: 700;
          color: #111827;
          margin-bottom: 8px;
        }
        .meta {
          display: flex;
          gap: 16px;
          flex-wrap: wrap;
          margin-bottom: 24px;
          padding-bottom: 16px;
          border-bottom: 2px solid #e5e7eb;
        }
        .meta-item {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 14px;
          color: #6b7280;
        }
        .meta-item strong {
          color: #374151;
        }
        .header {
          text-align: center;
          margin-bottom: 32px;
          padding-bottom: 24px;
          border-bottom: 1px solid #e5e7eb;
        }
        .description {
          font-size: 14px;
          color: #6b7280;
          margin-top: 8px;
        }
        .answer-key {
          margin-top: 40px;
          padding-top: 24px;
          border-top: 2px solid #e5e7eb;
          page-break-before: always;
        }
        .answer-key h2 {
          font-size: 20px;
          font-weight: 600;
          color: #111827;
          margin-bottom: 16px;
        }
        .answer-item {
          display: flex;
          gap: 8px;
          margin-bottom: 8px;
          padding: 8px 12px;
          background-color: #f9fafb;
          border-radius: 6px;
        }
        .footer {
          margin-top: 40px;
          padding-top: 16px;
          border-top: 1px solid #e5e7eb;
          text-align: center;
          font-size: 12px;
          color: #9ca3af;
        }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>${escapeHtml(quiz.title)}</h1>
        ${quiz.description ? `<p class="description">${escapeHtml(quiz.description)}</p>` : ''}
      </div>

      <div class="meta">
        ${quiz.questions.length ? `<div class="meta-item"><strong>Questions:</strong> ${quiz.questions.length}</div>` : ''}
        ${quiz.difficulty ? `<div class="meta-item"><strong>Difficulty:</strong> ${quiz.difficulty}</div>` : ''}
        ${quiz.timerDurationMinutes ? `<div class="meta-item"><strong>Time Limit:</strong> ${quiz.timerDurationMinutes} minutes</div>` : ''}
        ${quiz.expirationDate ? `<div class="meta-item"><strong>Expires:</strong> ${formatDate(quiz.expirationDate)}</div>` : ''}
      </div>

      <div class="questions">
        ${questionsHtml}
      </div>

      <div class="answer-key">
        <h2>Answer Key</h2>
        ${quiz.questions.map((q, idx) => `
          <div class="answer-item">
            <strong>Q${idx + 1}:</strong>
            <span>${String.fromCharCode(65 + q.correctAnswerIndex)}</span>
          </div>
        `).join('')}
      </div>

      <div class="footer">
        Generated by Acadify Quiz Lab • ${new Date().toLocaleDateString()}
      </div>
    </body>
    </html>
  `;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getDifficultyColor(difficulty: string): string {
  switch (difficulty.toLowerCase()) {
    case 'easy':
      return '#10b981';
    case 'medium':
      return '#f59e0b';
    case 'hard':
      return '#ef4444';
    default:
      return '#6b7280';
  }
}

function formatDate(dateStr: string): string {
  try {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return dateStr;
  }
}
