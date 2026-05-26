/* ══════════════════════════════════════════════
   CodeQuiz AI  –  app.js
   Calls Anthropic API to generate quiz questions
   ══════════════════════════════════════════════ */

// ── CONFIG ────────────────────────────────────
const API_URL   = "https://api.groq.com/openai/v1/chat/completions";
const API_MODEL = "llama-3.3-70b-versatile"; // free & fast on Groq
const API_KEY   = " "; // ← get free key at console.groq.com

// ── STATE ──────────────────────────────────────
let state = {
  topic:      "HTML",
  difficulty: "Beginner",
  count:      5,
  questions:  [],   // parsed quiz questions
  current:    0,    // index of active question
  score:      0,
  answers:    [],   // {question, chosen, correct, explanation}
};

// ── DOM REFS ───────────────────────────────────
const $ = id => document.getElementById(id);

const screens = {
  setup:   $("screen-setup"),
  loading: $("screen-loading"),
  quiz:    $("screen-quiz"),
  results: $("screen-results"),
};

// ── SCREEN TRANSITIONS ─────────────────────────
function showScreen(name) {
  Object.values(screens).forEach(s => {
    s.classList.remove("active");
    s.style.display = "none";
  });
  screens[name].style.display = "flex";
  // Force reflow then add active
  requestAnimationFrame(() => screens[name].classList.add("active"));
}

// ── TOPIC BUTTONS ──────────────────────────────
document.querySelectorAll(".topic-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".topic-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    state.topic = btn.dataset.topic;
    $("customTopic").value = "";
  });
});

$("customTopic").addEventListener("input", e => {
  if (e.target.value.trim()) {
    document.querySelectorAll(".topic-btn").forEach(b => b.classList.remove("active"));
    state.topic = e.target.value.trim();
  }
});

// ── DIFFICULTY BUTTONS ─────────────────────────
document.querySelectorAll(".diff-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".diff-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    state.difficulty = btn.dataset.diff;
  });
});

// ── COUNT BUTTONS ──────────────────────────────
document.querySelectorAll(".count-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".count-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    state.count = parseInt(btn.dataset.count, 10);
  });
});

// ── TOAST HELPERS ──────────────────────────────
function showError(msg) {
  $("errorMsg").textContent = msg;
  const toast = $("errorToast");
  toast.style.display = "flex";
  // Auto-hide after 7 s
  clearTimeout(showError._timer);
  showError._timer = setTimeout(hideError, 7000);
}
function hideError() {
  $("errorToast").style.display = "none";
}
$("toastClose").addEventListener("click", hideError);

// ── API CALL ───────────────────────────────────
async function fetchQuestions(topic, difficulty, count) {
  const prompt = `
You are a programming quiz generator. Generate exactly ${count} multiple-choice questions about "${topic}" at ${difficulty} level.

IMPORTANT: Respond ONLY with a valid JSON array. No markdown, no code fences, no extra text before or after.

JSON format:
[
  {
    "question": "What does X do?",
    "options": ["Option A", "Option B", "Option C", "Option D"],
    "answer": 0,
    "explanation": "Brief explanation of the correct answer."
  }
]

Rules:
- "options" must have exactly 4 strings.
- "answer" is the 0-based index of the correct option (0, 1, 2, or 3).
- Questions should be clear, unambiguous, and relevant to ${topic}.
- Vary question styles: conceptual, code-snippet, best-practice, error-spotting.
- Explanations should be concise but informative (1-2 sentences).
`.trim();

  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: API_MODEL,
      max_tokens: 3000,
      messages: [
        {
          role: "system",
          content: "You are a programming quiz generator. Always respond with valid JSON only — no markdown, no code fences, no extra text.",
        },
        { role: "user", content: prompt },
      ],
    }),
  });

  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const err = await response.json();
      detail = err?.error?.message || detail;
    } catch (_) { /* ignore */ }
    throw new Error(detail);
  }

  const data = await response.json();

  // Groq uses OpenAI-compatible response shape
  const raw = data?.choices?.[0]?.message?.content || "";

  // Strip accidental markdown fences if present
  const cleaned = raw.replace(/```json|```/gi, "").trim();

  let questions;
  try {
    questions = JSON.parse(cleaned);
  } catch (parseErr) {
    throw new Error("AI returned invalid JSON. Please try again.");
  }

  if (!Array.isArray(questions) || questions.length === 0) {
    throw new Error("AI returned an empty question list. Please try again.");
  }

  // Validate each question shape
  questions.forEach((q, i) => {
    if (
      typeof q.question !== "string" ||
      !Array.isArray(q.options) || q.options.length !== 4 ||
      typeof q.answer !== "number"
    ) {
      throw new Error(`Question ${i + 1} has an invalid format. Please try again.`);
    }
  });

  return questions;
}

// ── START QUIZ ─────────────────────────────────
$("startBtn").addEventListener("click", async () => {
  // Use custom input if filled
  const custom = $("customTopic").value.trim();
  if (custom) state.topic = custom;

  if (!state.topic) {
    showError("Please select or enter a programming topic.");
    return;
  }

  const btn = $("startBtn");
  btn.disabled = true;
  $("startBtnText").textContent = "Generating…";

  $("loadingTopic").textContent = `Generating ${state.topic} quiz…`;
  showScreen("loading");

  try {
    const questions = await fetchQuestions(state.topic, state.difficulty, state.count);
    state.questions = questions;
    state.current   = 0;
    state.score     = 0;
    state.answers   = [];
    startQuiz();
  } catch (err) {
    showScreen("setup");
    showError(`Failed to generate quiz: ${err.message}`);
  } finally {
    btn.disabled = false;
    $("startBtnText").textContent = "Generate Quiz";
  }
});

// ── QUIZ FLOW ──────────────────────────────────
function startQuiz() {
  $("quizTopicLabel").textContent = state.topic;
  $("quizDiffLabel").textContent  = state.difficulty;
  showScreen("quiz");
  renderQuestion();
}

function renderQuestion() {
  const q    = state.questions[state.current];
  const idx  = state.current;
  const total = state.questions.length;

  // Progress
  const pct = ((idx) / total) * 100;
  $("progressFill").style.width = pct + "%";
  $("progressText").textContent = `${idx + 1} / ${total}`;

  // Question
  $("qNumber").textContent  = `Q${idx + 1}`;
  $("qText").textContent    = q.question;

  // Options
  const container = $("optionsContainer");
  container.innerHTML = "";
  const letters = ["A", "B", "C", "D"];

  q.options.forEach((opt, i) => {
    const btn = document.createElement("button");
    btn.className = "option-btn";
    btn.innerHTML = `<span class="opt-letter">${letters[i]}.</span><span>${escapeHtml(opt)}</span>`;
    btn.addEventListener("click", () => handleAnswer(i));
    container.appendChild(btn);
  });

  // Reset feedback & next button
  const fb = $("feedback");
  fb.style.display = "none";
  fb.className = "feedback";
  fb.textContent = "";
  $("nextBtn").style.display = "none";

  // Animate card
  const card = $("questionCard");
  card.style.animation = "none";
  void card.offsetWidth; // reflow
  card.style.animation = "slideUp 0.35s ease";
}

function handleAnswer(chosenIndex) {
  const q       = state.questions[state.current];
  const correct = q.answer;
  const isRight = chosenIndex === correct;
  const letters = ["A", "B", "C", "D"];

  // Disable all options
  const optBtns = $("optionsContainer").querySelectorAll(".option-btn");
  optBtns.forEach((btn, i) => {
    btn.disabled = true;
    if (i === correct)      btn.classList.add("correct");
    if (i === chosenIndex && !isRight) btn.classList.add("wrong");
  });

  // Score
  if (isRight) state.score++;

  // Feedback
  const fb = $("feedback");
  fb.style.display = "block";
  if (isRight) {
    fb.className = "feedback correct-fb";
    fb.textContent = `✓ Correct! ${q.explanation || ""}`;
  } else {
    fb.className = "feedback wrong-fb";
    fb.textContent = `✗ The correct answer is ${letters[correct]}. ${q.explanation || ""}`;
  }

  // Record answer
  state.answers.push({
    question:    q.question,
    chosen:      q.options[chosenIndex] || "—",
    correct:     q.options[correct],
    isRight,
  });

  // Next / finish button
  const nextBtn = $("nextBtn");
  const isLast  = state.current === state.questions.length - 1;
  nextBtn.textContent = isLast ? "See Results →" : "Next Question →";
  nextBtn.style.display = "inline-block";
}

$("nextBtn").addEventListener("click", () => {
  if (state.current < state.questions.length - 1) {
    state.current++;
    renderQuestion();
  } else {
    showResults();
  }
});

// ── RESULTS ────────────────────────────────────
function showResults() {
  const total = state.questions.length;
  const score = state.score;
  const pct   = score / total;

  // Animate ring
  const circumference = 314; // 2π × 50
  const offset = circumference - pct * circumference;
  const ring = $("ringFill");

  // Inject gradient
  injectSvgGradient();

  $("scoreNum").textContent  = score;
  $("scoreDenom").textContent = `/${total}`;

  showScreen("results");

  // Animate after paint
  requestAnimationFrame(() => {
    setTimeout(() => { ring.style.strokeDashoffset = offset; }, 100);
  });

  // Message
  let msg, desc;
  if (pct === 1)          { msg = "Perfect Score! 🏆"; desc = "Flawless execution. You really know your stuff!"; }
  else if (pct >= 0.8)    { msg = "Great Job! 🎉";     desc = "Excellent result — just a couple of slips."; }
  else if (pct >= 0.6)    { msg = "Good Effort! 💪";   desc = "Solid foundation. A bit more practice and you'll ace it."; }
  else if (pct >= 0.4)    { msg = "Keep Studying 📚";  desc = "You're getting there. Review the answers below and try again."; }
  else                    { msg = "Don't Give Up! 🔥"; desc = "Every expert was once a beginner. Keep going!"; }

  $("scoreMsg").textContent  = msg;
  $("scoreDesc").textContent = desc;

  // Answer review
  const review = $("answerReview");
  review.innerHTML = state.answers.map((a, i) => `
    <div class="review-item ${a.isRight ? "r-correct" : "r-wrong"}">
      <p class="review-q">${i + 1}. ${escapeHtml(a.question)}</p>
      <p class="review-ans">
        Your answer: <span class="${a.isRight ? "span-c" : "span-w"}">${escapeHtml(a.chosen)}</span>
        ${!a.isRight ? `&nbsp;·&nbsp; Correct: <span class="span-c">${escapeHtml(a.correct)}</span>` : ""}
      </p>
    </div>
  `).join("");
}

function injectSvgGradient() {
  if (document.getElementById("scoreGrad")) return;
  const svg = $("screen-results").querySelector(".score-ring");
  const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
  defs.innerHTML = `
    <linearGradient id="scoreGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%"   stop-color="#00e5ff"/>
      <stop offset="100%" stop-color="#7c3aed"/>
    </linearGradient>`;
  svg.prepend(defs);
}

// ── RESTART / NEW QUIZ ─────────────────────────
$("restartBtn").addEventListener("click", () => {
  state.current = 0;
  state.score   = 0;
  state.answers = [];
  startQuiz();
});

$("newQuizBtn").addEventListener("click", () => {
  showScreen("setup");
});

// ── UTILS ──────────────────────────────────────
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ── INIT ───────────────────────────────────────
showScreen("setup");