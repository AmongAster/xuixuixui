import fs from 'fs/promises';

async function downloadToFile(url, outPath, opts = {}) {
  const res = await fetch(url, opts);
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`TTS download failed: HTTP ${res.status} ${text}`.trim());
  }
  const ab = await res.arrayBuffer();
  await fs.writeFile(outPath, Buffer.from(ab));
}

async function elevenLabsTts({ text, outPath }) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = process.env.ELEVENLABS_VOICE_ID;
  if (!apiKey) throw new Error('ELEVENLABS_API_KEY is required for ElevenLabs TTS');
  if (!voiceId) throw new Error('ELEVENLABS_VOICE_ID is required for ElevenLabs TTS');

  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`;
  await downloadToFile(url, outPath, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'content-type': 'application/json',
      accept: 'audio/mpeg'
    },
    body: JSON.stringify({
      text,
      model_id: 'eleven_multilingual_v2',
      voice_settings: { stability: 0.35, similarity_boost: 0.75 }
    })
  });
}

async function genericTts({ text, outPath }) {
  const base = process.env.TTS_BASE_URL;
  if (!base) throw new Error('TTS_BASE_URL is required (or configure ElevenLabs)');

  const headers = { 'content-type': 'application/json', accept: 'audio/mpeg' };
  if (process.env.TTS_API_KEY) headers.authorization = `Bearer ${process.env.TTS_API_KEY}`;

  // Ожидаемый контракт:
  // POST {BASE}/tts  body: { text }  -> audio/mpeg
  const url = `${base.replace(/\/+$/, '')}/tts`;
  await downloadToFile(url, outPath, {
    method: 'POST',
    headers,
    body: JSON.stringify({ text })
  });
}

export async function ttsGenerateAudio({ text, outPath }) {
  if (process.env.ELEVENLABS_API_KEY || process.env.ELEVENLABS_VOICE_ID) {
    return elevenLabsTts({ text, outPath });
  }
  return genericTts({ text, outPath });
}

