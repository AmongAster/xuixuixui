import bcrypt from 'bcryptjs';
import { nanoid } from 'nanoid';
import { pool } from './db.js';

export function requireAuth(req, res, next) {
  if (!req.session?.userId) return res.status(401).json({ error: 'unauthorized' });
  next();
}

export async function getMe(req) {
  if (!req.session?.userId) return null;
  const r = await pool.query('select id, email, created_at from users where id=$1', [req.session.userId]);
  return r.rows[0] || null;
}

export async function registerUser({ email, password }) {
  const id = nanoid();
  const passwordHash = await bcrypt.hash(password, 10);
  const r = await pool.query(
    'insert into users (id, email, password_hash) values ($1,$2,$3) returning id, email, created_at',
    [id, email.toLowerCase(), passwordHash]
  );
  return r.rows[0];
}

export async function loginUser({ email, password }) {
  const r = await pool.query('select id, email, password_hash, created_at from users where email=$1', [
    email.toLowerCase()
  ]);
  const user = r.rows[0];
  if (!user) return null;
  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) return null;
  return { id: user.id, email: user.email, created_at: user.created_at };
}

