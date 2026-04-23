import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs/promises';
import { fileURLToPath } from 'url';
import { nanoid } from 'nanoid';
import session from 'express-session';
import { createClient } from 'redis';
import { RedisStore } from 'connect-redis';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';

import { generateScaryStory } from './providers/gemini.js';
import { a2eaiGenerateVideoFromText } from './providers/a2eai.js';
import { ttsGenerateAudio } from './providers/tts.js';
import { mergeVideoAndAudio } from './video/ffmpeg.js';
import { dbPing, migrate, pool } from './db.js';
import { getMe, loginUser, registerUser, requireAuth } from './auth.js';

const app = express();
app.use(
  cors({
    origin: true,
    credentials: true
  })
);
app.use(express.json({ limit: '2mb' }));

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORAGE_DIR = path.join(__dirname, '..', 'storage');

await fs.mkdir(STORAGE_DIR, { recursive: true });

await migrate();
await dbPing();

const redisUrl = process.env.REDIS_URL;
if (!redisUrl) throw new Error('REDIS_URL is required');
const redisClient = createClient({ url: redisUrl });
redisClient.on('error', (e) => {
  // eslint-disable-next-line no-console
  console.error('redis error', e);
});
await redisClient.connect();

app.set('trust proxy', 1);
app.use(
  session({
    store: new RedisStore({ client: redisClient }),
    secret: process.env.SESSION_SECRET || 'dev-secret-change-me',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
      maxAge: 30 * 24 * 60 * 60 * 1000
    }
  })
);

function publicBaseUrl(req) {
  return process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.get('host')}`;
}

app.get('/health', (_, res) => res.json({ ok: true }));

// Swagger
const openapiText = await fs.readFile(path.join(__dirname, '..', 'openapi.yaml'), 'utf8').catch(() => '');
const openapiDoc = openapiText ? YAML.parse(openapiText) : null;
if (openapiDoc) {
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapiDoc));
}

// Статика для скачивания готового видео
app.use('/files', express.static(path.join(__dirname, '..', 'storage'), { fallthrough: false }));

// Auth
app.post('/api/auth/register', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'email_and_password_required' });
  if (String(password).length < 6) return res.status(400).json({ error: 'password_too_short' });
  try {
    const user = await registerUser({ email, password });
    req.session.userId = user.id;
    return res.status(201).json({ user });
  } catch (e) {
    const msg = e?.message || String(e);
    if (msg.includes('users_email_key') || msg.includes('unique')) return res.status(409).json({ error: 'email_taken' });
    return res.status(500).json({ error: 'register_failed' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'email_and_password_required' });
  const user = await loginUser({ email, password });
  if (!user) return res.status(401).json({ error: 'invalid_credentials' });
  req.session.userId = user.id;
  res.json({ user });
});

app.post('/api/auth/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.get('/api/me', async (req, res) => {
  const me = await getMe(req);
  res.json({ user: me });
});

/**
 * POST /api/video
 * body: {
 *   prompt?: string,          // необязательно, если хотите свой сеттинг
 *   language?: "ru"|"en",     // дефолт "ru"
 *   durationSec?: number,     // пожелание для видео-провайдера
 *   wait?: boolean            // если true - держим запрос до готового mp4
 * }
 */
app.post('/api/video', requireAuth, async (req, res) => {
  const id = nanoid();
  const {
    prompt = 'Придумай короткую страшную историю с неожиданной развязкой.',
    language = 'ru',
    durationSec = 20,
    wait = false
  } = req.body || {};

  await pool.query(
    `insert into video_jobs (id, user_id, status, prompt, language, duration_sec)
     values ($1,$2,'queued',$3,$4,$5)`,
    [id, req.session.userId, prompt, language, durationSec]
  );

  const run = async () => {
    await pool.query(`update video_jobs set status='running', started_at=now() where id=$1`, [id]);
    try {
      const story = await generateScaryStory({ prompt, language });

      // 1) Видео по истории
      const rawVideoPath = path.join(STORAGE_DIR, `${id}.video.mp4`);
      await a2eaiGenerateVideoFromText({
        text: story,
        durationSec,
        outPath: rawVideoPath
      });

      // 2) Озвучка истории
      const audioPath = path.join(STORAGE_DIR, `${id}.audio.mp3`);
      await ttsGenerateAudio({ text: story, language, outPath: audioPath });

      // 3) Склейка
      const finalPath = path.join(STORAGE_DIR, `${id}.mp4`);
      await mergeVideoAndAudio({ videoPath: rawVideoPath, audioPath, outPath: finalPath });

      const url = `${publicBaseUrl(req)}/files/${encodeURIComponent(path.basename(finalPath))}`;
      await pool.query(
        `update video_jobs set status='done', story=$2, url=$3, finished_at=now() where id=$1`,
        [id, story, url]
      );
      const r = await pool.query('select * from video_jobs where id=$1', [id]);
      return r.rows[0];
    } catch (err) {
      await pool.query(`update video_jobs set status='error', error=$2, finished_at=now() where id=$1`, [
        id,
        err?.message || String(err)
      ]);
      throw err;
    }
  };

  // Стартуем сразу (без очереди) — MVP.
  const promise = run();

  if (wait) {
    try {
      const result = await promise;
      return res.json(result);
    } catch {
      const r = await pool.query('select * from video_jobs where id=$1', [id]);
      return res.status(500).json(r.rows[0] || { id, status: 'error' });
    }
  }

  res.status(202).json({
    id,
    status: 'queued',
    poll: `${publicBaseUrl(req)}/api/video/${id}`
  });
});

app.get('/api/video/:id', requireAuth, async (req, res) => {
  const r = await pool.query('select * from video_jobs where id=$1 and user_id=$2', [req.params.id, req.session.userId]);
  const job = r.rows[0];
  if (!job) return res.status(404).json({ error: 'not_found' });
  res.json(job);
});

app.get('/api/videos', requireAuth, async (req, res) => {
  const r = await pool.query('select * from video_jobs where user_id=$1 order by created_at desc limit 50', [
    req.session.userId
  ]);
  res.json({ items: r.rows });
});

// Upload endpoints (OAuth-based stubs)
app.post('/api/upload/youtube', requireAuth, async (_req, res) => {
  res.status(501).json({
    error: 'not_implemented',
    message: 'Use OAuth tokens with YouTube Data API. Cookie/password automation is not supported.'
  });
});

app.post('/api/upload/tiktok', requireAuth, async (_req, res) => {
  res.status(501).json({
    error: 'not_implemented',
    message: 'Use OAuth tokens with TikTok Upload API. Cookie/password automation is not supported.'
  });
});

const port = Number(process.env.PORT || 8080);
app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`backend listening on :${port}`);
});

