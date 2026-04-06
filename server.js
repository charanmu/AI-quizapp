import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import crypto from 'crypto';
import fs from 'fs';
import nodemailer from 'nodemailer';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'quizai-super-secret-2024';
const USERS_FILE   = process.env.VERCEL ? '/tmp/users.json' : join(__dirname, 'users.json');
const RESULTS_FILE = process.env.VERCEL ? '/tmp/results.json' : join(__dirname, 'results.json');

// In-memory OTP store: { email -> { otp, expiresAt, name } }
const otpStore = new Map();

// Nodemailer transporter
const mailer = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_APP_PASSWORD,
  },
});

app.use(cors());
app.use(express.json());
app.use(express.static(join(__dirname, 'public')));

/* =========================================================
   AUTH HELPERS
========================================================= */
function loadUsers() {
  if (!fs.existsSync(USERS_FILE)) return [];
  try { return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8')); } catch { return []; }
}
function saveUsers(users) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}
function loadResults() {
  if (!fs.existsSync(RESULTS_FILE)) return [];
  try { return JSON.parse(fs.readFileSync(RESULTS_FILE, 'utf8')); } catch { return []; }
}
function saveResults(results) {
  fs.writeFileSync(RESULTS_FILE, JSON.stringify(results, null, 2));
}
function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}
function createToken(email) {
  const payload = Buffer.from(JSON.stringify({ email, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}
function verifyToken(token) {
  if (!token) return null;
  try {
    const [payload, sig] = token.split('.');
    const expected = crypto.createHmac('sha256', JWT_SECRET).update(payload).digest('base64url');
    if (sig !== expected) return null;
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch { return null; }
}
function requireAuth(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  const user = verifyToken(token);
  if (!user) return res.status(401).json({ error: 'Please log in to continue.' });
  req.user = user;
  next();
}

/* =========================================================
   AUTH ROUTES
========================================================= */

// Register
app.post('/api/auth/register', (req, res) => {
  const { email, password, name } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Invalid email address.' });

  const users = loadUsers();
  if (users.find(u => u.email.toLowerCase() === email.toLowerCase())) {
    return res.status(400).json({ error: 'This email is already registered.' });
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(password, salt);
  const displayName = name?.trim() || email.split('@')[0];

  users.push({ email: email.toLowerCase(), name: displayName, salt, hash, createdAt: Date.now() });
  saveUsers(users);

  const token = createToken(email.toLowerCase());
  console.log(`✅ New user registered: ${email}`);
  res.json({ success: true, token, user: { email: email.toLowerCase(), name: displayName } });
});

// Login
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });

  const users = loadUsers();
  const user = users.find(u => u.email.toLowerCase() === email.toLowerCase());
  if (!user) return res.status(401).json({ error: 'Invalid email or password.' });

  const hash = hashPassword(password, user.salt);
  if (hash !== user.hash) return res.status(401).json({ error: 'Invalid email or password.' });

  const token = createToken(user.email);
  console.log(`🔑 User logged in: ${email}`);
  res.json({ success: true, token, user: { email: user.email, name: user.name } });
});

// Verify token (for frontend check on load)
app.get('/api/auth/me', requireAuth, (req, res) => {
  const users = loadUsers();
  const user = users.find(u => u.email === req.user.email);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  res.json({ email: user.email, name: user.name });
});

// ── OTP: Send ────────────────────────────────────────
app.post('/api/auth/send-otp', async (req, res) => {
  const { email } = req.body;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return res.status(400).json({ error: 'Please enter a valid email address.' });

  const otp = String(Math.floor(100000 + Math.random() * 900000)); // 6 digits
  otpStore.set(email.toLowerCase(), { otp, expiresAt: Date.now() + 5 * 60 * 1000 });

  const html = `
    <div style="font-family:'Segoe UI',sans-serif;max-width:500px;margin:0 auto;background:#160042;color:#fff;border-radius:20px;overflow:hidden">
      <div style="background:linear-gradient(135deg,#2d0073,#862ebe);padding:32px;text-align:center">
        <div style="font-size:2.5rem">⚡</div>
        <h1 style="margin:8px 0 0;font-size:1.8rem;letter-spacing:-0.03em">QuizAI</h1>
      </div>
      <div style="padding:36px">
        <h2 style="margin:0 0 8px;font-size:1.3rem">Your Login Code</h2>
        <p style="color:rgba(255,255,255,0.6);margin:0 0 28px">Use this code to sign in. It expires in 5 minutes.</p>
        <div style="background:rgba(255,255,255,0.08);border:2px solid rgba(251,191,36,0.5);border-radius:16px;padding:24px;text-align:center;letter-spacing:12px;font-size:2.4rem;font-weight:900;color:#fbbf24">${otp}</div>
        <p style="color:rgba(255,255,255,0.4);font-size:0.8rem;margin-top:24px;text-align:center">If you didn't request this, ignore this email.</p>
      </div>
    </div>`;

  try {
    await mailer.sendMail({
      from: `"QuizAI" <${process.env.GMAIL_USER}>`,
      to: email,
      subject: `${otp} is your QuizAI login code`,
      html,
    });
    console.log(`📧 OTP sent to ${email}`);
    res.json({ success: true, message: 'OTP sent! Check your inbox.' });
  } catch (err) {
    console.error('Email error:', err.message);
    otpStore.delete(email.toLowerCase());
    res.status(500).json({ error: 'Failed to send email. Check your Gmail App Password in .env' });
  }
});

// ── OTP: Verify ──────────────────────────────────────
app.post('/api/auth/verify-otp', (req, res) => {
  const { email, otp } = req.body;
  const entry = otpStore.get(email?.toLowerCase());
  if (!entry) return res.status(400).json({ error: 'No OTP found. Please request a new one.' });
  if (Date.now() > entry.expiresAt) {
    otpStore.delete(email.toLowerCase());
    return res.status(400).json({ error: 'OTP has expired. Please request a new one.' });
  }
  if (entry.otp !== otp.trim()) return res.status(400).json({ error: 'Incorrect code. Try again.' });

  otpStore.delete(email.toLowerCase());

  // Auto-register if new user
  const users = loadUsers();
  let user = users.find(u => u.email === email.toLowerCase());
  if (!user) {
    user = { email: email.toLowerCase(), name: email.split('@')[0], createdAt: Date.now(), otpOnly: true };
    users.push(user);
    saveUsers(users);
    console.log(`✅ New OTP user: ${email}`);
  }

  const token = createToken(user.email);
  console.log(`🔑 OTP login: ${email}`);
  res.json({ success: true, token, user: { email: user.email, name: user.name } });
});

// Update profile (name + avatar)
app.put('/api/auth/profile', requireAuth, (req, res) => {
  const { name, avatar } = req.body;
  if (!name || name.trim().length < 2) return res.status(400).json({ error: 'Name must be at least 2 characters.' });
  const users = loadUsers();
  const idx = users.findIndex(u => u.email === req.user.email);
  if (idx === -1) return res.status(404).json({ error: 'User not found.' });
  users[idx].name = name.trim();
  if (avatar) users[idx].avatar = avatar;
  saveUsers(users);
  const token = createToken(users[idx].email);
  console.log(`✏️ Profile updated: ${req.user.email}`);
  res.json({ success: true, token, user: { email: users[idx].email, name: users[idx].name, avatar: users[idx].avatar } });
});

// Change password
app.post('/api/auth/change-password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) return res.status(400).json({ error: 'Both fields are required.' });
  if (newPassword.length < 6) return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  const users = loadUsers();
  const user = users.find(u => u.email === req.user.email);
  if (!user || !user.passwordHash) return res.status(400).json({ error: 'No password set for this account.' });
  const hash = hashPassword(currentPassword, user.salt);
  if (hash !== user.passwordHash) return res.status(401).json({ error: 'Current password is incorrect.' });
  const salt = crypto.randomBytes(16).toString('hex');
  user.passwordHash = hashPassword(newPassword, salt);
  user.salt = salt;
  saveUsers(users);
  console.log(`🔒 Password changed: ${req.user.email}`);
  res.json({ success: true, message: 'Password updated successfully!' });
});

/* =========================================================
   RESULTS & LEADERBOARD
========================================================= */

// Save quiz result
app.post('/api/results', requireAuth, (req, res) => {
  const { topic, difficulty, count, score, accuracy, bestStreak, timePerQ } = req.body;
  const results = loadResults();
  const entry = {
    id: Date.now(),
    email: req.user.email,
    topic, difficulty, count,
    score: score || 0,
    accuracy: accuracy || 0,
    bestStreak: bestStreak || 0,
    timePerQ: timePerQ || 20,
    date: new Date().toISOString(),
  };
  results.push(entry);
  saveResults(results);
  console.log(`💾 Result saved: ${req.user.email} — ${topic} — ${score}pts`);
  res.json({ success: true, entry });
});

// Get user's history
app.get('/api/results', requireAuth, (req, res) => {
  const results = loadResults();
  const mine = results
    .filter(r => r.email === req.user.email)
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 50);
  res.json(mine);
});

// Global leaderboard (best score per user)
app.get('/api/leaderboard', requireAuth, (req, res) => {
  const results  = loadResults();
  const users    = loadUsers();
  const bests    = {};
  results.forEach(r => {
    if (!bests[r.email] || r.score > bests[r.email].score) {
      const u = users.find(u => u.email === r.email);
      bests[r.email] = { name: u?.name || r.email.split('@')[0], score: r.score, topic: r.topic, accuracy: r.accuracy, date: r.date };
    }
  });
  const board = Object.values(bests).sort((a, b) => b.score - a.score).slice(0, 10);
  res.json(board);
});

/* =========================================================
   QUIZ ROUTE (protected)
========================================================= */
const GROQ_API = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODEL = 'llama-3.3-70b-versatile';

app.post('/api/generate-quiz', requireAuth, async (req, res) => {
  const { topic, difficulty, count } = req.body;
  if (!topic || !difficulty || !count) {
    return res.status(400).json({ error: 'topic, difficulty, and count are required.' });
  }

  const prompt = `You are an expert quiz master. Generate a ${difficulty} difficulty quiz with exactly ${count} multiple-choice questions about: "${topic}".

Return ONLY a raw JSON array (no markdown, no code fences, no explanation) in this exact format:
[
  {
    "id": 1,
    "question": "Question text?",
    "options": ["Option A", "Option B", "Option C", "Option D"],
    "correct_answer": "Option A",
    "explanation": "Why this is correct in 1-2 sentences."
  }
]

Rules:
- Exactly 4 options per question
- correct_answer must exactly match one of the options (copy it word for word)
- Distractors should be plausible but clearly wrong on reflection
- Keep explanations concise (1-2 sentences)
- Difficulty: ${difficulty === 'easy' ? 'Basic concepts, simple facts' : difficulty === 'medium' ? 'Moderate depth, some reasoning required' : 'Advanced, expert-level concepts'}`;

  try {
    const groqRes = await fetch(GROQ_API, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.8,
        max_tokens: 4096,
      }),
    });

    const data = await groqRes.json();
    if (!groqRes.ok) throw new Error(data.error?.message || `Groq API error: ${groqRes.status}`);

    let text = data.choices?.[0]?.message?.content || '';
    text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();

    const questions = JSON.parse(text);
    if (!Array.isArray(questions) || questions.length === 0) throw new Error('Invalid quiz structure from AI.');

    console.log(`🎯 Quiz generated for ${req.user.email}: ${topic} (${difficulty}, ${count}q)`);
    res.json({ success: true, questions, topic, difficulty, count });

  } catch (err) {
    console.error('Error:', err.message);
    res.status(500).json({ error: err.message || 'Failed to generate quiz.' });
  }
});

/* =========================================================
   TOPICS + FRONTEND
========================================================= */
app.get('/api/topics', (req, res) => {
  res.json([
    { id: 1, name: 'JavaScript', icon: '⚡' },
    { id: 2, name: 'World History', icon: '🌍' },
    { id: 3, name: 'Science & Physics', icon: '🔬' },
    { id: 4, name: 'Mathematics', icon: '📐' },
    { id: 5, name: 'Artificial Intelligence', icon: '🤖' },
    { id: 6, name: 'Geography', icon: '🗺️' },
    { id: 7, name: 'Literature', icon: '📚' },
    { id: 8, name: 'Biology', icon: '🧬' },
    { id: 9, name: 'Space & Astronomy', icon: '🚀' },
    { id: 10, name: 'Pop Culture', icon: '🎬' },
    { id: 11, name: 'Economics', icon: '📊' },
    { id: 12, name: 'Philosophy', icon: '🧠' },
  ]);
});

app.get('*', (req, res) => {
  res.sendFile(join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n🚀 QuizAI running at: http://localhost:${PORT}`);
  console.log(`🦙 Model: ${GROQ_MODEL}`);
  console.log(`🔐 Auth: email + password (users.json)\n`);
});

export default app;
