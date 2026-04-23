import fs from 'fs/promises';

async function fetchJson(url, opts = {}) {
  const res = await fetch(url, opts);
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    const msg = json?.error || json?.message || text || `HTTP ${res.status}`;
    throw new Error(`A2EAI error: ${msg}`);
  }
  return json;
}

async function downloadToFile(url, outPath) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to download video: HTTP ${res.status}`);
  const ab = await res.arrayBuffer();
  await fs.writeFile(outPath, Buffer.from(ab));
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Интеграция сделана "конфигурируемой", потому что точный контракт A2EAI вы не прислали.
 * Ожидаемые переменные:
 * - A2EAI_BASE_URL
 * - A2EAI_API_KEY (если нужно)
 *
 * По умолчанию:
 * - POST {BASE}/generate  body: { text, durationSec }
 *   -> { jobId } | { id }
 * - GET  {BASE}/jobs/:id -> { status, videoUrl }
 */
export async function a2eaiGenerateVideoFromText({ text, durationSec, outPath }) {
  const base = process.env.A2EAI_BASE_URL;
  if (!base) throw new Error('A2EAI_BASE_URL is required');

  const headers = { 'content-type': 'application/json' };
  if (process.env.A2EAI_API_KEY) headers.authorization = `Bearer ${process.env.A2EAI_API_KEY}`;

  const start = await fetchJson(`${base.replace(/\/+$/, '')}/generate`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ text, durationSec })
  });

  const jobId = start?.jobId || start?.id;
  if (!jobId) throw new Error('A2EAI did not return jobId');

  const deadlineMs = Date.now() + 10 * 60 * 1000;
  while (Date.now() < deadlineMs) {
    const st = await fetchJson(`${base.replace(/\/+$/, '')}/jobs/${encodeURIComponent(jobId)}`, {
      headers
    });

    const status = st?.status;
    if (status === 'done' || status === 'completed') {
      const videoUrl = st?.videoUrl || st?.url;
      if (!videoUrl) throw new Error('A2EAI job done but no videoUrl');
      await downloadToFile(videoUrl, outPath);
      return;
    }

    if (status === 'error' || status === 'failed') {
      throw new Error(st?.error || 'A2EAI generation failed');
    }

    await sleep(2500);
  }

  throw new Error('A2EAI timed out waiting for video');
}

