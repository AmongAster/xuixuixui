import React, { useEffect, useMemo, useState } from 'react';

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'include'
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) throw new Error(json?.error || json?.message || text || `HTTP ${res.status}`);
  return json;
}

function Button({ children, ...props }) {
  return (
    <button
      {...props}
      style={{
        padding: '10px 12px',
        borderRadius: 10,
        border: '1px solid #2a2a2a',
        background: '#111',
        color: '#fff',
        cursor: 'pointer',
        opacity: props.disabled ? 0.6 : 1
      }}
    >
      {children}
    </button>
  );
}

function Input(props) {
  return (
    <input
      {...props}
      style={{
        padding: '10px 12px',
        borderRadius: 10,
        border: '1px solid #2a2a2a',
        background: '#0b0b0b',
        color: '#fff',
        width: '100%'
      }}
    />
  );
}

function Card({ title, children, right }) {
  return (
    <div style={{ border: '1px solid #1f1f1f', borderRadius: 14, padding: 16, background: '#0a0a0a' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
        <div style={{ fontWeight: 700 }}>{title}</div>
        {right}
      </div>
      {children}
    </div>
  );
}

export default function App() {
  const [me, setMe] = useState(null);
  const [loadingMe, setLoadingMe] = useState(true);
  const [mode, setMode] = useState('login'); // login|register
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');

  const [prompt, setPrompt] = useState('история про странный звонок в ночи');
  const [wait, setWait] = useState(true);
  const [jobs, setJobs] = useState([]);
  const [creating, setCreating] = useState(false);

  const loggedIn = !!me?.id;

  const headerRight = useMemo(() => {
    if (!loggedIn) return <a href="/docs" style={{ color: '#9ad' }}>Swagger</a>;
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <a href="/docs" style={{ color: '#9ad' }}>Swagger</a>
        <div style={{ color: '#bbb', fontSize: 13 }}>{me.email}</div>
        <Button
          onClick={async () => {
            setErr('');
            await api('/api/auth/logout', { method: 'POST' });
            setMe(null);
            setJobs([]);
          }}
        >
          Выйти
        </Button>
      </div>
    );
  }, [loggedIn, me]);

  async function refreshMe() {
    setLoadingMe(true);
    try {
      const r = await api('/api/me');
      setMe(r.user);
    } catch {
      setMe(null);
    } finally {
      setLoadingMe(false);
    }
  }

  async function refreshJobs() {
    const r = await api('/api/videos');
    setJobs(r.items || []);
  }

  useEffect(() => {
    refreshMe();
  }, []);

  useEffect(() => {
    if (loggedIn) refreshJobs();
  }, [loggedIn]);

  return (
    <div style={{ minHeight: '100vh', background: '#050505', color: '#fff' }}>
      <div style={{ maxWidth: 980, margin: '0 auto', padding: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 18 }}>
          <div>
            <div style={{ fontSize: 20, fontWeight: 800 }}>Mem Part</div>
            <div style={{ color: '#aaa', fontSize: 13 }}>Генерация истории → видео → озвучка → готовый MP4</div>
          </div>
          {headerRight}
        </div>

        {loadingMe ? (
          <div style={{ color: '#aaa' }}>Загрузка…</div>
        ) : !loggedIn ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 14 }}>
            <Card
              title={mode === 'login' ? 'Вход' : 'Регистрация'}
              right={
                <button
                  onClick={() => {
                    setErr('');
                    setMode(mode === 'login' ? 'register' : 'login');
                  }}
                  style={{ background: 'transparent', border: 'none', color: '#9ad', cursor: 'pointer' }}
                >
                  {mode === 'login' ? 'Нет аккаунта?' : 'Уже есть аккаунт?'}
                </button>
              }
            >
              <div style={{ display: 'grid', gap: 10 }}>
                <label style={{ display: 'grid', gap: 6 }}>
                  <div style={{ color: '#bbb', fontSize: 13 }}>Email</div>
                  <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
                </label>
                <label style={{ display: 'grid', gap: 6 }}>
                  <div style={{ color: '#bbb', fontSize: 13 }}>Пароль</div>
                  <Input value={password} onChange={(e) => setPassword(e.target.value)} type="password" placeholder="минимум 6 символов" />
                </label>
                {err ? <div style={{ color: '#ff8c8c', fontSize: 13 }}>{err}</div> : null}
                <div style={{ display: 'flex', gap: 10 }}>
                  <Button
                    onClick={async () => {
                      setErr('');
                      try {
                        const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
                        const r = await api(endpoint, { method: 'POST', body: { email, password } });
                        setMe(r.user);
                      } catch (e) {
                        setErr(e.message);
                      }
                    }}
                  >
                    {mode === 'login' ? 'Войти' : 'Создать аккаунт'}
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '420px 1fr', gap: 14, alignItems: 'start' }}>
            <Card title="Создать видео">
              <div style={{ display: 'grid', gap: 10 }}>
                <label style={{ display: 'grid', gap: 6 }}>
                  <div style={{ color: '#bbb', fontSize: 13 }}>Промпт/сеттинг</div>
                  <Input value={prompt} onChange={(e) => setPrompt(e.target.value)} />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#bbb', fontSize: 13 }}>
                  <input type="checkbox" checked={wait} onChange={(e) => setWait(e.target.checked)} />
                  ждать готовый mp4 в ответе (wait=true)
                </label>
                {err ? <div style={{ color: '#ff8c8c', fontSize: 13 }}>{err}</div> : null}
                <Button
                  disabled={creating}
                  onClick={async () => {
                    setErr('');
                    setCreating(true);
                    try {
                      await api('/api/video', { method: 'POST', body: { prompt, language: 'ru', durationSec: 20, wait } });
                      await refreshJobs();
                    } catch (e) {
                      setErr(e.message);
                    } finally {
                      setCreating(false);
                    }
                  }}
                >
                  {creating ? 'Генерация…' : 'Сгенерировать'}
                </Button>
              </div>
            </Card>

            <Card
              title="Мои видео"
              right={
                <Button
                  onClick={async () => {
                    setErr('');
                    try {
                      await refreshJobs();
                    } catch (e) {
                      setErr(e.message);
                    }
                  }}
                >
                  Обновить
                </Button>
              }
            >
              {jobs.length === 0 ? (
                <div style={{ color: '#aaa' }}>Пока пусто.</div>
              ) : (
                <div style={{ display: 'grid', gap: 10 }}>
                  {jobs.map((j) => (
                    <div
                      key={j.id}
                      style={{
                        border: '1px solid #1a1a1a',
                        borderRadius: 12,
                        padding: 12,
                        background: '#070707'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                        <div style={{ fontWeight: 700, fontSize: 13 }}>{j.status}</div>
                        <div style={{ color: '#888', fontSize: 12 }}>{j.id}</div>
                      </div>
                      {j.prompt ? <div style={{ color: '#bbb', marginTop: 6, fontSize: 13 }}>{j.prompt}</div> : null}
                      {j.url ? (
                        <div style={{ marginTop: 10, display: 'flex', gap: 10, alignItems: 'center' }}>
                          <a href={j.url} target="_blank" rel="noreferrer" style={{ color: '#9ad' }}>
                            Скачать mp4
                          </a>
                          <video src={j.url} controls style={{ width: 280, borderRadius: 10 }} />
                        </div>
                      ) : null}
                      {j.error ? <div style={{ color: '#ff8c8c', marginTop: 8, fontSize: 13 }}>{j.error}</div> : null}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

