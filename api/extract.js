export default async function handler(req, res) {
  // Allow CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { apiKey, text } = req.body;

  if (!apiKey || !text) {
    return res.status(400).json({ error: 'Faltan parámetros' });
  }

  const prompt = `You are a vocabulary extraction assistant for a Spanish speaker learning English through stories.

Extract from this English text:
- 8-14 key vocabulary WORDS worth learning. Skip ultra-basic words: a, the, is, I, my, in, at, to, and, but, now, have, like, with, he, she, it, am, are, was, do, go, no, yes, this, that, we, you, they, me, him, her, us, them, of, on, for.
- 3-6 useful PHRASES or natural expressions from the text.

For each item return a JSON object with exactly these fields:
- "en": the English word or phrase
- "es": Spanish translation
- "type": "word" or "phrase"
- "context": the original sentence from the text where it appears
- "esContext": Spanish translation of that sentence

IMPORTANT: Reply ONLY with a valid JSON array. No markdown, no backticks, no explanation. Start directly with [

Text:
${text.slice(0, 4000)}`;

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 2000 }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      const msg = data?.error?.message || 'Error de API';
      return res.status(response.status).json({ error: msg });
    }

    const raw = (data?.candidates?.[0]?.content?.parts?.[0]?.text || '')
      .trim()
      .replace(/```json|```/g, '');

    const items = JSON.parse(raw);
    return res.status(200).json({ items });

  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
