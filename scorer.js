const STORAGE_KEY = "dartsMatchState";
const LIMITS = {
  MAX_TURN_SCORE: 180,
  MAX_DARTS_PER_TURN: 3,
  CHECKOUT_MIN: 2,
  CHECKOUT_MAX: 170,
  CHECKOUT_ROUTE_SLOTS: 1,
  RECENT_TURNS_VISIBLE: 10,
};
const TURN_DISPLAY_TEXT = {
  LEG_DONE: "Leg done",
  BUST: "Bust",
  OUT: "Out",
};

function readState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function buildFallbackState() {
  return {
    startScore: 501,
    players: ["Player 1", "Player 2"],
    scores: [501, 501],
    wins: [0, 0],
    currentPlayer: 0,
    legStarter: 0,
    mugsAwayStarter: null,
    history: [],
    over: false,
    lastWinner: null,
  };
}

const state = (() => {
  const saved = readState();
  if (!saved) return buildFallbackState();
  return {
    ...buildFallbackState(),
    ...saved,
  };
})();

let mode = "total";
let totalInput = "0";
let dartSegment = "20";
let dartMultiplier = 1;
let currentDarts = [];

const els = {
  scoreboard: document.getElementById("scoreboard"),
  checkoutRoutesList: document.getElementById("checkoutRoutesList"),
  undoBtn: document.getElementById("undoBtn"),
  modeSwitch: document.getElementById("modeSwitch"),
  turnValue: document.getElementById("turnValue"),
  turnRemainingText: document.getElementById("turnRemainingText"),
  turnMetaText: document.getElementById("turnMetaText"),
  totalEntryPanel: document.getElementById("totalEntryPanel"),
  dartEntryPanel: document.getElementById("dartEntryPanel"),
  totalKeypad: document.getElementById("totalKeypad"),
  multiplierButtons: document.getElementById("multiplierButtons"),
  segmentGrid: document.getElementById("segmentGrid"),
  submitTurnBtn: document.getElementById("submitTurnBtn"),
  nextLegBtn: document.getElementById("nextLegBtn"),
  feedbackText: document.getElementById("feedbackText"),
  historyPanel: document.querySelector(".history-collapsible"),
  lastPlayer: document.getElementById("lastPlayer"),
  lastResult: document.getElementById("lastResult"),
  historyList: document.getElementById("historyList"),
};

function setFeedback(text, type = "error") {
  els.feedbackText.textContent = text;
  els.feedbackText.className = type === "win" ? "feedback win" : "feedback";
}

function clearFeedback() {
  setFeedback("");
}

function getCurrentPlayerScore() {
  return state.scores[state.currentPlayer];
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function isStandardNumberSegment(segment) {
  const value = Number.parseInt(segment, 10);
  return Number.isInteger(value) && value >= 1 && value <= 20;
}

function dartLabelForSelection(segment, multiplier) {
  if (segment === "outer") return "25";
  if (segment === "bull") return "BULL";

  const number = Number.parseInt(segment, 10);
  if (multiplier === 1) return `S${number}`;
  if (multiplier === 2) return `D${number}`;
  return `T${number}`;
}

function renderScoreboard() {
  const cards = state.players
    .map((name, index) => {
      const score = state.scores[index];
      const wins = state.wins[index] || 0;
      const active = index === state.currentPlayer && !state.over;

      return `
        <article class="player-card ${active ? "active" : ""}" data-player-index="${index}">
          <div class="player-meta">
            <div class="player-name">${name}</div>
            <div class="player-status">Legs won: ${wins}</div>
          </div>
          <div class="player-score">${score}</div>
        </article>
      `;
    })
    .join("");

  els.scoreboard.innerHTML = cards;
}

function turnResult(turn) {
  if (turn.win) return `Out ${turn.score}`;
  if (turn.bust) return `Bust (${turn.score})`;
  return String(turn.score);
}

function renderHistory() {
  const recent = state.history.slice(-LIMITS.RECENT_TURNS_VISIBLE).reverse();
  const last = recent[0];
  els.lastPlayer.textContent = last?.player ?? "";
  els.lastResult.textContent = last ? ` · ${turnResult(last)}` : "";

  if (!last) {
    els.historyList.innerHTML = "<li>No turns yet.</li>";
    return;
  }

  els.historyList.replaceChildren(...recent.map((turn) => {
    const row = document.createElement("li");
    const player = document.createElement("strong");
    const result = document.createElement("strong");
    const remaining = document.createElement("span");
    player.textContent = turn.player;
    result.textContent = turnResult(turn);
    remaining.textContent = turn.win ? turn.finishLabel : `${turn.previous} → ${turn.next}`;
    row.append(player, result, remaining);
    return row;
  }));
}

const PRO_CHECKOUT_LOOKUP = Object.freeze(
  PRO_CHECKOUT_TABLE.reduce((acc, entry) => {
    const routes = Array.isArray(entry.routes)
      ? entry.routes
          .filter((route) => Array.isArray(route) && route.length > 0)
          .map((route) => route.join(" "))
          .slice(0, LIMITS.CHECKOUT_ROUTE_SLOTS)
      : [];

    acc[entry.score] = routes;
    return acc;
  }, {})
);

function buildCheckoutRoutes(score) {
  if (score < LIMITS.CHECKOUT_MIN || score > LIMITS.CHECKOUT_MAX) return [];
  return PRO_CHECKOUT_LOOKUP[score] || [];
}

function getPendingTurnScore() {
  if (mode === "total") {
    const value = Number.parseInt(totalInput, 10);
    return Number.isFinite(value) ? value : 0;
  }

  return currentDarts.reduce((sum, d) => sum + d.value, 0);
}

function getProvisionalRemaining() {
  return getCurrentPlayerScore() - getPendingTurnScore();
}

function updateTurnRemainingDisplay() {
  if (state.over) {
    els.turnRemainingText.textContent = TURN_DISPLAY_TEXT.LEG_DONE;
    return;
  }

  const remaining = getProvisionalRemaining();
  if (remaining < 0 || remaining === 1) {
    els.turnRemainingText.textContent = TURN_DISPLAY_TEXT.BUST;
    return;
  }

  if (remaining === 0) {
    els.turnRemainingText.textContent = TURN_DISPLAY_TEXT.OUT;
    return;
  }

  els.turnRemainingText.textContent = `Left ${remaining}`;
}

function renderCheckoutGuide() {
  const [route] = state.over ? [] : buildCheckoutRoutes(getProvisionalRemaining());
  els.checkoutRoutesList.hidden = !route;
  els.checkoutRoutesList.innerHTML = route ? `<li><strong>${route}</strong></li>` : "";
}

function renderMode() {
  const modeButtons = [...els.modeSwitch.querySelectorAll(".mode")];
  modeButtons.forEach((btn) => {
    const active = btn.dataset.mode === mode;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  });

  els.totalEntryPanel.hidden = mode !== "total";
  els.dartEntryPanel.hidden = mode !== "dart";
  els.turnMetaText.hidden = mode !== "dart";
}

function updateTotalInput(value) {
  const safe = clamp(value, 0, LIMITS.MAX_TURN_SCORE);
  totalInput = String(safe);
  els.turnValue.textContent = totalInput;
  updateTurnRemainingDisplay();
  renderCheckoutGuide();
}

function updateMultiplierAvailability() {
  const allowMultiplier = isStandardNumberSegment(dartSegment);
  const buttons = [...els.multiplierButtons.querySelectorAll(".mult")];

  buttons.forEach((btn) => {
    const mult = Number.parseInt(btn.dataset.mult, 10);
    btn.disabled = !allowMultiplier && mult > 1;
  });

  if (!allowMultiplier) {
    dartMultiplier = 1;
  }
}

function updateDartPreview() {
  updateMultiplierAvailability();

  const buttons = [...els.multiplierButtons.querySelectorAll(".mult")];
  buttons.forEach((btn) => {
    const active = Number(btn.dataset.mult) === dartMultiplier;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
}

function updateDartTurnDisplay() {
  const lastDart = currentDarts.at(-1);
  for (const button of els.segmentGrid.querySelectorAll("button")) {
    button.classList.toggle("active", button.dataset.segment === lastDart?.segment);
  }

  if (!currentDarts.length) {
    els.turnValue.textContent = "0";
    els.turnMetaText.hidden = false;
    els.turnMetaText.textContent = "Tap up to 3 dart segments";
    updateTurnRemainingDisplay();
    renderCheckoutGuide();
    return;
  }

  const labels = currentDarts.map((d) => d.label).join("  |  ");
  const total = currentDarts.reduce((sum, d) => sum + d.value, 0);
  els.turnValue.textContent = String(total);
  els.turnMetaText.hidden = false;
  els.turnMetaText.textContent = labels;
  updateTurnRemainingDisplay();
  renderCheckoutGuide();
}

function pushHistory(entry) {
  state.history.push(entry);
}

function rotatePlayer() {
  state.currentPlayer = (state.currentPlayer + 1) % state.players.length;
}

function setCurrentPlayer(index) {
  if (!Number.isFinite(index) || index < 0 || index >= state.players.length) return;
  if (state.over) {
    setFeedback("Leg finished. Start next leg.");
    return;
  }
  if (state.currentPlayer === index) return;

  state.currentPlayer = index;
  state.mugsAwayStarter = null;
  resetTurnEntry();
  clearFeedback();
  renderAll();
}

function getTurnPayload() {
  if (mode === "total") {
    const score = Number.parseInt(totalInput, 10);
    if (!Number.isFinite(score) || score < 0 || score > LIMITS.MAX_TURN_SCORE) {
      return { error: `Enter a valid total between 0 and ${LIMITS.MAX_TURN_SCORE}.` };
    }

    return {
      score,
      finishLabel: `Total ${score}`,
      detail: `Total ${score}`,
    };
  }

  if (!currentDarts.length) {
    return { error: "Add at least one dart in dart mode." };
  }

  const score = currentDarts.reduce((sum, d) => sum + d.value, 0);
  const last = currentDarts[currentDarts.length - 1];

  return {
    score,
    finishDouble: last.isDouble,
    finishLabel: last.label,
    detail: currentDarts.map((d) => d.label).join(" "),
  };
}

function resetTurnEntry() {
  totalInput = "0";
  currentDarts = [];
  dartSegment = "20";
  dartMultiplier = 1;
  updateTotalInput(0);
  updateDartPreview();
  updateDartTurnDisplay();
}

function updateUndoButtonState() {
  const hasPendingDartEdits = mode === "dart" && currentDarts.length > 0;
  els.undoBtn.disabled = !hasPendingDartEdits && state.history.length === 0;
  els.undoBtn.textContent = hasPendingDartEdits ? "Undo Dart" : "Undo";
}

function submitTurn() {
  clearFeedback();

  if (state.over) {
    setFeedback("Leg finished. Start next leg.");
    return;
  }

  const payload = getTurnPayload();
  if (payload.error) {
    setFeedback(payload.error);
    return;
  }

  const player = state.currentPlayer;
  const previous = state.scores[player];
  const next = previous - payload.score;

  const baseline = {
    playerIndex: player,
    player: state.players[player],
    previous,
    score: payload.score,
    next,
    mode,
    detail: payload.detail,
    finishLabel: payload.finishLabel,
    prevOver: state.over,
    prevCurrentPlayer: state.currentPlayer,
    prevScores: [...state.scores],
    prevWins: [...state.wins],
    prevLastWinner: state.lastWinner,
    prevMugsAwayStarter: state.mugsAwayStarter,
  };

  if (next < 0 || next === 1) {
    pushHistory({ ...baseline, bust: true, win: false, next: previous });
    rotatePlayer();
    resetTurnEntry();
    setFeedback(next === 1 ? "Bust on 1 (double-out required)." : "Bust. Score stays the same.");
    renderAll();
    return;
  }

  if (mode === "dart" && next === 0 && !payload.finishDouble) {
    pushHistory({ ...baseline, bust: true, win: false, next: previous });
    rotatePlayer();
    resetTurnEntry();
    setFeedback("Bust. Finishing dart must be a double or bull.");
    renderAll();
    return;
  }

  state.scores[player] = next;

  if (next === 0) {
    state.over = true;
    state.lastWinner = player;
    state.wins[player] = (state.wins[player] || 0) + 1;
    pushHistory({ ...baseline, bust: false, win: true, next: 0 });
    setFeedback(`${state.players[player]} wins the leg.`, "win");
    resetTurnEntry();
    renderAll();
    return;
  }

  pushHistory({ ...baseline, bust: false, win: false });
  rotatePlayer();
  resetTurnEntry();
  renderAll();
}

function undoTurn() {
  if (mode === "dart" && currentDarts.length > 0) {
    currentDarts.pop();
    updateDartTurnDisplay();
    updateUndoButtonState();
    clearFeedback();
    return;
  }

  const last = state.history.pop();
  if (!last) return;

  state.over = last.prevOver;
  state.currentPlayer = last.prevCurrentPlayer;
  state.scores = [...last.prevScores];
  state.wins = [...last.prevWins];
  state.lastWinner = last.prevLastWinner;
  state.mugsAwayStarter =
    typeof last.prevMugsAwayStarter === "number" ? last.prevMugsAwayStarter : null;

  writeState(state);
  clearFeedback();
  renderAll();
}

function startNextLeg() {
  const previousWinner = state.lastWinner;
  let starter = (state.legStarter + 1) % state.players.length;
  let mugsAwayStarter = null;

  if (state.players.length === 2 && typeof previousWinner === "number") {
    const loser = previousWinner === 0 ? 1 : 0;
    starter = loser;
    mugsAwayStarter = starter;
  }

  state.legStarter = starter;
  state.currentPlayer = starter;
  state.mugsAwayStarter = mugsAwayStarter;
  state.scores = [state.startScore, state.startScore];
  state.over = false;
  state.lastWinner = null;
  state.history = [];
  writeState(state);
  resetTurnEntry();
  clearFeedback();
  renderAll();
}

function handleTotalKey(key) {
  if (key === "clear") {
    updateTotalInput(0);
    clearFeedback();
    return;
  }

  if (key === "back") {
    clearFeedback();
    if (totalInput.length <= 1) {
      updateTotalInput(0);
    } else {
      updateTotalInput(Number.parseInt(totalInput.slice(0, -1), 10));
    }
    return;
  }

  const candidate = totalInput === "0" ? key : `${totalInput}${key}`;
  const value = Number.parseInt(candidate, 10);
  if (value > LIMITS.MAX_TURN_SCORE) {
    setFeedback(`Max turn score is ${LIMITS.MAX_TURN_SCORE}.`);
    return;
  }

  updateTotalInput(value);
  clearFeedback();
}

function addDart() {
  if (currentDarts.length >= LIMITS.MAX_DARTS_PER_TURN) {
    setFeedback(`A turn can contain at most ${LIMITS.MAX_DARTS_PER_TURN} darts.`);
    return;
  }

  let value = 0;
  let label = "MISS";
  let isDouble = false;

  if (dartSegment === "outer") {
    value = 25;
    label = "25";
  } else if (dartSegment === "bull") {
    value = 50;
    label = "BULL";
    isDouble = true;
  } else {
    const number = Number.parseInt(dartSegment, 10);
    value = number * dartMultiplier;
    label = dartLabelForSelection(dartSegment, dartMultiplier);
    isDouble = dartMultiplier === 2;
  }

  currentDarts.push({ segment: dartSegment, multiplier: dartMultiplier, value, label, isDouble });
  updateDartTurnDisplay();
  updateUndoButtonState();
  clearFeedback();
}

function renderAll() {
  renderScoreboard();
  renderHistory();
  updateTurnRemainingDisplay();
  renderCheckoutGuide();
  renderMode();

  updateUndoButtonState();
  els.submitTurnBtn.hidden = state.over;
  els.submitTurnBtn.disabled = state.over;
  els.nextLegBtn.hidden = !state.over;
  writeState(state);
}

function bindEvents() {
  document.querySelector(".history-backdrop").addEventListener("click", () => {
    els.historyPanel.open = false;
  });
  els.historyPanel.addEventListener("toggle", () => {
    els.historyList.scrollTop = 0;
  });


  els.modeSwitch.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button || !button.dataset.mode) return;
    mode = button.dataset.mode;
    clearFeedback();
    renderMode();
    if (mode === "total") {
      updateTotalInput(Number(totalInput));
      els.turnMetaText.hidden = true;
    } else {
      updateDartTurnDisplay();
    }
    updateUndoButtonState();
  });

  els.totalKeypad.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    handleTotalKey(button.dataset.key || "");
  });

  els.scoreboard.addEventListener("click", (event) => {
    const card = event.target.closest(".player-card");
    if (!card) return;
    const index = Number.parseInt(card.dataset.playerIndex || "-1", 10);
    setCurrentPlayer(index);
  });

  els.multiplierButtons.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button || button.disabled) {
      if (button?.disabled) {
        setFeedback("Double and triple apply only to 1-20.");
      }
      return;
    }

    dartMultiplier = Number.parseInt(button.dataset.mult || "1", 10);
    updateDartPreview();
    clearFeedback();
  });

  els.segmentGrid.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;

    dartSegment = button.dataset.segment || "20";
    updateDartPreview();
    addDart();
  });

  els.submitTurnBtn.addEventListener("click", submitTurn);
  els.undoBtn.addEventListener("click", undoTurn);
  els.nextLegBtn.addEventListener("click", startNextLeg);

  window.addEventListener("keydown", (event) => {
    if (els.historyPanel.open || els.historyPanel.contains(event.target)) {
      if (event.key === "Escape") els.historyPanel.open = false;
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      if (!state.over) {
        submitTurn();
      } else {
        startNextLeg();
      }
    }
  });
}

function init() {
  bindEvents();
  updateTotalInput(0);
  updateDartPreview();
  updateDartTurnDisplay();
  renderAll();
}

init();
