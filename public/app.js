// ============================================================
// 基本情報技術者試験 対策サイト (FE Exam Prep)
// ============================================================
// サーバ側永続化は無し。問題データは /data/*.json を fetch し、
// ユーザ状態 (習得済み / 正答率 / 模擬試験履歴) は全て localStorage。
// ============================================================

const LS_STATS       = "fe-exam-prep:stats";
const LS_MASTERED    = "fe-exam-prep:mastered";
const LS_MOCK_HIST   = "fe-exam-prep:mockHistory";
const LS_THEME       = "fe-exam-prep:theme";

const MOCK_TIME_SECONDS    = 30 * 60;
const MOCK_QUESTION_COUNT  = 20;
const MOCK_WARN_SECONDS    = 5 * 60;
const MOCK_HISTORY_LIMIT   = 20;

// データロード後に代入される
let QUESTIONS = [];
let CATEGORIES = [];
let STUDY_NOTES = [];

// ------------------------------------------------------------
// ユーティリティ
// ------------------------------------------------------------
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 問題の選択肢をシャッフルして、正解インデックスも移動後の位置に追従させる
// 元データを破壊しないよう毎回コピーを返す
function withShuffledChoices(q) {
  const indices = shuffle(q.choices.map((_, i) => i));
  const newChoices = indices.map((i) => q.choices[i]);
  const newAnswer = indices.indexOf(q.answer);
  return { ...q, choices: newChoices, answer: newAnswer };
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function formatDateTime(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function lsGet(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function lsSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full / disabled — ignore.
  }
}

// ------------------------------------------------------------
// 習得済み (ユーザ選択)
// ------------------------------------------------------------
function loadMastered() {
  const arr = lsGet(LS_MASTERED, []);
  return new Set(Array.isArray(arr) ? arr : []);
}

function saveMastered(set) {
  lsSet(LS_MASTERED, Array.from(set));
}

function isMastered(categoryKey) {
  return loadMastered().has(categoryKey);
}

// ------------------------------------------------------------
// 分野別正答率
// ------------------------------------------------------------
function loadStats() {
  return lsGet(LS_STATS, {});
}

function recordAnswer(category, isCorrect) {
  const stats = loadStats();
  if (!stats[category]) stats[category] = { total: 0, correct: 0 };
  stats[category].total += 1;
  if (isCorrect) stats[category].correct += 1;
  lsSet(LS_STATS, stats);
}

// ------------------------------------------------------------
// 模擬試験 履歴
// ------------------------------------------------------------
function loadMockHistory() {
  const arr = lsGet(LS_MOCK_HIST, []);
  return Array.isArray(arr) ? arr : [];
}

function pushMockHistory(entry) {
  const hist = loadMockHistory();
  hist.unshift(entry);
  lsSet(LS_MOCK_HIST, hist.slice(0, MOCK_HISTORY_LIMIT));
}

// ------------------------------------------------------------
// ビュー切替
// ------------------------------------------------------------
function navigateTo(name) {
  // 模擬試験実行中は離脱を確認
  if (mock.running && name !== "mock") {
    if (!confirm("模擬試験を実行中です。移動すると回答が破棄されますが、よろしいですか？")) {
      window.history.replaceState(null, "", "#mock");
      return;
    }
    stopMockTimer();
    mock.running = false;
  }

  $$(".view").forEach((v) => v.classList.remove("active"));
  const target = document.getElementById(`view-${name}`);
  if (target) target.classList.add("active");

  $$(".nav-link").forEach((l) => {
    l.classList.toggle("active", l.dataset.nav === name);
  });

  if (name === "stats") renderStats();
  if (name === "category") renderCategories();
  if (name === "notes") renderNotes();
  if (name === "mock") resetMockIntro();

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function bindNavigation() {
  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-nav]");
    if (!trigger) return;
    e.preventDefault();
    navigateTo(trigger.dataset.nav);
  });
}

// ------------------------------------------------------------
// テーマ切替
// ------------------------------------------------------------
function initTheme() {
  const saved = localStorage.getItem(LS_THEME);
  if (saved === "dark" || saved === "light") {
    document.documentElement.setAttribute("data-theme", saved);
  }
  $("#themeToggle").addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const next = current === "dark" || (!current && prefersDark) ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem(LS_THEME, next);
  });
}

// ------------------------------------------------------------
// 分野別ページ
// ------------------------------------------------------------
function renderCategories() {
  renderMasteredCheckboxes();
  renderCategoryGrid();
}

function renderMasteredCheckboxes() {
  const container = $("#masteredCheckboxes");
  const mastered = loadMastered();
  container.innerHTML = CATEGORIES.map((c) => `
    <label class="mastered-checkbox ${mastered.has(c.key) ? "checked" : ""}">
      <input type="checkbox" value="${c.key}" ${mastered.has(c.key) ? "checked" : ""}>
      <span class="mastered-check-icon">${c.icon}</span>
      <span class="mastered-check-label">${c.key}</span>
    </label>
  `).join("");
  container.querySelectorAll("input[type=checkbox]").forEach((el) => {
    el.addEventListener("change", () => {
      const set = loadMastered();
      if (el.checked) set.add(el.value);
      else set.delete(el.value);
      saveMastered(set);
      renderCategories();
      updateMockRuleCount();
    });
  });
}

function renderCategoryGrid() {
  const grid = $("#categoryGrid");
  const counts = {};
  QUESTIONS.forEach((q) => {
    counts[q.category] = (counts[q.category] || 0) + 1;
  });
  const mastered = loadMastered();

  grid.innerHTML = CATEGORIES.map((c) => {
    const m = mastered.has(c.key);
    return `
      <button class="category-card ${m ? "category-card-mastered" : ""}" data-category="${c.key}">
        ${m ? `<span class="category-badge">習得済み</span>` : ""}
        <div class="category-icon">${c.icon}</div>
        <h3>${c.key}</h3>
        <p>${c.description}</p>
        <div class="category-count">問題数: ${counts[c.key] || 0}問</div>
      </button>
    `;
  }).join("");

  grid.querySelectorAll(".category-card").forEach((btn) => {
    btn.addEventListener("click", () => {
      $("#quizCategory").value = btn.dataset.category;
      $("#quizDifficulty").value = "all";
      // 個別分野を選択した場合は除外設定を無視して出題する
      $("#skipMasteredToggle").checked = false;
      navigateTo("quiz");
      startQuiz();
    });
  });
}

function initMasteredBulkButtons() {
  $("#masteredAllBtn").addEventListener("click", () => {
    if (!confirm("全分野を習得済みにすると、「習得済みを除外」ON時に出題対象が無くなります。よろしいですか？")) return;
    const set = new Set(CATEGORIES.map((c) => c.key));
    saveMastered(set);
    renderCategories();
    updateMockRuleCount();
  });
  $("#masteredNoneBtn").addEventListener("click", () => {
    saveMastered(new Set());
    renderCategories();
    updateMockRuleCount();
  });
}

// ------------------------------------------------------------
// 学習ノート
// ------------------------------------------------------------
function renderNotes() {
  const grid = $("#notesGrid");
  grid.innerHTML = STUDY_NOTES.map((n, i) => {
    const hasDetails = !!(n.details && n.details.sections && n.details.sections.length);
    return `
      <article class="note-card ${hasDetails ? "note-card-clickable" : ""}" ${hasDetails ? `data-note-index="${i}" role="button" tabindex="0"` : ""}>
        <div class="note-category">${n.category}</div>
        <h3>${n.title}</h3>
        <p>${n.content}</p>
        ${hasDetails ? `<div class="note-more">詳しく見る →</div>` : ""}
      </article>
    `;
  }).join("");
  grid.querySelectorAll(".note-card-clickable").forEach((el) => {
    el.addEventListener("click", () => openNoteDetail(parseInt(el.dataset.noteIndex, 10)));
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openNoteDetail(parseInt(el.dataset.noteIndex, 10));
      }
    });
  });
}

// ------------------------------------------------------------
// ノート詳細モーダル
// ------------------------------------------------------------
function openNoteDetail(index) {
  const n = STUDY_NOTES[index];
  if (!n || !n.details) return;

  $("#noteDetailCategory").textContent = n.category;
  $("#noteDetailTitle").textContent = n.title;

  const illuEl = $("#noteDetailIllustration");
  if (n.details.illustration) {
    illuEl.hidden = false;
    illuEl.innerHTML = `
      <svg class="note-illustration" aria-hidden="true">
        <use href="#ill-${n.details.illustration}"></use>
      </svg>
    `;
  } else {
    illuEl.hidden = true;
    illuEl.innerHTML = "";
  }

  $("#noteDetailSections").innerHTML = n.details.sections.map((s) => `
    <section class="note-section">
      <h3>${s.heading}</h3>
      <p>${s.body}</p>
    </section>
  `).join("");

  const modal = $("#noteDetail");
  modal.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeNoteDetail() {
  $("#noteDetail").hidden = true;
  document.body.style.overflow = "";
}

function initNoteDetailModal() {
  const modal = $("#noteDetail");
  modal.addEventListener("click", (e) => {
    if (e.target && e.target.dataset && e.target.dataset.close !== undefined) {
      closeNoteDetail();
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("#noteDetail").hidden) {
      closeNoteDetail();
    }
  });
}

// ------------------------------------------------------------
// 対策問題 (1問ずつ解説付き)
// ------------------------------------------------------------
const quiz = {
  queue: [],
  index: 0,
  correctCount: 0,
  current: null,
  selected: null,
  answered: false,
  review: [],  // 問題別の正誤レコード (結果画面の見直し用)
};

function initQuizControls() {
  const sel = $("#quizCategory");
  sel.innerHTML = `<option value="all">すべての分野</option>` +
    CATEGORIES.map((c) => `<option value="${c.key}">${c.key}</option>`).join("");

  $("#startQuizBtn").addEventListener("click", startQuiz);
  $("#submitAnswerBtn").addEventListener("click", submitAnswer);
  $("#nextQuestionBtn").addEventListener("click", nextQuestion);
  $("#endQuizBtn").addEventListener("click", endQuiz);
  $("#retryQuizBtn").addEventListener("click", startQuiz);
}

function startQuiz() {
  const cat = $("#quizCategory").value;
  const diff = $("#quizDifficulty").value;
  const skipMastered = $("#skipMasteredToggle").checked;

  let pool = QUESTIONS.slice();
  if (cat !== "all") {
    pool = pool.filter((q) => q.category === cat);
  } else if (skipMastered) {
    const mastered = loadMastered();
    pool = pool.filter((q) => !mastered.has(q.category));
  }
  if (diff !== "all") pool = pool.filter((q) => q.difficulty === diff);

  if (pool.length === 0) {
    alert("選択した条件に該当する問題がありません。\n「習得済み分野を除外」を外すか、分野・難易度を変更してください。");
    return;
  }

  quiz.queue = shuffle(pool).slice(0, Math.min(10, pool.length)).map(withShuffledChoices);
  quiz.index = 0;
  quiz.correctCount = 0;
  quiz.review = [];

  $("#quizResult").hidden = true;
  $("#quizArea").hidden = false;
  showCurrentQuestion();
}

function showCurrentQuestion() {
  quiz.current = quiz.queue[quiz.index];
  quiz.selected = null;
  quiz.answered = false;

  $("#quizProgress").textContent = `問題 ${quiz.index + 1} / ${quiz.queue.length}`;
  $("#quizCategoryTag").textContent = quiz.current.category;
  $("#quizDifficultyTag").textContent = quiz.current.difficulty;
  $("#quizQuestion").textContent = quiz.current.question;

  const choicesEl = $("#quizChoices");
  const markers = ["ア", "イ", "ウ", "エ"];
  choicesEl.innerHTML = quiz.current.choices.map((text, i) => `
    <li class="quiz-choice" data-idx="${i}">
      <span class="choice-marker">${markers[i]}</span>
      <span class="choice-text">${text}</span>
    </li>
  `).join("");

  choicesEl.querySelectorAll(".quiz-choice").forEach((el) => {
    el.addEventListener("click", () => {
      if (quiz.answered) return;
      choicesEl.querySelectorAll(".quiz-choice").forEach((c) => c.classList.remove("selected"));
      el.classList.add("selected");
      quiz.selected = parseInt(el.dataset.idx, 10);
      $("#submitAnswerBtn").disabled = false;
    });
  });

  $("#quizFeedback").hidden = true;
  $("#submitAnswerBtn").hidden = false;
  $("#submitAnswerBtn").disabled = true;
  $("#nextQuestionBtn").hidden = true;
}

function submitAnswer() {
  if (quiz.selected === null) return;
  quiz.answered = true;
  const correctIdx = quiz.current.answer;
  const isCorrect = quiz.selected === correctIdx;

  if (isCorrect) quiz.correctCount += 1;
  recordAnswer(quiz.current.category, isCorrect);
  quiz.review.push({ q: quiz.current, sel: quiz.selected, isCorrect });

  $$(".quiz-choice").forEach((el) => {
    const idx = parseInt(el.dataset.idx, 10);
    el.classList.remove("selected");
    el.classList.add("disabled");
    if (idx === correctIdx) {
      el.classList.add("correct");
    } else if (idx === quiz.selected) {
      el.classList.add("incorrect");
    }
  });

  const fb = $("#quizFeedback");
  fb.className = "quiz-feedback " + (isCorrect ? "correct" : "incorrect");
  fb.innerHTML = `
    <div class="feedback-title ${isCorrect ? "correct" : "incorrect"}">
      ${isCorrect ? "◎ 正解" : "× 不正解"}
    </div>
    <p class="feedback-text">${quiz.current.explanation}</p>
  `;
  fb.hidden = false;

  $("#submitAnswerBtn").hidden = true;
  const isLast = quiz.index === quiz.queue.length - 1;
  $("#nextQuestionBtn").hidden = false;
  $("#nextQuestionBtn").textContent = isLast ? "結果を見る →" : "次の問題 →";
}

function nextQuestion() {
  quiz.index += 1;
  if (quiz.index >= quiz.queue.length) {
    showResult();
  } else {
    showCurrentQuestion();
  }
}

function showResult() {
  $("#quizArea").hidden = true;
  const result = $("#quizResult");
  result.hidden = false;

  const total = quiz.queue.length;
  const score = quiz.correctCount;
  const pct = Math.round((score / total) * 100);

  $("#resultScore").textContent = `${score} / ${total} (${pct}%)`;

  let msg;
  if (pct === 100) msg = "完璧です！この調子で他の分野にも挑戦しましょう。";
  else if (pct >= 80) msg = "素晴らしい正答率です。合格圏内の実力です。";
  else if (pct >= 60) msg = "合格水準に近づいています。間違えた問題の解説を復習しましょう。";
  else if (pct >= 40) msg = "もう少し。該当分野の学習ノートで要点を確認しましょう。";
  else msg = "まずは学習ノートで基礎を固めてから再チャレンジしましょう。";
  $("#resultMessage").textContent = msg;

  // 問題別の見直し
  const markers = ["ア", "イ", "ウ", "エ"];
  const reviewHtml = quiz.review.map((r, i) => {
    const ans = r.sel === null ? "未回答" : markers[r.sel];
    const correctMark = markers[r.q.answer];
    const open = r.isCorrect ? "" : "open";
    return `
      <details class="mock-review-item ${r.isCorrect ? "correct" : "incorrect"}" ${open}>
        <summary>
          <span class="review-no">Q${i + 1}</span>
          <span class="review-cat chip">${r.q.category}</span>
          <span class="review-status">${r.isCorrect ? "◎ 正解" : "× 不正解"}</span>
          <span class="review-summary-text">${r.q.question}</span>
        </summary>
        <div class="review-body">
          <p><strong>あなたの回答:</strong> ${ans} / <strong>正解:</strong> ${correctMark}</p>
          <p class="feedback-text">${r.q.explanation}</p>
        </div>
      </details>
    `;
  }).join("");
  $("#quizResultReview").innerHTML = reviewHtml;
}

function endQuiz() {
  if (quiz.queue.length === 0 || !confirm("セッションを終了しますか？")) return;
  $("#quizArea").hidden = true;
  $("#quizResult").hidden = true;
}

// ------------------------------------------------------------
// 模擬試験 (タイマー付き)
// ------------------------------------------------------------
const mock = {
  queue: [],
  answers: [],
  index: 0,
  remaining: MOCK_TIME_SECONDS,
  timerId: null,
  running: false,
};

function initMockControls() {
  $("#startMockBtn").addEventListener("click", startMock);
  $("#mockPrevBtn").addEventListener("click", () => mockGoto(mock.index - 1));
  $("#mockNextBtn").addEventListener("click", () => mockGoto(mock.index + 1));
  $("#mockSubmitBtn").addEventListener("click", () => finishMock(false));
  $("#mockAbortBtn").addEventListener("click", abortMock);
  $("#retryMockBtn").addEventListener("click", resetMockIntro);
  $("#mockSkipMastered").addEventListener("change", updateMockRuleCount);
  $("#clearMockHistoryBtn").addEventListener("click", clearMockHistory);
  updateMockRuleCount();
}

function updateMockRuleCount() {
  const toggle = document.getElementById("mockSkipMastered");
  const skipMastered = toggle ? toggle.checked : true;
  let pool = QUESTIONS;
  if (skipMastered) {
    const mastered = loadMastered();
    pool = QUESTIONS.filter((q) => !mastered.has(q.category));
  }
  const n = Math.min(MOCK_QUESTION_COUNT, pool.length);
  const el = document.getElementById("mockRuleCount");
  if (el) el.textContent = `${n}問`;
}

function resetMockIntro() {
  stopMockTimer();
  mock.running = false;
  $("#mockIntro").hidden = false;
  $("#mockArea").hidden = true;
  $("#mockResult").hidden = true;
  updateMockRuleCount();
  renderMockHistory();
}

function startMock() {
  const skipMastered = $("#mockSkipMastered").checked;

  let pool = QUESTIONS.slice();
  if (skipMastered) {
    const mastered = loadMastered();
    pool = pool.filter((q) => !mastered.has(q.category));
  }

  if (pool.length === 0) {
    alert("出題できる問題がありません。「分野別」ページで習得済みチェックを見直してください。");
    return;
  }

  const target = Math.min(MOCK_QUESTION_COUNT, pool.length);
  mock.queue = shuffle(pool).slice(0, target).map(withShuffledChoices);
  mock.answers = new Array(target).fill(null);
  mock.index = 0;
  mock.remaining = MOCK_TIME_SECONDS;
  mock.running = true;

  $("#mockIntro").hidden = true;
  $("#mockResult").hidden = true;
  $("#mockArea").hidden = false;

  renderMockQuestion();
  renderMockGrid();
  updateMockTimerDisplay();
  startMockTimer();
}

function startMockTimer() {
  stopMockTimer();
  mock.timerId = setInterval(() => {
    mock.remaining -= 1;
    updateMockTimerDisplay();
    if (mock.remaining <= 0) {
      finishMock(true);
    }
  }, 1000);
}

function stopMockTimer() {
  if (mock.timerId !== null) {
    clearInterval(mock.timerId);
    mock.timerId = null;
  }
}

function updateMockTimerDisplay() {
  const el = $("#mockTimer");
  if (!el) return;
  el.textContent = formatTime(Math.max(0, mock.remaining));
  el.classList.toggle("warn", mock.remaining <= MOCK_WARN_SECONDS && mock.remaining > 0);
  el.classList.toggle("over", mock.remaining <= 0);
}

function renderMockQuestion() {
  const q = mock.queue[mock.index];
  if (!q) return;

  const answeredCount = mock.answers.filter((v) => v !== null).length;
  $("#mockProgressText").textContent = `問題 ${mock.index + 1} / ${mock.queue.length}`;
  $("#mockAnsweredText").textContent = `回答済み ${answeredCount} / ${mock.queue.length}`;

  $("#mockQuestion").innerHTML = `
    <div class="mock-category-tag chip chip-accent">${q.category}</div>
    <h3 class="quiz-question">${q.question}</h3>
  `;

  const markers = ["ア", "イ", "ウ", "エ"];
  const selected = mock.answers[mock.index];
  const choicesEl = $("#mockChoices");
  choicesEl.innerHTML = q.choices.map((text, i) => `
    <li class="quiz-choice ${selected === i ? "selected" : ""}" data-idx="${i}">
      <span class="choice-marker">${markers[i]}</span>
      <span class="choice-text">${text}</span>
    </li>
  `).join("");
  choicesEl.querySelectorAll(".quiz-choice").forEach((el) => {
    el.addEventListener("click", () => {
      const idx = parseInt(el.dataset.idx, 10);
      mock.answers[mock.index] = idx;
      renderMockQuestion();
      renderMockGrid();
    });
  });

  $("#mockPrevBtn").disabled = mock.index === 0;
  $("#mockNextBtn").disabled = mock.index === mock.queue.length - 1;
}

function renderMockGrid() {
  const grid = $("#mockQuestionGrid");
  grid.innerHTML = mock.queue.map((_, i) => {
    const answered = mock.answers[i] !== null;
    const current = i === mock.index;
    return `
      <button class="mock-grid-cell ${answered ? "answered" : ""} ${current ? "current" : ""}" data-idx="${i}">
        ${i + 1}
      </button>
    `;
  }).join("");
  grid.querySelectorAll(".mock-grid-cell").forEach((cell) => {
    cell.addEventListener("click", () => mockGoto(parseInt(cell.dataset.idx, 10)));
  });
}

function mockGoto(i) {
  if (i < 0 || i >= mock.queue.length) return;
  mock.index = i;
  renderMockQuestion();
  renderMockGrid();
}

function abortMock() {
  if (!confirm("模擬試験を中断します。回答は破棄されますがよろしいですか？")) return;
  resetMockIntro();
}

function finishMock(timeOver) {
  if (!mock.running) return;
  if (!timeOver) {
    const unanswered = mock.answers.filter((v) => v === null).length;
    if (unanswered > 0) {
      if (!confirm(`未回答が ${unanswered} 問あります。採点しますか？`)) return;
    }
  }
  mock.running = false;
  stopMockTimer();

  let correct = 0;
  const breakdown = {};
  const review = mock.queue.map((q, i) => {
    const sel = mock.answers[i];
    const isCorrect = sel !== null && sel === q.answer;
    if (isCorrect) correct += 1;
    recordAnswer(q.category, isCorrect);
    if (!breakdown[q.category]) breakdown[q.category] = { total: 0, correct: 0 };
    breakdown[q.category].total += 1;
    if (isCorrect) breakdown[q.category].correct += 1;
    return { q, sel, isCorrect };
  });

  const total = mock.queue.length;
  const pct = Math.round((correct / total) * 100);
  const elapsed = MOCK_TIME_SECONDS - Math.max(0, mock.remaining);
  const unanswered = mock.answers.filter((v) => v === null).length;

  // 履歴に保存
  pushMockHistory({
    date: new Date().toISOString(),
    score: correct,
    total,
    pct,
    elapsed,
    unanswered,
    timeOver,
    breakdown,
  });

  $("#mockArea").hidden = true;
  $("#mockResult").hidden = false;
  $("#mockResultScore").textContent = `${correct} / ${total} (${pct}%)`;

  $("#mockResultMeta").innerHTML = `
    <span class="chip">所要時間: ${formatTime(elapsed)}</span>
    <span class="chip">未回答: ${unanswered}問</span>
    ${timeOver ? `<span class="chip chip-warn">時間切れで終了</span>` : ""}
  `;

  let msg;
  if (pct >= 80) msg = "合格ラインを大きく超えています。この調子で本番に臨みましょう。";
  else if (pct >= 60) msg = "合格水準 (6割) に到達。間違えた問題を分野別で復習すればより盤石に。";
  else if (pct >= 40) msg = "合格まであと一歩。要対策分野の学習ノートと対策問題を重点的に。";
  else msg = "まずは学習ノートで基礎を固め、分野別に対策問題を周回しましょう。";
  $("#mockResultMessage").textContent = msg;

  const markers = ["ア", "イ", "ウ", "エ"];
  $("#mockResultBreakdown").innerHTML = Object.entries(breakdown).map(([cat, s]) => {
    const r = Math.round((s.correct / s.total) * 100);
    return `
      <div class="stat-row">
        <div class="stat-row-name">${cat}</div>
        <div class="stat-bar"><div class="stat-bar-fill" style="width: ${r}%"></div></div>
        <div class="stat-row-value">${s.correct} / ${s.total} (${r}%)</div>
      </div>
    `;
  }).join("");

  $("#mockResultReview").innerHTML = review.map((r, i) => {
    const ans = r.sel === null ? "未回答" : markers[r.sel];
    const correctMark = markers[r.q.answer];
    return `
      <details class="mock-review-item ${r.isCorrect ? "correct" : "incorrect"}">
        <summary>
          <span class="review-no">Q${i + 1}</span>
          <span class="review-cat chip">${r.q.category}</span>
          <span class="review-status">${r.isCorrect ? "◎ 正解" : "× 不正解"}</span>
          <span class="review-summary-text">${r.q.question}</span>
        </summary>
        <div class="review-body">
          <p><strong>あなたの回答:</strong> ${ans} / <strong>正解:</strong> ${correctMark}</p>
          <p class="feedback-text">${r.q.explanation}</p>
        </div>
      </details>
    `;
  }).join("");
}

function renderMockHistory() {
  const sec = $("#mockHistorySection");
  const list = $("#mockHistoryList");
  const hist = loadMockHistory();
  if (hist.length === 0) {
    sec.hidden = true;
    return;
  }
  sec.hidden = false;
  list.innerHTML = hist.map((h, i) => {
    const flag = h.timeOver ? `<span class="chip chip-warn">時間切れ</span>` : "";
    const scoreClass = h.pct >= 60 ? "pass" : "";
    return `
      <div class="mock-history-item">
        <div class="mock-history-no">#${hist.length - i}</div>
        <div class="mock-history-main">
          <div class="mock-history-score ${scoreClass}">${h.score} / ${h.total} (${h.pct}%)</div>
          <div class="mock-history-meta">
            <span>${formatDateTime(h.date)}</span>
            <span>所要 ${formatTime(h.elapsed)}</span>
            ${h.unanswered > 0 ? `<span>未回答 ${h.unanswered}問</span>` : ""}
            ${flag}
          </div>
        </div>
        <div class="mock-history-bar">
          <div class="mock-history-bar-fill ${scoreClass}" style="width: ${h.pct}%"></div>
        </div>
      </div>
    `;
  }).join("");
}

function clearMockHistory() {
  if (!confirm("模擬試験の受験履歴をすべて削除します。この操作は取り消せません。")) return;
  localStorage.removeItem(LS_MOCK_HIST);
  renderMockHistory();
}

// ------------------------------------------------------------
// 成績
// ------------------------------------------------------------
function renderStats() {
  const stats = loadStats();
  const mastered = loadMastered();
  const totals = Object.values(stats).reduce(
    (acc, s) => ({ total: acc.total + s.total, correct: acc.correct + s.correct }),
    { total: 0, correct: 0 }
  );

  $("#statTotal").textContent = totals.total;
  $("#statCorrect").textContent = totals.correct;
  $("#statRate").textContent = totals.total === 0 ? "—" : `${Math.round((totals.correct / totals.total) * 100)}%`;

  const breakdown = $("#statsBreakdown");
  const entries = CATEGORIES
    .map((c) => ({ name: c.key, mastered: mastered.has(c.key), s: stats[c.key] }))
    .filter((e) => e.s && e.s.total > 0);

  if (entries.length === 0) {
    breakdown.innerHTML = `<div class="stats-empty">まだ回答がありません。問題演習を解くと分野別の正答率がここに表示されます。</div>`;
    return;
  }

  breakdown.innerHTML = entries.map((e) => {
    const rate = Math.round((e.s.correct / e.s.total) * 100);
    return `
      <div class="stat-row">
        <div class="stat-row-name">${e.name}${e.mastered ? ` <span class="mini-badge">習得済み</span>` : ""}</div>
        <div class="stat-bar"><div class="stat-bar-fill" style="width: ${rate}%"></div></div>
        <div class="stat-row-value">${e.s.correct} / ${e.s.total} (${rate}%)</div>
      </div>
    `;
  }).join("");
}

function initStatsPage() {
  $("#resetStatsBtn").addEventListener("click", () => {
    if (!confirm("保存されている成績をすべて削除しますか？この操作は取り消せません。")) return;
    localStorage.removeItem(LS_STATS);
    renderStats();
  });
}

// ------------------------------------------------------------
// キーボードショートカット
// ------------------------------------------------------------
// 1-4: 選択肢を選ぶ
// Enter: 回答する / 次へ進む
// ← / →: 模擬試験で問題間移動
function initKeyboardShortcuts() {
  document.addEventListener("keydown", (e) => {
    // フォーム要素上では無効化
    if (e.target && e.target.matches && e.target.matches("input, select, textarea, button")) return;

    const quizView = document.getElementById("view-quiz");
    const mockView = document.getElementById("view-mock");
    const quizActive = quizView && quizView.classList.contains("active") && !$("#quizArea").hidden;
    const mockActive = mockView && mockView.classList.contains("active") && !$("#mockArea").hidden;
    if (!quizActive && !mockActive) return;

    const digit = { "1": 0, "2": 1, "3": 2, "4": 3 }[e.key];

    if (quizActive) {
      if (digit !== undefined && !quiz.answered) {
        const choices = document.querySelectorAll("#quizChoices .quiz-choice");
        if (choices[digit]) {
          choices[digit].click();
          e.preventDefault();
        }
      } else if (e.key === "Enter") {
        if (!quiz.answered && quiz.selected !== null) {
          $("#submitAnswerBtn").click();
          e.preventDefault();
        } else if (quiz.answered) {
          $("#nextQuestionBtn").click();
          e.preventDefault();
        }
      }
      return;
    }

    if (mockActive) {
      if (digit !== undefined) {
        const choices = document.querySelectorAll("#mockChoices .quiz-choice");
        if (choices[digit]) {
          choices[digit].click();
          e.preventDefault();
        }
      } else if (e.key === "ArrowLeft") {
        mockGoto(mock.index - 1);
        e.preventDefault();
      } else if (e.key === "ArrowRight") {
        mockGoto(mock.index + 1);
        e.preventDefault();
      }
    }
  });
}

// ------------------------------------------------------------
// 離脱警告 (模擬試験中)
// ------------------------------------------------------------
function initBeforeUnloadGuard() {
  window.addEventListener("beforeunload", (e) => {
    if (mock.running) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
}

// ------------------------------------------------------------
// データロード & 起動
// ------------------------------------------------------------
async function loadData() {
  const [q, c, n] = await Promise.all([
    fetch("./data/questions.json").then((r) => { if (!r.ok) throw new Error("questions.json"); return r.json(); }),
    fetch("./data/categories.json").then((r) => { if (!r.ok) throw new Error("categories.json"); return r.json(); }),
    fetch("./data/notes.json").then((r) => { if (!r.ok) throw new Error("notes.json"); return r.json(); }),
  ]);
  QUESTIONS = q;
  CATEGORIES = c;
  STUDY_NOTES = n;
}

function showLoadError(err) {
  const el = $("#loadError");
  if (!el) return;
  el.hidden = false;
  $("#loadErrorDetail").textContent = String(err && err.message ? err.message : err);
  $$(".view").forEach((v) => v.classList.remove("active"));
}

document.addEventListener("DOMContentLoaded", async () => {
  initTheme();
  const loading = document.getElementById("initialLoading");
  try {
    if (loading) loading.hidden = false;
    await loadData();
  } catch (err) {
    showLoadError(err);
    if (loading) loading.hidden = true;
    return;
  } finally {
    if (loading) loading.hidden = true;
  }
  bindNavigation();
  initQuizControls();
  initMockControls();
  initStatsPage();
  initMasteredBulkButtons();
  initKeyboardShortcuts();
  initBeforeUnloadGuard();
  initNoteDetailModal();

  renderCategories();
  renderNotes();

  // データロード完了フラグ (E2E用)
  document.documentElement.dataset.appReady = "true";

  const VALID_VIEWS = ["home", "quiz", "mock", "category", "notes", "stats"];
  const resolveHash = () => {
    const h = window.location.hash.replace("#", "");
    return VALID_VIEWS.includes(h) ? h : "home";
  };
  navigateTo(resolveHash());

  // ブラウザ戻る/進む・ハッシュ直指定でも View を切り替え
  window.addEventListener("hashchange", () => navigateTo(resolveHash()));
});
