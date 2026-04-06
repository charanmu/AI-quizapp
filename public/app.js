/* ============================================================
   QuizAI — Kahoot-Style App Logic
   ============================================================ */

/* ── State ──────────────────────────────────── */
const state = {
  topics: [],
  selectedTopic: '',
  difficulty: 'easy',
  count: 5,
  timePerQ: 20,
  questions: [],
  currentIndex: 0,
  score: 0,
  streak: 0,
  bestStreak: 0,
  answered: false,
  timerInterval: null,
  timeLeft: 20,
  startTime: 0,
  answers: [],
};

const TILE_COLORS = ['tile-red', 'tile-blue', 'tile-yellow', 'tile-green'];
const TILE_ICONS  = ['▲', '◆', '●', '■'];

const MAX_POINTS = 1000; // points for instant answer

/* ── Boot ───────────────────────────────────── */
document.addEventListener('DOMContentLoaded', async () => {
  await loadTopics();
  setupInput();
});

/* ── Screens ────────────────────────────────── */
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  window.scrollTo(0, 0);
}

/* ── Topics ─────────────────────────────────── */
async function loadTopics() {
  try {
    const res = await fetch('/api/topics');
    state.topics = await res.json();
    renderChips();
  } catch(e) { console.error(e); }
}

function renderChips() {
  const wrap = document.getElementById('quick-topics');
  if (!wrap) return;
  wrap.innerHTML = state.topics.slice(0, 8).map(t =>
    `<button class="qt-chip" onclick="pickChip('${t.name}', this)">${t.icon} ${t.name}</button>`
  ).join('');
}

function pickChip(name, el) {
  state.selectedTopic = name;
  document.getElementById('input-topic').value = name;
  document.getElementById('btn-clear-topic').style.display = 'flex';
  document.querySelectorAll('.qt-chip').forEach(b => b.classList.remove('active'));
  el.classList.add('active');
  clearErr();
}

function clearTopic() {
  state.selectedTopic = '';
  document.getElementById('input-topic').value = '';
  document.getElementById('btn-clear-topic').style.display = 'none';
  document.querySelectorAll('.qt-chip').forEach(b => b.classList.remove('active'));
}

function setupInput() {
  const inp = document.getElementById('input-topic');
  if (!inp) return;
  inp.addEventListener('input', e => {
    state.selectedTopic = e.target.value.trim();
    document.getElementById('btn-clear-topic').style.display = state.selectedTopic ? 'flex' : 'none';
    document.querySelectorAll('.qt-chip').forEach(b => b.classList.remove('active'));
    clearErr();
  });
}

/* ── Config selectors ────────────────────────── */
function selectDiff(d) {
  state.difficulty = d;
  document.querySelectorAll('[id^="pill-"]').forEach(b => b.classList.remove('active'));
  document.getElementById('pill-' + d).classList.add('active');
}
function selectCount(n) {
  state.count = n;
  document.querySelectorAll('[data-count]').forEach(b => {
    b.classList.toggle('active', b.dataset.count == n);
  });
}
function selectTime(t) {
  state.timePerQ = t;
  document.querySelectorAll('[data-time]').forEach(b => {
    b.classList.toggle('active', b.dataset.time == t);
  });
}

/* ── Generate ────────────────────────────────── */
async function generateQuiz() {
  const topic = document.getElementById('input-topic').value.trim() || state.selectedTopic;
  if (!topic) { showErr('⚠️ Please enter or pick a topic!'); return; }
  state.selectedTopic = topic;
  clearErr();
  showLoading(true);
  setBtnLoading(true);

  try {
    const res = await fetch('/api/generate-quiz', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic, difficulty: state.difficulty, count: state.count }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'Generation failed');

    state.questions = data.questions;
    state.currentIndex = 0;
    state.score = 0;
    state.streak = 0;
    state.bestStreak = 0;
    state.answers = [];

    showLoading(false);
    setBtnLoading(false);
    startQuestion();
    showScreen('screen-quiz');

  } catch(err) {
    showLoading(false);
    setBtnLoading(false);
    showErr('❌ ' + (err.message || 'Something went wrong. Try again.'));
  }
}

function setBtnLoading(on) {
  const btn = document.getElementById('btn-gen');
  btn.disabled = on;
  document.getElementById('btn-gen-text').textContent = on ? 'Generating…' : '🚀 Generate Quiz!';
  document.getElementById('btn-gen-spin').style.display = on ? 'block' : 'none';
}

/* ── Start Question ──────────────────────────── */
function startQuestion() {
  const q = state.questions[state.currentIndex];
  const total = state.questions.length;
  const num = state.currentIndex + 1;
  state.answered = false;
  state.timeLeft = state.timePerQ;
  state.startTime = Date.now();

  // Progress bar
  document.getElementById('quiz-prog-fill').style.width = `${((num-1)/total)*100}%`;
  document.getElementById('qt-num').textContent = `Q ${num}/${total}`;
  document.getElementById('qt-score-val').textContent = state.score;

  // Question
  document.getElementById('q-text').textContent = q.question;

  // Hide streak badge
  document.getElementById('streak-badge').style.display = 'none';

  // Render tiles
  for (let i = 0; i < 4; i++) {
    const tile = document.getElementById('ans-' + i);
    tile.className = `ans-tile ${TILE_COLORS[i]}`;
    tile.disabled = false;
    document.getElementById('ans-text-' + i).textContent = q.options[i] || '';
    tile.querySelector('.tile-icon').textContent = TILE_ICONS[i];
  }

  // Start timer
  clearInterval(state.timerInterval);
  updateTimerUI();
  state.timerInterval = setInterval(() => {
    state.timeLeft--;
    updateTimerUI();
    if (state.timeLeft <= 0) {
      clearInterval(state.timerInterval);
      timeUp();
    }
  }, 1000);
}

/* ── Timer UI ────────────────────────────────── */
function updateTimerUI() {
  const t = state.timeLeft;
  const max = state.timePerQ;
  const pct = t / max;
  const arc = document.getElementById('timer-arc');
  const numEl = document.getElementById('timer-num');
  const circumference = 163; // 2π×26
  arc.style.strokeDashoffset = (1 - pct) * circumference;

  // Colour transition: green→yellow→red
  let color = '#4ade80';
  if (pct < 0.5) color = '#fbbf24';
  if (pct < 0.25) color = '#f87171';
  arc.style.stroke = color;
  numEl.style.color = color;
  numEl.textContent = t;
}

/* ── Time Up ─────────────────────────────────── */
function timeUp() {
  if (state.answered) return;
  state.answered = true;
  state.streak = 0;
  disableAllTiles();
  markCorrectTile();

  state.answers.push({
    question: state.questions[state.currentIndex].question,
    selected: '(No answer)',
    correct: state.questions[state.currentIndex].correct_answer,
    isCorrect: false,
    pts: 0,
  });

  setTimeout(() => showReveal(false, 0), 600);
}

/* ── Pick Answer ─────────────────────────────── */
function pickAnswer(idx) {
  if (state.answered) return;
  state.answered = true;
  clearInterval(state.timerInterval);

  const q = state.questions[state.currentIndex];
  const selected = q.options[idx];
  const isCorrect = selected === q.correct_answer;

  // Speed-based points: 1000 pts for instant, scales down with time used
  const elapsed = (Date.now() - state.startTime) / 1000;
  const fraction = Math.max(0, (state.timePerQ - elapsed) / state.timePerQ);
  const pts = isCorrect ? Math.round(MAX_POINTS * (0.5 + 0.5 * fraction)) : 0;

  if (isCorrect) {
    state.score += pts;
    state.streak++;
    if (state.streak > state.bestStreak) state.bestStreak = state.streak;
  } else {
    state.streak = 0;
  }

  state.answers.push({
    question: q.question,
    selected,
    correct: q.correct_answer,
    isCorrect,
    pts,
  });

  // Highlight tiles
  disableAllTiles();
  markCorrectTile();
  if (!isCorrect) {
    document.getElementById('ans-' + idx).classList.add('tile-wrong');
  }

  // Show streak
  if (state.streak >= 2) {
    const sb = document.getElementById('streak-badge');
    document.getElementById('streak-count').textContent = state.streak;
    sb.style.display = 'flex';
  }

  setTimeout(() => showReveal(isCorrect, pts), 700);
}

function disableAllTiles() {
  for (let i = 0; i < 4; i++) document.getElementById('ans-' + i).disabled = true;
}
function markCorrectTile() {
  const q = state.questions[state.currentIndex];
  for (let i = 0; i < 4; i++) {
    if (q.options[i] === q.correct_answer) {
      document.getElementById('ans-' + i).classList.add('tile-correct');
    } else if (!document.getElementById('ans-' + i).classList.contains('tile-correct')) {
      document.getElementById('ans-' + i).classList.add('tile-wrong');
    }
  }
}

/* ── Reveal Screen ───────────────────────────── */
function showReveal(isCorrect, pts) {
  const q = state.questions[state.currentIndex];
  const isLast = state.currentIndex === state.questions.length - 1;

  document.getElementById('reveal-bg').className = 'reveal-bg ' + (isCorrect ? 'correct-bg' : 'wrong-bg');
  document.getElementById('reveal-icon').textContent = isCorrect ? '🎉' : '😬';
  document.getElementById('reveal-status').textContent = isCorrect ? 'Correct!' : 'Wrong!';
  document.getElementById('reveal-answer').textContent = '✅ ' + q.correct_answer;
  document.getElementById('reveal-explain').textContent = q.explanation;

  const ptsEl = document.getElementById('reveal-points');
  if (isCorrect && pts > 0) {
    document.getElementById('reveal-pts').textContent = pts;
    ptsEl.style.display = 'inline-flex';
  } else {
    ptsEl.style.display = 'none';
  }

  const nextBtn = document.getElementById('btn-next-q');
  nextBtn.textContent = isLast ? 'See Results →' : 'Next Question →';

  if (isCorrect) spawnConfetti('confetti-wrap');

  showScreen('screen-reveal');
}

/* ── Next Question ───────────────────────────── */
function nextQuestion() {
  if (state.currentIndex < state.questions.length - 1) {
    state.currentIndex++;
    showScreen('screen-quiz');
    startQuestion();
  } else {
    showResults();
  }
}

/* ── Results ─────────────────────────────────── */
function showResults() {
  const total = state.questions.length;
  const correct = state.answers.filter(a => a.isCorrect).length;
  const pct = Math.round((correct / total) * 100);

  let emoji, title, sub;
  if (pct === 100)      { emoji = '🏆'; title = 'PERFECT!'; sub = 'Absolutely flawless. You crushed it!'; }
  else if (pct >= 80)   { emoji = '🎉'; title = 'Amazing!'; sub = `${pct}% accuracy — outstanding!`; }
  else if (pct >= 60)   { emoji = '👍'; title = 'Good Job!'; sub = `${pct}% — you're on the right track!`; }
  else if (pct >= 40)   { emoji = '📚'; title = 'Keep Going!'; sub = `${pct}% — a bit more practice!`; }
  else                  { emoji = '💪'; title = "Don't Give Up!"; sub = `${pct}% — everyone starts somewhere!`; }

  document.getElementById('podium-emoji').textContent = emoji;
  document.getElementById('results-title').textContent = title;
  document.getElementById('results-sub').textContent = sub;
  document.getElementById('res-score').textContent = state.score.toLocaleString();
  document.getElementById('res-acc').textContent = pct + '%';
  document.getElementById('res-streak').textContent = state.bestStreak;

  // Per-question review
  const list = document.getElementById('q-results');
  list.innerHTML = state.answers.map((a, i) => `
    <div class="qr-item ${a.isCorrect ? 'qr-correct' : 'qr-wrong'}">
      <span class="qr-icon">${a.isCorrect ? '✅' : '❌'}</span>
      <span class="qr-text">${i+1}. ${escHtml(a.question)}</span>
      <span class="qr-pts">${a.pts > 0 ? '+' + a.pts : '0'}</span>
    </div>
  `).join('');

  showScreen('screen-results');
  if (pct >= 60) setTimeout(() => spawnConfetti('confetti-wrap-2'), 300);
}

/* ── Retake ──────────────────────────────────── */
function retakeQuiz() {
  state.currentIndex = 0;
  state.score = 0;
  state.streak = 0;
  state.bestStreak = 0;
  state.answers = [];
  clearInterval(state.timerInterval);
  showScreen('screen-quiz');
  startQuestion();
}

/* ── Confetti ────────────────────────────────── */
function spawnConfetti(containerId) {
  const wrap = document.getElementById(containerId);
  if (!wrap) return;
  wrap.innerHTML = '';
  const colors = ['#e21b3c', '#1368ce', '#fbbf24', '#26890c', '#862ebe', '#fff'];
  for (let i = 0; i < 70; i++) {
    const p = document.createElement('div');
    p.className = 'confetti-piece';
    const w = Math.random() * 10 + 6;
    p.style.cssText = `
      left: ${Math.random() * 100}%;
      width: ${w}px; height: ${w * 1.4}px;
      background: ${colors[Math.floor(Math.random() * colors.length)]};
      animation-duration: ${Math.random() * 1.5 + 1.5}s;
      animation-delay: ${Math.random() * 0.8}s;
      transform: rotate(${Math.random() * 360}deg);
      border-radius: ${Math.random() > 0.5 ? '50%' : '3px'};
    `;
    wrap.appendChild(p);
  }
  setTimeout(() => { if(wrap) wrap.innerHTML = ''; }, 4000);
}

/* ── Loading ─────────────────────────────────── */
const loMsgs = [
  'Generating questions…', 'Consulting AI…',
  'Building distractors…', 'Setting difficulty…', 'Almost there!',
];
let loInterval = null;
function showLoading(show) {
  document.getElementById('loading-overlay').style.display = show ? 'flex' : 'none';
  if (show) {
    let i = 0;
    const sub = document.getElementById('lo-sub');
    sub.textContent = loMsgs[0];
    loInterval = setInterval(() => { i = (i+1) % loMsgs.length; sub.textContent = loMsgs[i]; }, 1800);
  } else {
    clearInterval(loInterval);
  }
}

/* ── Helpers ─────────────────────────────────── */
function showErr(msg) {
  const el = document.getElementById('setup-error');
  el.textContent = msg; el.style.display = 'block';
}
function clearErr() {
  document.getElementById('setup-error').style.display = 'none';
}
function escHtml(str) {
  const d = document.createElement('div');
  d.appendChild(document.createTextNode(str));
  return d.innerHTML;
}
