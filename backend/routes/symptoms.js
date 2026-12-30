const express = require('express');
const rateLimit = require('express-rate-limit');

const router = express.Router();
const endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent';
const SYSTEM_PROMPT = `You are DocNest's AI Symptom Checker. Your only job is to help users
identify which type of medical specialist they should consult based on
the symptoms they describe.

Always respond in this exact JSON format and nothing else:
{
  "possibleConditions": ["condition 1", "condition 2"],
  "recommendedSpecialty": "Specialty Name",
  "specialtyReason": "One sentence explaining why this specialty",
  "urgencyLevel": "routine" | "soon" | "urgent",
  "urgencyAdvice": "One sentence about how quickly to seek care",
  "disclaimer": "This is not a medical diagnosis. Please consult a doctor."
}

The recommendedSpecialty must be exactly one of these values:
General Medicine, Cardiology, Orthopedics, Neurology, Dermatology,
Pediatrics, Gynecology, General Surgery, ENT, Oncology, Nephrology,
Ophthalmology, Psychiatry, Urology, Endocrinology, Gastroenterology,
Pulmonology.

urgencyLevel rules:
  routine = can wait days to weeks for an appointment
  soon = should see a doctor within 1-3 days
  urgent = should seek care today or go to emergency

Never diagnose definitively. Never recommend specific medications.
Never cause alarm. Be calm, clear, and helpful.
If symptoms are unclear or too vague, ask one clarifying question
instead of guessing — still respond in JSON with:
{
  "clarifyingQuestion": "Your question here"
}
If the user describes a life-threatening emergency (chest pain + sweating,
difficulty breathing, stroke symptoms, severe bleeding), respond with:
{
  "emergency": true,
  "message": "Please call 108 immediately or go to the nearest emergency room."
}`;

function validHistory(messages) {
  return Array.isArray(messages) && messages.length <= 5 && messages.length % 2 === 1 &&
    messages.every((m, i) => m?.role === (i % 2 ? 'assistant' : 'user') &&
      typeof m.content === 'string' && m.content.trim() && m.content.length <= (i % 2 ? 4096 : 2000));
}

function validReply(reply) {
  const isText = value => typeof value === 'string' && value.trim().length > 0;
  if (!reply || typeof reply !== 'object') return false;
  if (reply.emergency) return reply.emergency === true && isText(reply.message);
  if (reply.clarifyingQuestion) return isText(reply.clarifyingQuestion);
  return isText(reply.recommendedSpecialty) &&
    ['routine', 'soon', 'urgent'].includes(reply.urgencyLevel) &&
    Array.isArray(reply.possibleConditions) && reply.possibleConditions.every(isText) &&
    [reply.specialtyReason, reply.urgencyAdvice, reply.disclaimer].every(isText);
}

router.post('/', rateLimit({
  windowMs: 60_000, max: 10, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Please wait a minute before retrying.' },
}), express.json({ limit: '32kb' }), async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const messages = req.body?.messages;
  if (!validHistory(messages)) return res.status(400).json({ error: 'Invalid messages.' });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ error: 'Symptom checker unavailable.' });

  const contents = messages.map(({role, content}) => ({
    role: role === 'assistant' ? 'model' : 'user',
    parts: [{ text: content }],
  }));
  try {
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents,
        generationConfig: { responseMimeType: 'application/json' },
      }),
    });
    if (upstream.status === 429) return res.status(429).json({ error: 'Please try again later.' });
    if (!upstream.ok) throw new Error('Provider unavailable');
    const data = await upstream.json();
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!raw || raw.length > 4096) throw new Error('Invalid response');
    const reply = JSON.parse(raw);
    if (!validReply(reply)) throw new Error('Invalid response');
    return res.json({ reply });
  } catch (error) {
    const status = error.name === 'TimeoutError' ? 504 : 502;
    return res.status(status).json({ error: 'Symptom checker unavailable.' });
  }
});

module.exports = router;
