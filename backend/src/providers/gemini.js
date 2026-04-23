import { GoogleGenerativeAI } from '@google/generative-ai';

export async function generateScaryStory({ prompt, language }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is required');

  const modelName = process.env.GEMINI_MODEL || 'gemini-1.5-flash';
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: modelName });

  const fullPrompt =
    language === 'ru'
      ? `Сгенерируй страшную историю на русском. Требования: 8-14 предложений, атмосферно, без сверхдлинных вступлений, в конце неожиданный поворот. Текст без заголовков и без списков.\n\nТема/сеттинг: ${prompt}`
      : `Generate a scary short story in English. Requirements: 8-14 sentences, atmospheric, no long intro, twist ending. Plain text only (no title, no lists).\n\nTheme/setting: ${prompt}`;

  const result = await model.generateContent(fullPrompt);
  const text = result?.response?.text?.() || '';
  const story = text.trim();
  if (!story) throw new Error('Gemini returned empty story');
  return story;
}

