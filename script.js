
(() => {
  const canvas = document.getElementById('plane');
  const ctx = canvas.getContext('2d');

  // UI
  const diffBtns = Array.from(document.querySelectorAll('.btn.diff'));
  const startRoundBtn = document.getElementById('startRoundBtn');
  const nextBtn = document.getElementById('nextBtn');
  const checkBtn = document.getElementById('checkBtn');
  const resetPointsBtn = document.getElementById('resetPointsBtn');

  const resetViewBtn = document.getElementById('resetViewBtn');
  const zoomInBtn = document.getElementById('zoomInBtn');
  const zoomOutBtn = document.getElementById('zoomOutBtn');
  const snapToGridChk = document.getElementById('snapToGridChk');
  const toggleSolutionBtn = document.getElementById('toggleSolutionBtn');

  const taskText = document.getElementById('taskText');
  const feedback = document.getElementById('feedback');
  const progress = document.getElementById('progress');
  const scoreEl = document.getElementById('score');

  // State
  const DPR = window.devicePixelRatio || 1;
  const view = { centerX: 0, centerY: 0, scale: 60 };
  let points = [
    { x: -2, y: 1, label: 'A', dragging: false },
    { x:  2, y: 3, label: 'B', dragging: false }
  ];
  let isSpaceDown = false;
  let isPanning = false;
  let pointerLast = { x: 0, y: 0 };
  let showSolution = false;

  const difficulties = {
    easy:   { name: 'Lätt',  kRange: [-3, 3], mRange: [-5, 5],  tolerance: { k: 0.01, m: 0.05 }, generator: genIntegerLine },
    medium: { name: 'Medel', kRange: [-3, 3], mRange: [-8, 8],  tolerance: { k: 0.03, m: 0.10 }, generator: genRationalLine },
    hard:   { name: 'Svår',  kRange: [-4, 4], mRange: [-10, 10], tolerance: { k: 0.06, m: 0.15 }, generator: genDecimalLine }
  };

  let currentDiffKey = 'easy';
  let target = { k: 1, m: 0 };
  let round = { active: false, index: 0, total: 10, score: 0, answered: false };

  // Canvas size
  function setCanvasSize() {
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.floor(rect.width * DPR);
    canvas.height = Math.floor(rect.height * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  // World/screen transforms
  function worldToScreen(wx, wy) {
    return {
      x: (wx - view.centerX) * view.scale + canvas.clientWidth / 2,
      y: (view.centerY - wy) * view.scale + canvas.clientHeight / 2
    };
  }
  function screenToWorld(sx, sy) {
    return {
      x: (sx - canvas.clientWidth / 2) / view.scale + view.centerX,
      y: (canvas.clientHeight / 2 - sy) / view.scale + view.centerY
    };
  }

  // Numbers/format
  function formatNumberForTeX(n) {
    return Number(n.toFixed(3)).toString();
  }
  function numberToKString(k) {
    // Always show the coefficient, including 1, -1, 0
    return formatNumberForTeX(k);
  }

  // Task text
  function renderTaskText() {
    const kStr = numberToKString(target.k);
    const sign = target.m >= 0 ? '+ ' : '- ';
    const mStr = formatNumberForTeX(Math.abs(target.m));
    taskText.innerHTML = `Rita linjen &nbsp \( y = ${kStr}x ${sign}${mStr} \)`;
    if (window.typesetMath) window.typesetMath(taskText);
  }

  // Generators
  function randomInt(a, b) { const lo = Math.min(a,b), hi = Math.max(a,b); return Math.floor(Math.random()*(hi-lo+1))+lo; }
  function pickNonZeroInt(min, max) { let v = 0; while (v === 0) v = randomInt(min,max); return v; }
  function genIntegerLine(kRange, mRange) {
    const k = pickNonZeroInt(kRange[0], kRange[1]);
    const m = randomInt(mRange[0], mRange[1]);
    return { k, m };
  }
  function genRationalLine(kRange, mRange) {
    const den = [2,3,4,5][randomInt(0,3)];
    const num = pickNonZeroInt(kRange[0]*den, kRange[1]*den);
    const k = num / den;
    const m = randomInt(mRange[0], mRange[1]);
    return { k, m };
  }
  function genDecimalLine(kRange, mRange) {
    function randStep(min, max, step) {
      const steps = Math.round((max - min) / step);
      return parseFloat((min + randomInt(0, steps) * step).toFixed(2));
    }
    let k = 0;
    while (Math.abs(k) < 0.1) k = randStep(kRange[0], kRange[1], 0.1);
    const m = randStep(mRange[0], mRange[1], 0.5);
    return { k, m };
  }

  // Drawing
  function draw() {
    ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    fillRect(0,0,canvas.clientWidth,canvas.clientHeight,'#09101a');
    drawGrid();
    drawAxes();
    if (showSolution) drawLineKM(target.k, target.m, '#3b82f680', 2);
    drawStudentLine();
    for (const p of points) drawPoint(p);
  }
  function fillRect(x,y,w,h,color){ ctx.save(); ctx.fillStyle=color; ctx.fillRect(x,y,w,h); ctx.restore(); }

  function drawGrid() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const minW = screenToWorld(0, h);
    const maxW = screenToWorld(w, 0);
    const xStart = Math.floor(minW.x), xEnd = Math.ceil(maxW.x);
    const yStart = Math.floor(minW.y), yEnd = Math.ceil(maxW.y);
    ctx.save();
    ctx.strokeStyle = '#1b2434';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = xStart; x <= xEnd; x++) {
      const sx = worldToScreen(x, 0).x; ctx.moveTo(sx+0.5, 0); ctx.lineTo(sx+0.5, h);
    }
    for (let y = yStart; y <= yEnd; y++) {
      const sy = worldToScreen(0, y).y; ctx.moveTo(0, sy+0.5); ctx.lineTo(w, sy+0.5);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawAxes() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const y0 = worldToScreen(0, 0).y;
    const x0 = worldToScreen(0, 0).x;
    line(0, y0, w, y0, '#64748b', 2);
    line(x0, 0, x0, h, '#64748b', 2);

    ctx.save();
    ctx.fillStyle = '#9ca3af';
    ctx.font = '12px system-ui';
    const minW = screenToWorld(0, h);
    const maxW = screenToWorld(w, 0);
    const xs = Math.ceil(minW.x), xe = Math.floor(maxW.x);
    for (let x = xs; x <= xe; x++) { if (x===0) continue; const p = worldToScreen(x,0); ctx.fillText(String(x), p.x+3, Math.min(h-4, y0-4)); }
    const ys = Math.ceil(minW.y), ye = Math.floor(maxW.y);
    for (let y = ys; y <= ye; y++) { if (y===0) continue; const p = worldToScreen(0,y); ctx.fillText(String(y), Math.min(w-14, x0+6), p.y-2); }
    ctx.restore();
  }

  function line(x1,y1,x2,y2,color,width){ ctx.save(); ctx.strokeStyle=color; ctx.lineWidth=width; ctx.beginPath(); ctx.moveTo(x1+0.5,y1+0.5); ctx.lineTo(x2+0.5,y2+0.5); ctx.stroke(); ctx.restore(); }

  function drawLineKM(k,m,color,width) {
    const w = canvas.clientWidth;
    const left = screenToWorld(0,0).x;
    const right = screenToWorld(w,0).x;
    const yL = k*left + m;
    const yR = k*right + m;
    const p1 = worldToScreen(left, yL);
    const p2 = worldToScreen(right, yR);
    line(p1.x, p1.y, p2.x, p2.y, color, width);
  }

  function drawStudentLine() {
    const A = points[0], B = points[1];
    if (Math.abs(A.x - B.x) < 1e-9) {
      const x = worldToScreen(A.x, 0).x;
      line(x, 0, x, canvas.clientHeight, '#ef4444', 2);
      return;
    }
    const k = (B.y - A.y) / (B.x - A.x);
    const m = A.y - k * A.x;
    drawLineKM(k, m, '#f59e0b', 2.5);
  }

  function drawPoint(p) {
    const s = worldToScreen(p.x, p.y);
    ctx.save();
    ctx.fillStyle = p.dragging ? '#22c55e' : '#e5e7eb';
    ctx.strokeStyle = '#0b1220';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 6, 0, Math.PI*2);
    ctx.fill();
    ctx.stroke();
    if (p.label) {
      ctx.fillStyle = '#e5e7eb';
      ctx.font = '13px system-ui';
      ctx.fillText(p.label, s.x + 8, s.y - 8);
    }
    ctx.restore();
  }

  // Interaction
  function findPointHit(sx, sy) {
    for (const p of points) {
      const sp = worldToScreen(p.x, p.y);
      const dx = sp.x - sx, dy = sp.y - sy;
      if (dx*dx + dy*dy <= 100) return p;
    }
    return null;
  }
  function snapToGrid(p){ p.x = Math.round(p.x); p.y = Math.round(p.y); }

  function onPointerDown(ev) {
    const rect = canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;
    if (isSpaceDown) {
      isPanning = true; pointerLast = { x: sx, y: sy }; canvas.style.cursor = 'grab'; ev.preventDefault(); return;
    }
    const hit = findPointHit(sx, sy);
    if (hit) { hit.dragging = true; canvas.style.cursor = 'move'; ev.preventDefault(); return; }
  }
  function onPointerMove(ev) {
    const rect = canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;
    if (isPanning) {
      const dx = sx - pointerLast.x; const dy = sy - pointerLast.y; pointerLast = { x: sx, y: sy };
      view.centerX -= dx / view.scale; view.centerY += dy / view.scale; draw(); return;
    }
    const dragging = points.find(p => p.dragging);
    if (dragging) {
      const w = screenToWorld(sx, sy); dragging.x = w.x; dragging.y = w.y; if (snapToGridChk && snapToGridChk.checked) snapToGrid(dragging); draw(); return;
    }
  }
  function onPointerUp() { isPanning = false; canvas.style.cursor = 'crosshair'; for (const p of points) p.dragging = false; }
  function onWheel(ev) {
    ev.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;
    const worldBefore = screenToWorld(sx, sy);
    const zoomFactor = ev.deltaY < 0 ? 1.1 : 0.9;
    const newScale = Math.max(20, Math.min(200, view.scale * zoomFactor));
    const worldAfterX = (sx - canvas.clientWidth/2) / newScale + view.centerX;
    const worldAfterY = (canvas.clientHeight/2 - sy) / newScale + view.centerY;
    view.centerX += worldBefore.x - worldAfterX;
    view.centerY += worldBefore.y - worldAfterY;
    view.scale = newScale;
    draw();
  }

  // Logic
  function computeStudentKM(){
    const A = points[0], B = points[1];
    if (Math.abs(A.x - B.x) < 1e-9) return null;
    const k = (B.y - A.y) / (B.x - A.x);
    const m = A.y - k * A.x;
    return { k, m };
  }

  function setFeedback(msg, kind='neutral'){
    if (!feedback) return;
    feedback.className = `feedback ${kind}`;
    feedback.innerHTML = msg;
    if (window.typesetMath) window.typesetMath(feedback);
  }

  function updateStatus(){
    if (progress) progress.textContent = `Fråga: ${round.active ? round.index : '–'}/${round.total}`;
    if (scoreEl) scoreEl.textContent = `Poäng: ${round.score}`;
  }

  function resetPoints(){ points[0].x = -2; points[0].y = 1; points[1].x = 2; points[1].y = 3; }
  function resetView(){ view.centerX = 0; view.centerY = 0; view.scale = 60; }

  function newTask(){
    const diff = difficulties[currentDiffKey];
    target = diff.generator(diff.kRange, diff.mRange);
    renderTaskText();
    setFeedback('Justera A och B så att din linje matchar funktionen.', 'neutral');
    resetPoints();
    if (checkBtn) checkBtn.disabled = false;
    if (resetPointsBtn) resetPointsBtn.disabled = false;
    if (nextBtn) nextBtn.disabled = true;
    round.answered = false;
    showSolution = false;
    if (toggleSolutionBtn) toggleSolutionBtn.textContent = 'Visa facit';
    draw();
  }

  function checkAnswer(){
    const diff = difficulties[currentDiffKey];
    const student = computeStudentKM();
    if (!student) { setFeedback('Din linje är vertikal – övningen gäller \\( y = kx + m \\).', 'bad'); return; }
    const dk = Math.abs(student.k - target.k);
    const dm = Math.abs(student.m - target.m);
    const ok = dk <= diff.tolerance.k && dm <= diff.tolerance.m;
    if (ok) {
      round.score++;
      setFeedback(`Rätt! \\( k = ${formatNumberForTeX(target.k)} \\), \\( m = ${formatNumberForTeX(target.m)} \\).`, 'ok');
      if (checkBtn) checkBtn.disabled = true;
      if (nextBtn) nextBtn.disabled = false;
      if (resetPointsBtn) resetPointsBtn.disabled = true;
      round.answered = true;
    } else {
      setFeedback('Inte riktigt. Försök justera lutning eller intercept.', 'bad');
    }
    updateStatus();
  }

  function startRound(){
    round.active = true; round.index = 1; round.score = 0; round.answered = false;
    if (startRoundBtn) startRoundBtn.disabled = true;
    diffBtns.forEach(b => b.disabled = true);
    newTask(); updateStatus();
  }

  function nextQuestion(){
    if (!round.active) return;
    if (!round.answered) { setFeedback('Tryck på “Kontrollera” innan du går vidare.', 'neutral'); return; }
    if (round.index >= round.total) { finishRound(); return; }
    round.index++;
    newTask(); updateStatus();
  }

  function finishRound(){
    round.active = false;
    setFeedback(`Ronden slut! Du fick ${round.score} av ${round.total} poäng.`, 'ok');
    if (startRoundBtn) startRoundBtn.disabled = false;
    diffBtns.forEach(b => b.disabled = false);
    if (nextBtn) nextBtn.disabled = true;
    if (checkBtn) checkBtn.disabled = true;
    if (resetPointsBtn) resetPointsBtn.disabled = true;
    updateStatus();
  }

  // Events
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  window.addEventListener('keydown', e => { if (e.code === 'Space') { isSpaceDown = true; canvas.style.cursor = 'grab'; e.preventDefault(); } });
  window.addEventListener('keyup', e => { if (e.code === 'Space') { isSpaceDown = false; canvas.style.cursor = 'crosshair'; } });

  diffBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      diffBtns.forEach(b => b.removeAttribute('data-selected'));
      btn.setAttribute('data-selected','true');
      currentDiffKey = btn.dataset.level;
      setFeedback(`Vald svårighet: ${difficulties[currentDiffKey].name}.`, 'neutral');
    });
  });

  if (startRoundBtn) startRoundBtn.addEventListener('click', startRound);
  if (nextBtn) nextBtn.addEventListener('click', nextQuestion);
  if (checkBtn) checkBtn.addEventListener('click', checkAnswer);
  if (resetPointsBtn) resetPointsBtn.addEventListener('click', () => { resetPoints(); draw(); });

  if (resetViewBtn) resetViewBtn.addEventListener('click', () => { resetView(); draw(); });
  if (zoomInBtn)  zoomInBtn.addEventListener('click',  () => { view.scale = Math.max(20, Math.min(200, view.scale * 1.15)); draw(); });
  if (zoomOutBtn) zoomOutBtn.addEventListener('click', () => { view.scale = Math.max(20, Math.min(200, view.scale / 1.15)); draw(); });
  if (toggleSolutionBtn) toggleSolutionBtn.addEventListener('click', () => { showSolution = !showSolution; toggleSolutionBtn.textContent = showSolution ? 'Dölj facit' : 'Visa facit'; draw(); });

  // Init
  function init(){
    setCanvasSize();
    resetView();
    const defaultBtn = diffBtns.find(b => b.dataset.level === 'easy');
    if (defaultBtn) defaultBtn.setAttribute('data-selected','true');
    renderTaskText();
    setFeedback('Välj svårighet och tryck “Starta ronden (10)”.', 'neutral');
    updateStatus();
    draw();
  }
  window.addEventListener('resize', () => { setCanvasSize(); draw(); });
  init();
})();
