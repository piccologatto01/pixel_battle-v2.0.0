const GRID_SIZE = 500;
const MIN_PIXEL_SCALE = 2;
const MAX_PIXEL_SCALE = 8;
const REFRESH_INTERVAL_MS = 5000;
const TOKEN_KEY = "pixel-battle-token";
const USER_KEY = "pixel-battle-user";
const THEME_KEY = "pixel-battle-theme";
const GRID_KEY = "pixel-battle-grid";
const PALETTE = ["#FF5C35", "#FFC93C", "#D8FF3E", "#39C878", "#33B6FF", "#476CFF", "#9C5CFF", "#FF67B3", "#171814", "#FFFFFF", "#92938D", "#824936"];

const $ = (selector) => document.querySelector(selector);
const canvas = $("#battle-canvas");
const ctx = canvas.getContext("2d", { alpha: false });
ctx.imageSmoothingEnabled = false;
const stage = $("#canvas-stage");
const colorInput = $("#pixel-color");
const colorHexInput = $("#pixel-color-hex");
const palette = $("#palette");
const pixelCount = $("#pixel-count");
const cursorCoords = $("#cursor-coords");
const selectedCoords = $("#selected-coords");
const statusDot = $("#status-dot");
const statusText = $("#status-text");
const refreshBtn = $("#refresh-btn");
const cursorLabel = $("#cursor-label");
const zoomRange = $("#zoom-range");
const zoomValue = $("#zoom-value");
const zoomOut = $("#zoom-out");
const zoomIn = $("#zoom-in");
const zoomReset = $("#zoom-reset");
const gridToggle = $("#grid-toggle");
const focusToggle = $("#focus-toggle");
const focusLabel = $("#focus-label");
const themeBtn = $("#theme-btn");
const toast = $("#toast");
const toastText = $("#toast-text");
const toastClose = $("#toast-close");
const appShell = $(".app-shell");
const accountBtn = $("#account-btn");
const accountLabel = $("#account-label");
const authModal = $("#auth-modal");
const authClose = $("#auth-close");
const authForm = $("#auth-form");
const authTitle = $("#auth-title");
const authUsername = $("#auth-username");
const authPassword = $("#auth-password");
const authSubmit = $("#auth-submit");
const authSwitch = $("#auth-switch");
const authError = $("#auth-error");
const logoutBtn = $("#logout-btn");
const identityAvatar = $("#identity-avatar");
const identityName = $("#identity-name");
const identityRole = $("#identity-role");
const adminTools = $("#admin-tools");
const eraserToggle = $("#eraser-toggle");
const eraserSizeInput = $("#eraser-size");
const eraserSizeValue = $("#eraser-size-value");
const pixelMap = new Map();

let toastTimer;
let rateLimitTimer;
let authMode = "login";
let token = localStorage.getItem(TOKEN_KEY);
let currentUser = JSON.parse(localStorage.getItem(USER_KEY) || "null");
let showGrid = localStorage.getItem(GRID_KEY) !== "false";
let zoom = 1;
let pixelScale = MIN_PIXEL_SCALE;
let resolutionFrame;
let authTrigger = null;
let keyboardCursor = { x: Math.floor(GRID_SIZE / 2), y: Math.floor(GRID_SIZE / 2) };
let keyboardCursorVisible = false;
let eraserMode = false;
let eraserSize = Number(eraserSizeInput.value);

const toMapKey = (x, y) => `${x}:${y}`;
const normalizeHex = (value) => /^#[0-9A-F]{6}$/.test(value.trim().toUpperCase()) ? value.trim().toUpperCase() : null;

function setStatus(ok, message) {
  statusDot.classList.toggle("ok", ok);
  statusDot.classList.toggle("error", !ok);
  statusText.textContent = message;
}

function cssVar(name, fallback) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

function applyTheme(theme) {
  const night = theme === "night";
  document.documentElement.dataset.theme = night ? "night" : "light";
  localStorage.setItem(THEME_KEY, night ? "night" : "light");
  themeBtn.textContent = night ? "☀" : "☾";
  themeBtn.setAttribute("aria-label", night ? "Включить светлый режим" : "Включить ночной режим");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", night ? "#111318" : "#eee5d8");
  drawGrid();
}

function setZoom(nextZoom) {
  const next = Math.min(5, Math.max(1, Math.round(nextZoom * 4) / 4));
  const oldWidth = canvas.offsetWidth || 1;
  const oldHeight = canvas.offsetHeight || 1;
  const centerX = (stage.scrollLeft + stage.clientWidth / 2) / oldWidth;
  const centerY = (stage.scrollTop + stage.clientHeight / 2) / oldHeight;

  zoom = next;
  canvas.style.width = `${zoom * 100}%`;
  zoomRange.value = String(zoom);
  zoomValue.textContent = `${Math.round(zoom * 100)}%`;

  requestAnimationFrame(() => {
    syncCanvasResolution();
    stage.scrollLeft = Math.max(0, centerX * canvas.offsetWidth - stage.clientWidth / 2);
    stage.scrollTop = Math.max(0, centerY * canvas.offsetHeight - stage.clientHeight / 2);
  });
}

function syncCanvasResolution() {
  const cssWidth = canvas.getBoundingClientRect().width || stage.clientWidth || GRID_SIZE;
  const desiredScale = Math.ceil((cssWidth * window.devicePixelRatio) / GRID_SIZE);
  const nextScale = Math.min(MAX_PIXEL_SCALE, Math.max(MIN_PIXEL_SCALE, desiredScale));
  const nextSize = GRID_SIZE * nextScale;
  if (canvas.width === nextSize && canvas.height === nextSize) return;

  pixelScale = nextScale;
  canvas.width = nextSize;
  canvas.height = nextSize;
  ctx.imageSmoothingEnabled = false;
  drawGrid();
}

function updateGridControl() {
  gridToggle.classList.toggle("active", showGrid);
  gridToggle.setAttribute("aria-pressed", String(showGrid));
  gridToggle.title = showGrid ? "Скрыть сетку" : "Показать сетку";
}

function toggleFocus(force) {
  const active = typeof force === "boolean" ? force : !document.body.classList.contains("focus-mode");
  document.body.classList.toggle("focus-mode", active);
  focusToggle.classList.toggle("active", active);
  focusToggle.setAttribute("aria-pressed", String(active));
  focusLabel.textContent = active ? "Свернуть" : "Развернуть";
  focusToggle.querySelector("span").textContent = active ? "↙" : "↗";
  requestAnimationFrame(syncCanvasResolution);
}

function showToast(message, isError = false) {
  clearTimeout(toastTimer);
  toastText.textContent = message;
  toast.className = `toast show${isError ? " error" : ""}`;
  toast.setAttribute("role", isError ? "alert" : "status");
  if (!isError) toastTimer = setTimeout(hideToast, 3600);
}

function hideToast() {
  clearTimeout(toastTimer);
  toast.className = "toast";
}

function startRateLimitCountdown(seconds) {
  clearInterval(rateLimitTimer);
  const duration = Math.max(1, Number.parseInt(seconds, 10) || 1);
  const endsAt = Date.now() + duration * 1000;

  const update = () => {
    const remaining = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
    if (remaining > 0) {
      selectedCoords.textContent = `Лимит исчерпан — ещё ${remaining} сек.`;
      return;
    }
    clearInterval(rateLimitTimer);
    rateLimitTimer = undefined;
    selectedCoords.textContent = "Лимит обновлён — можно поставить пиксель";
  };

  update();
  rateLimitTimer = setInterval(update, 250);
}

function updateIdentity() {
  const loggedIn = Boolean(token && currentUser);
  const isAdmin = loggedIn && currentUser.role === "admin";
  accountBtn.classList.toggle("authenticated", loggedIn);
  accountLabel.textContent = loggedIn ? currentUser.username : "Войти";
  identityAvatar.textContent = loggedIn ? currentUser.username.charAt(0) : "?";
  identityName.textContent = loggedIn ? currentUser.username : "Не авторизован";
  identityRole.textContent = loggedIn ? (currentUser.role === "admin" ? "Администратор" : "Участник полотна") : "Войди, чтобы ставить пиксели";
  logoutBtn.hidden = !loggedIn;
  adminTools.hidden = !isAdmin;
  if (!isAdmin) setEraserMode(false);
}

function setEraserMode(active) {
  eraserMode = active;
  eraserToggle.classList.toggle("active", active);
  eraserToggle.setAttribute("aria-pressed", String(active));
  canvas.classList.toggle("eraser-mode", active);
  selectedCoords.textContent = active
    ? `Ластик ${eraserSize} × ${eraserSize}: нажми на область полотна`
    : "Нажми на клетку, чтобы поставить пиксель";
}

function updateEraserSize() {
  eraserSize = Number(eraserSizeInput.value);
  eraserSizeValue.textContent = `${eraserSize} × ${eraserSize}`;
  if (eraserMode) selectedCoords.textContent = `Ластик ${eraserSize} × ${eraserSize}: нажми на область полотна`;
}

async function erasePixels(x, y) {
  const before = Math.floor((eraserSize - 1) / 2);
  const after = eraserSize - 1 - before;
  const result = await request("/pixels/area", {
    method: "DELETE",
    body: JSON.stringify({
      x1: Math.max(0, x - before),
      y1: Math.max(0, y - before),
      x2: Math.min(GRID_SIZE - 1, x + after),
      y2: Math.min(GRID_SIZE - 1, y + after),
    }),
  });
  await loadCanvas();
  selectedCoords.textContent = `Очищено клеток: ${result.erased_cells}`;
  showToast(result.erased_cells ? `Ластик очистил ${result.erased_cells} кл.` : "В этой области уже пусто");
}

function saveSession(data) {
  token = data.access_token;
  currentUser = data.user;
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(currentUser));
  updateIdentity();
}

function clearSession() {
  token = null;
  currentUser = null;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  updateIdentity();
}

function clearAuthError() {
  authError.textContent = "";
  authUsername.removeAttribute("aria-invalid");
  authPassword.removeAttribute("aria-invalid");
  authUsername.removeAttribute("aria-describedby");
  authPassword.removeAttribute("aria-describedby");
}

function showAuthError(message) {
  authError.textContent = message;
  for (const input of [authUsername, authPassword]) {
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", "auth-error");
  }
  authUsername.focus();
}

function openAuth(mode = "login") {
  if (authModal.hidden) authTrigger = document.activeElement;
  authMode = mode;
  authTitle.textContent = mode === "login" ? "Войти в Pixel" : "Создать профиль";
  authSubmit.querySelector("span").textContent = mode === "login" ? "Войти" : "Зарегистрироваться";
  authSwitch.innerHTML = mode === "login" ? "Нет аккаунта? <strong>Создать</strong>" : "Уже есть аккаунт? <strong>Войти</strong>";
  authPassword.autocomplete = mode === "login" ? "current-password" : "new-password";
  clearAuthError();
  authModal.hidden = false;
  appShell.inert = true;
  setTimeout(() => authUsername.focus(), 50);
}

function closeAuth() {
  authModal.hidden = true;
  appShell.inert = false;
  authForm.reset();
  clearAuthError();
  if (authTrigger instanceof HTMLElement) authTrigger.focus();
  authTrigger = null;
}

async function request(url, options = {}) {
  const headers = { ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(url, { ...options, headers });
  if (response.ok) return response.status === 204 ? null : response.json();
  if (response.status === 401 && token) clearSession();
  const error = await response.json().catch(() => ({}));
  const detail = error.detail?.[0]?.msg || error.detail;
  const failure = new Error(typeof detail === "string" ? detail : "Не удалось выполнить запрос. Проверь соединение и попробуй снова.");
  failure.status = response.status;
  failure.retryAfter = response.headers.get("Retry-After");
  throw failure;
}

async function verifySession() {
  if (!token) return updateIdentity();
  try {
    currentUser = await request("/auth/me");
    localStorage.setItem(USER_KEY, JSON.stringify(currentUser));
  } catch { clearSession(); }
  updateIdentity();
}

function drawGrid() {
  ctx.fillStyle = cssVar("--canvas-bg", "#ffffff");
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (const [key, color] of pixelMap) {
    const [x, y] = key.split(":").map(Number);
    ctx.fillStyle = color;
    ctx.fillRect(x * pixelScale, y * pixelScale, pixelScale, pixelScale);
  }
  if (showGrid) {
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID_SIZE; i += 10) {
      const offset = i * pixelScale;
      ctx.strokeStyle = cssVar(i % 50 === 0 ? "--grid-major" : "--grid-minor", "rgba(23,24,20,.04)");
      ctx.beginPath(); ctx.moveTo(offset, 0); ctx.lineTo(offset, canvas.height); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, offset); ctx.lineTo(canvas.width, offset); ctx.stroke();
    }
  }
  if (keyboardCursorVisible) {
    const markerSize = pixelScale * 5;
    const markerX = Math.max(0, Math.min(canvas.width - markerSize, keyboardCursor.x * pixelScale - markerSize / 2));
    const markerY = Math.max(0, Math.min(canvas.height - markerSize, keyboardCursor.y * pixelScale - markerSize / 2));
    ctx.strokeStyle = cssVar("--orange", "#c43a1a");
    ctx.lineWidth = 3;
    ctx.strokeRect(markerX, markerY, markerSize, markerSize);
  }
}

function applyPixels(pixels) {
  for (const pixel of pixels) pixelMap.set(toMapKey(pixel.x, pixel.y), pixel.color_hex.toUpperCase());
  pixelCount.textContent = pixelMap.size.toLocaleString("ru-RU");
  drawGrid();
}

function getCanvasCoords(event) {
  const rect = canvas.getBoundingClientRect();
  return { x: Math.floor(((event.clientX - rect.left) / rect.width) * GRID_SIZE), y: Math.floor(((event.clientY - rect.top) / rect.height) * GRID_SIZE) };
}

function getSelectedColor() {
  const color = normalizeHex(colorHexInput.value);
  if (!color) throw new Error("Цвет должен быть в формате #RRGGBB");
  return color;
}

async function loadCanvas({ notify = false } = {}) {
  refreshBtn.classList.add("loading");
  try {
    const pixels = await request("/pixels/canvas");
    pixelMap.clear(); applyPixels(pixels); setStatus(true, "В эфире");
    if (notify) showToast("Полотно обновлено");
  } finally { refreshBtn.classList.remove("loading"); }
}

async function placePixel(x, y) {
  if (!token) { openAuth(); throw new Error("Сначала войди в аккаунт"); }
  const pixel = await request("/pixels", { method: "POST", body: JSON.stringify({ x, y, color_hex: getSelectedColor() }) });
  clearInterval(rateLimitTimer);
  rateLimitTimer = undefined;
  pixelMap.set(toMapKey(pixel.x, pixel.y), pixel.color_hex.toUpperCase());
  pixelCount.textContent = pixelMap.size.toLocaleString("ru-RU");
  drawGrid();
  canvas.classList.remove("pixel-flash"); void canvas.offsetWidth; canvas.classList.add("pixel-flash");
  selectedCoords.textContent = `Пиксель (${pixel.x}, ${pixel.y}) поставил ${pixel.placed_by}`;
  showToast(`Готово! Твой пиксель — ${pixel.x}:${pixel.y}`);
}

function selectColor(color, swatch) {
  colorInput.value = color; colorHexInput.value = color.toUpperCase();
  document.querySelectorAll(".swatch").forEach((node) => {
    const selected = node === swatch;
    node.classList.toggle("active", selected);
    node.setAttribute("aria-pressed", String(selected));
  });
}

function initPalette() {
  for (const color of PALETTE) {
    const button = document.createElement("button");
    button.type = "button"; button.className = "swatch"; button.style.backgroundColor = color; button.title = color;
    button.setAttribute("aria-label", `Выбрать цвет ${color}`);
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => selectColor(color, button));
    palette.appendChild(button);
  }
  palette.firstElementChild?.classList.add("active");
  palette.firstElementChild?.setAttribute("aria-pressed", "true");
}

function bindEvents() {
  themeBtn.addEventListener("click", () => applyTheme(document.documentElement.dataset.theme === "night" ? "light" : "night"));
  gridToggle.addEventListener("click", () => {
    showGrid = !showGrid;
    localStorage.setItem(GRID_KEY, String(showGrid));
    updateGridControl();
    drawGrid();
  });
  focusToggle.addEventListener("click", () => toggleFocus());
  zoomOut.addEventListener("click", () => setZoom(zoom - 0.25));
  zoomIn.addEventListener("click", () => setZoom(zoom + 0.25));
  zoomReset.addEventListener("click", () => setZoom(1));
  zoomRange.addEventListener("input", () => setZoom(Number(zoomRange.value)));
  stage.addEventListener("wheel", (event) => {
    if (!event.ctrlKey && !event.metaKey && !event.altKey) return;
    event.preventDefault();
    setZoom(zoom + (event.deltaY < 0 ? 0.25 : -0.25));
  }, { passive: false });
  window.addEventListener("resize", () => {
    cancelAnimationFrame(resolutionFrame);
    resolutionFrame = requestAnimationFrame(syncCanvasResolution);
  });
  canvas.addEventListener("transitionend", (event) => {
    if (event.propertyName === "width") syncCanvasResolution();
  });
  accountBtn.addEventListener("click", () => openAuth("login"));
  toastClose.addEventListener("click", hideToast);
  authClose.addEventListener("click", closeAuth);
  authModal.addEventListener("click", (event) => { if (event.target === authModal) closeAuth(); });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (!authModal.hidden) closeAuth();
      else if (document.body.classList.contains("focus-mode")) toggleFocus(false);
      return;
    }
    if (event.key !== "Tab" || authModal.hidden) return;
    const focusable = [...authModal.querySelectorAll('button:not([hidden]):not([disabled]), input:not([disabled])')].filter((node) => node.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault(); first.focus();
    }
  });
  authSwitch.addEventListener("click", () => openAuth(authMode === "login" ? "register" : "login"));
  logoutBtn.addEventListener("click", () => { clearSession(); closeAuth(); showToast("Ты вышел из аккаунта"); });
  authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    authSubmit.classList.add("loading");
    authSubmit.disabled = true;
    authSubmit.setAttribute("aria-busy", "true");
    clearAuthError();
    try {
      const data = await request(`/auth/${authMode}`, { method: "POST", body: JSON.stringify({ username: authUsername.value, password: authPassword.value }) });
      saveSession(data); closeAuth(); showToast(authMode === "login" ? "С возвращением!" : "Профиль создан!");
    } catch (error) { showAuthError(error.message); }
    finally {
      authSubmit.classList.remove("loading");
      authSubmit.disabled = false;
      authSubmit.removeAttribute("aria-busy");
    }
  });
  for (const input of [authUsername, authPassword]) input.addEventListener("input", clearAuthError);
  colorInput.addEventListener("input", () => selectColor(colorInput.value.toUpperCase()));
  colorHexInput.addEventListener("input", () => { const color = normalizeHex(colorHexInput.value); if (color) colorInput.value = color; });
  eraserToggle.addEventListener("click", () => setEraserMode(!eraserMode));
  eraserSizeInput.addEventListener("input", updateEraserSize);
  canvas.addEventListener("mousemove", (event) => {
    const { x, y } = getCanvasCoords(event); const inside = x >= 0 && x < GRID_SIZE && y >= 0 && y < GRID_SIZE;
    cursorCoords.textContent = inside ? `${x} : ${y}` : "—"; cursorLabel.style.display = inside ? "block" : "none"; cursorLabel.textContent = eraserMode ? `◇ ${eraserSize} × ${eraserSize}` : `${x}:${y}`;
    cursorLabel.style.left = `${event.clientX}px`; cursorLabel.style.top = `${event.clientY}px`;
  });
  canvas.addEventListener("mouseleave", () => { cursorCoords.textContent = "—"; cursorLabel.style.display = "none"; });
  canvas.addEventListener("focus", () => {
    keyboardCursorVisible = true;
    cursorCoords.textContent = `${keyboardCursor.x} : ${keyboardCursor.y}`;
    selectedCoords.textContent = `Выбрана клетка ${keyboardCursor.x}, ${keyboardCursor.y}`;
    drawGrid();
  });
  canvas.addEventListener("blur", () => { keyboardCursorVisible = false; drawGrid(); });
  canvas.addEventListener("keydown", async (event) => {
    const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (moves[event.key]) {
      event.preventDefault();
      const [dx, dy] = moves[event.key];
      keyboardCursor.x = Math.min(GRID_SIZE - 1, Math.max(0, keyboardCursor.x + dx));
      keyboardCursor.y = Math.min(GRID_SIZE - 1, Math.max(0, keyboardCursor.y + dy));
      cursorCoords.textContent = `${keyboardCursor.x} : ${keyboardCursor.y}`;
      selectedCoords.textContent = `Выбрана клетка ${keyboardCursor.x}, ${keyboardCursor.y}`;
      drawGrid();
      return;
    }
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    try {
      if (eraserMode) await erasePixels(keyboardCursor.x, keyboardCursor.y);
      else await placePixel(keyboardCursor.x, keyboardCursor.y);
      setStatus(true, "В эфире");
    }
    catch (error) { if (error.status === 429) startRateLimitCountdown(error.retryAfter); showToast(error.message, true); }
  });
  canvas.addEventListener("click", async (event) => {
    const { x, y } = getCanvasCoords(event); if (x < 0 || x >= GRID_SIZE || y < 0 || y >= GRID_SIZE) return;
    keyboardCursor = { x, y };
    if (eraserMode) {
      try { await erasePixels(x, y); setStatus(true, "В эфире"); }
      catch (error) { showToast(error.message, true); }
      return;
    }
    try { await placePixel(x, y); setStatus(true, "В эфире"); }
    catch (error) { if (error.status === 429) startRateLimitCountdown(error.retryAfter); showToast(error.message, true); }
  });
  refreshBtn.addEventListener("click", () => loadCanvas({ notify: true }).catch((error) => { setStatus(false, "Нет связи"); showToast(error.message, true); }));
}

async function bootstrap() {
  applyTheme(localStorage.getItem(THEME_KEY) || "light");
  updateGridControl();
  initPalette(); bindEvents(); setZoom(1); drawGrid(); updateIdentity();
  try { await request("/health"); await verifySession(); await loadCanvas(); }
  catch (error) { setStatus(false, "Нет связи"); showToast(error.message, true); }
  setInterval(() => loadCanvas().catch(() => setStatus(false, "Нет связи")), REFRESH_INTERVAL_MS);
}

bootstrap();
