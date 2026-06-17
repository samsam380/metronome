const bpmInput = document.getElementById("bpm");
const bpmSlider = document.getElementById("bpmSlider");
const beatsPerBarInput = document.getElementById("beatsPerBar");
const beatUnitInput = document.getElementById("beatUnit");
const subdivisionInput = document.getElementById("subdivision");
const accentFirstInput = document.getElementById("accentFirst");
const countInInput = document.getElementById("countIn");
const startStopBtn = document.getElementById("startStop");
const tapTempoBtn = document.getElementById("tapTempo");
const muteBtn = document.getElementById("mute");
const statusEl = document.getElementById("status");
const dotsEl = document.getElementById("dots");
const subdotsEl = document.getElementById("subdots");
const beatText = document.getElementById("beatText");
const barText = document.getElementById("barText");
const practiceModeInput = document.getElementById("practiceMode");
const increaseByInput = document.getElementById("increaseBy");
const everyBarsInput = document.getElementById("everyBars");
const stopAtInput = document.getElementById("stopAt");

let audioCtx = null;
let isPlaying = false;
let isMuted = false;
let timerId = null;
let nextNoteTime = 0;
let currentBeat = 0;
let currentSubdivision = 0;
let currentBar = 1;
let barsSinceIncrease = 0;
let isCountingIn = false;
let tapTimes = [];

const lookahead = 25.0;
const scheduleAheadTime = 0.1;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, Number(value)));
}

function getBpm() {
  return clamp(bpmInput.value, 20, 300);
}

function setBpm(value) {
  const bpm = clamp(value, 20, 300);
  bpmInput.value = bpm;
  bpmSlider.value = bpm;
}

function getBeatsPerBar() {
  return clamp(beatsPerBarInput.value, 1, 16);
}

function getSubdivision() {
  return clamp(subdivisionInput.value, 1, 4);
}

function secondsPerSubdivision() {
  return 60.0 / getBpm() / getSubdivision();
}

function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === "suspended") audioCtx.resume();
}

function playClick(time, isAccent, isSub) {
  if (isMuted) return;

  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = "sine";
  osc.frequency.value = isAccent ? 1320 : isSub ? 660 : 990;

  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(isAccent ? 0.9 : isSub ? 0.22 : 0.48, time + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + (isSub ? 0.035 : 0.055));

  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(time);
  osc.stop(time + 0.07);
}

function scheduleNote(beat, sub, bar, time) {
  const isMainBeat = sub === 0;
  const isAccent = isMainBeat && accentFirstInput.checked && beat === 0;
  playClick(time, isAccent, !isMainBeat);

  const delay = Math.max(0, (time - audioCtx.currentTime) * 1000);
  setTimeout(() => updateVisuals(beat, sub, bar, isAccent), delay);
}

function nextNote() {
  nextNoteTime += secondsPerSubdivision();
  currentSubdivision++;

  if (currentSubdivision >= getSubdivision()) {
    currentSubdivision = 0;
    currentBeat++;
  }

  if (currentBeat >= getBeatsPerBar()) {
    currentBeat = 0;
    currentBar++;
    barsSinceIncrease++;

    if (practiceModeInput.checked && barsSinceIncrease >= clamp(everyBarsInput.value, 1, 64)) {
      barsSinceIncrease = 0;
      const target = clamp(stopAtInput.value, 20, 300);
      const nextBpm = Math.min(target, getBpm() + clamp(increaseByInput.value, 1, 20));
      setBpm(nextBpm);
    }
  }
}

function scheduler() {
  while (nextNoteTime < audioCtx.currentTime + scheduleAheadTime) {
    scheduleNote(currentBeat, currentSubdivision, currentBar, nextNoteTime);
    nextNote();
  }
  timerId = window.setTimeout(scheduler, lookahead);
}

function start() {
  ensureAudio();
  isPlaying = true;
  isCountingIn = countInInput.checked;
  currentBeat = 0;
  currentSubdivision = 0;
  currentBar = 1;
  barsSinceIncrease = 0;
  nextNoteTime = audioCtx.currentTime + 0.06;

  startStopBtn.textContent = "Stop";
  startStopBtn.classList.add("playing");
  statusEl.textContent = isCountingIn ? "Count-in" : "Playing";

  renderDots();

  if (isCountingIn) {
    let count = 0;
    const total = getBeatsPerBar();
    const countInterval = setInterval(() => {
      if (!isPlaying) {
        clearInterval(countInterval);
        return;
      }
      updateVisuals(count, 0, 0, count === 0);
      ensureAudio();
      playClick(audioCtx.currentTime, count === 0, false);
      count++;
      if (count >= total) {
        clearInterval(countInterval);
        statusEl.textContent = "Playing";
        nextNoteTime = audioCtx.currentTime + (60 / getBpm());
        scheduler();
      }
    }, 60000 / getBpm());
  } else {
    scheduler();
  }
}

function stop() {
  isPlaying = false;
  if (timerId) clearTimeout(timerId);
  timerId = null;
  startStopBtn.textContent = "Start";
  startStopBtn.classList.remove("playing");
  statusEl.textContent = "Stopped";
}

function updateVisuals(beat, sub, bar, isAccent) {
  const dots = Array.from(document.querySelectorAll(".dot"));
  const subdots = Array.from(document.querySelectorAll(".subdot"));

  dots.forEach((dot, index) => {
    dot.classList.toggle("active", index === beat && !isAccent);
    dot.classList.toggle("accent", index === beat && isAccent);
  });

  subdots.forEach((dot, index) => {
    dot.classList.toggle("active", index === sub);
  });

  beatText.textContent = `Beat ${beat + 1}`;
  barText.textContent = bar === 0 ? "Count-in" : `Bar ${bar}`;
  document.querySelector(".visualizer").classList.remove("pulse");
  void document.querySelector(".visualizer").offsetWidth;
  document.querySelector(".visualizer").classList.add("pulse");
}

function renderDots() {
  const beats = getBeatsPerBar();
  const subs = getSubdivision();

  dotsEl.innerHTML = "";
  subdotsEl.innerHTML = "";

  for (let i = 0; i < beats; i++) {
    const dot = document.createElement("div");
    dot.className = "dot";
    dotsEl.appendChild(dot);
  }

  for (let i = 0; i < subs; i++) {
    const dot = document.createElement("div");
    dot.className = "subdot";
    subdotsEl.appendChild(dot);
  }

  updateVisuals(0, 0, currentBar, accentFirstInput.checked);
}

function tapTempo() {
  const now = performance.now();
  tapTimes = tapTimes.filter(t => now - t < 2500);
  tapTimes.push(now);

  if (tapTimes.length >= 2) {
    const intervals = [];
    for (let i = 1; i < tapTimes.length; i++) {
      intervals.push(tapTimes[i] - tapTimes[i - 1]);
    }
    const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    setBpm(Math.round(60000 / avg));
  }

  tapTempoBtn.textContent = tapTimes.length < 2 ? "Tap again" : "Tap Tempo";
  setTimeout(() => {
    if (performance.now() - now > 1100) tapTempoBtn.textContent = "Tap Tempo";
  }, 1200);
}

startStopBtn.addEventListener("click", () => isPlaying ? stop() : start());
tapTempoBtn.addEventListener("click", tapTempo);
muteBtn.addEventListener("click", () => {
  isMuted = !isMuted;
  muteBtn.textContent = isMuted ? "Unmute" : "Mute";
  statusEl.textContent = isMuted && isPlaying ? "Muted" : isPlaying ? "Playing" : "Stopped";
});

bpmInput.addEventListener("input", () => setBpm(bpmInput.value));
bpmSlider.addEventListener("input", () => setBpm(bpmSlider.value));

document.getElementById("minus5").addEventListener("click", () => setBpm(getBpm() - 5));
document.getElementById("plus5").addEventListener("click", () => setBpm(getBpm() + 5));

document.querySelectorAll("[data-bpm]").forEach(btn => {
  btn.addEventListener("click", () => setBpm(btn.dataset.bpm));
});

document.querySelectorAll("[data-sig]").forEach(btn => {
  btn.addEventListener("click", () => {
    const [beats, unit] = btn.dataset.sig.split("/");
    beatsPerBarInput.value = beats;
    beatUnitInput.value = unit;
    renderDots();
  });
});

[beatsPerBarInput, beatUnitInput, subdivisionInput, accentFirstInput].forEach(el => {
  el.addEventListener("input", renderDots);
  el.addEventListener("change", renderDots);
});

window.addEventListener("keydown", (event) => {
  if (event.code === "Space") {
    event.preventDefault();
    isPlaying ? stop() : start();
  }
  if (event.key.toLowerCase() === "t") tapTempo();
});

renderDots();
