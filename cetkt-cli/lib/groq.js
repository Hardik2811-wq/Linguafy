import { getGroqApiKey } from './env.js';

const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODEL = 'openai/gpt-oss-120b';

export async function gradeWritingWithGroq(promptText, essayText) {
  const apiKey = getGroqApiKey();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured in cetkt-cli/.env');
  }

  const systemPrompt = `You are a strict IELTS Writing & English grammar evaluator.
Return ONLY valid JSON with this exact schema:
{
  "overall_band": number (0.0 to 9.0, 0.5 increments),
  "grammar_score": number (0.0 to 9.0),
  "vocabulary_score": number (0.0 to 9.0),
  "coherence_score": number (0.0 to 9.0),
  "errors": [
    {
      "topic": "conditionals" | "tenses" | "articles" | "prepositions" | "modals" | "passive_voice" | "vocabulary",
      "span": "exact erroneous phrase",
      "correction": "corrected phrase",
      "reason": "brief explanation"
    }
  ],
  "feedback": "2-sentence constructive feedback"
}`;

  const res = await fetch(GROQ_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      temperature: 0,
      seed: 42,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Prompt: ${promptText}\n\nEssay:\n${essayText}` },
      ],
    }),
  });

  if (!res.ok) {
    // Never include headers or API key in error messages
    throw new Error(`Groq API returned HTTP ${res.status}`);
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('Empty response from Groq API');
  }

  return JSON.parse(content);
}
