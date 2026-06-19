/**
 * AuraCare API service — central module for all backend calls.
 * Handles JWT storage, auth headers, and error normalisation.
 */

const API_BASE = process.env.REACT_APP_API_URL || "https://auracare-backend-th5s.onrender.com";

// ── Token helpers ──────────────────────────────────────────────────────
const TOKEN_KEY = "auracare_token";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

// ── Core fetch wrapper ─────────────────────────────────────────────────
async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = { ...(options.headers || {}) };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  // Only set Content-Type for non-FormData bodies
  if (!(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  // 204 No Content
  if (res.status === 204) return null;

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    const msg = data?.detail || `Request failed (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

// ═══════════════════════════════════════════════════════════════════════
// AUTH
// ═══════════════════════════════════════════════════════════════════════

export async function apiRegister(name, email, password) {
  const data = await apiFetch("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ name, email, password }),
  });
  return data;
}

export async function apiLogin(username, password) {
  const formData = new FormData();
  formData.append("username", username);
  formData.append("password", password);

  const data = await apiFetch("/api/auth/login", {
    method: "POST",
    body: formData,
  });
  if (data.access_token) {
    setToken(data.access_token);
  }
  return data;
}

export async function apiGetMe() {
  return apiFetch("/api/auth/me");
}

// ═══════════════════════════════════════════════════════════════════════
// PROFILE
// ═══════════════════════════════════════════════════════════════════════

export async function apiCreateProfile(profileData) {
  return apiFetch("/api/profile", {
    method: "POST",
    body: JSON.stringify(profileData),
  });
}

export async function apiGetProfile() {
  return apiFetch("/api/profile");
}

export async function apiUpdateProfile(profileData) {
  return apiFetch("/api/profile", {
    method: "PUT",
    body: JSON.stringify(profileData),
  });
}

// ═══════════════════════════════════════════════════════════════════════
// WEATHER
// ═══════════════════════════════════════════════════════════════════════

export async function apiGetWeather(city, lat, lon) {
  const params = new URLSearchParams();
  if (city) params.append("city", city);
  if (lat != null) params.append("lat", lat);
  if (lon != null) params.append("lon", lon);
  
  const q = params.toString() ? `?${params.toString()}` : "";
  return apiFetch(`/api/weather${q}`);
}

// ═══════════════════════════════════════════════════════════════════════
// HABITS
// ═══════════════════════════════════════════════════════════════════════

export async function apiHabitCheckin(habitData) {
  return apiFetch("/api/habits/checkin", {
    method: "POST",
    body: JSON.stringify(habitData),
  });
}

export async function apiUpdateHabit(logId, habitData) {
  return apiFetch(`/api/habits/${logId}`, {
    method: "PUT",
    body: JSON.stringify(habitData),
  });
}

export async function apiGetHabitSummary() {
  return apiFetch("/api/habits/summary");
}

export async function apiGetHabits(limit = 30) {
  return apiFetch(`/api/habits?limit=${limit}`);
}

export async function apiGetTodayHabit() {
  return apiFetch("/api/habits/today");
}

// ═══════════════════════════════════════════════════════════════════════
// CHAT
// ═══════════════════════════════════════════════════════════════════════

export async function apiSendChat(message, sessionId = null, images = []) {
  const payload = { message, session_id: sessionId };
  if (images && images.length > 0) {
    payload.images = images.map(img => ({
      base64: img.base64,
      media_type: img.mediaType,
    }));
  }
  return apiFetch("/api/chat", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/**
 * Stream chat via SSE. Calls callbacks as events arrive:
 *  onThinking(token)  — reasoning/thinking token
 *  onContent(token)   — actual response token
 *  onMeta({session_id}) — session metadata
 *  onDone()           — stream complete
 *  onError(msg)       — error
 */
export async function apiStreamChat(message, sessionId = null, images = [], callbacks = {}) {
  const token = getToken();
  const headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const payload = { message, session_id: sessionId };
  if (images && images.length > 0) {
    payload.images = images.map(img => ({
      base64: img.base64,
      media_type: img.mediaType,
    }));
  }

  const res = await fetch(`${API_BASE}/api/chat/stream`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => null);
    const msg = data?.detail || `Stream request failed (${res.status})`;
    if (callbacks.onError) callbacks.onError(msg);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop(); // keep incomplete line in buffer

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith("data: ")) continue;
      const jsonStr = trimmed.slice(6);

      try {
        const event = JSON.parse(jsonStr);
        switch (event.type) {
          case "thinking":
            if (callbacks.onThinking) callbacks.onThinking(event.token);
            break;
          case "content":
            if (callbacks.onContent) callbacks.onContent(event.token);
            break;
          case "meta":
            if (callbacks.onMeta) callbacks.onMeta(event);
            break;
          case "done":
            if (callbacks.onDone) callbacks.onDone();
            break;
          case "error":
            if (callbacks.onError) callbacks.onError(event.token);
            break;
          default:
            break;
        }
      } catch {
        // Skip malformed events
      }
    }
  }

  // Process any remaining buffer
  if (buffer.trim().startsWith("data: ")) {
    try {
      const event = JSON.parse(buffer.trim().slice(6));
      if (event.type === "done" && callbacks.onDone) callbacks.onDone();
      if (event.type === "content" && callbacks.onContent) callbacks.onContent(event.token);
    } catch {
      // ignore
    }
  }
}

export async function apiGetChatSessions() {
  return apiFetch("/api/chat/sessions");
}

export async function apiGetChatSession(sessionId) {
  return apiFetch(`/api/chat/sessions/${sessionId}`);
}

export async function apiDeleteChatSession(sessionId) {
  return apiFetch(`/api/chat/sessions/${sessionId}`, { method: "DELETE" });
}

// ═══════════════════════════════════════════════════════════════════════
// RECOMMENDATIONS
// ═══════════════════════════════════════════════════════════════════════

export async function apiGenerateRoutine(includeWeather = true) {
  return apiFetch("/api/recommendations/routine", {
    method: "POST",
    body: JSON.stringify({ include_weather: includeWeather }),
  });
}

export async function apiGenerateProducts(category = "skincare") {
  return apiFetch("/api/recommendations/products", {
    method: "POST",
    body: JSON.stringify({ category }),
  });
}

export async function apiGetRecommendations(recType = null, limit = 10) {
  let q = `?limit=${limit}`;
  if (recType) q += `&rec_type=${recType}`;
  return apiFetch(`/api/recommendations${q}`);
}

export async function apiGetRecommendation(recId) {
  return apiFetch(`/api/recommendations/${recId}`);
}

// ═══════════════════════════════════════════════════════════════════════
// SPACES (AI-GENERATED DATA)
// ═══════════════════════════════════════════════════════════════════════

export async function apiGetSkincareSpace() {
  return apiFetch("/api/spaces/skincare", { method: "POST" });
}

export async function apiGetHaircareSpace() {
  return apiFetch("/api/spaces/haircare", { method: "POST" });
}

export async function apiGetWellnessSpace() {
  return apiFetch("/api/spaces/wellness", { method: "POST" });
}

export async function apiGetDailyInsight() {
  return apiFetch("/api/spaces/insights");
}

export async function apiAnalyzeHair(file) {
  const formData = new FormData();
  formData.append("file", file);
  return apiFetch("/api/spaces/haircare/analyze", {
    method: "POST",
    body: formData,
  }, true); // We might need to handle FormData correctly in apiFetch
}

export async function apiStreamAnalyzeHair(file, callbacks = {}) {
  const token = getToken();
  const headers = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const formData = new FormData();
  formData.append("file", file);

  const res = await fetch(`${API_BASE}/api/spaces/haircare/analyze`, {
    method: "POST",
    headers,
    body: formData,
  });

  if (!res.ok) {
    const data = await res.json().catch(() => null);
    const msg = data?.detail || `Analysis request failed (${res.status})`;
    if (callbacks.onError) callbacks.onError(msg);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop();

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith("data: ")) continue;
      const jsonStr = trimmed.slice(6);

      try {
        const event = JSON.parse(jsonStr);
        if (event.type === "thinking") {
          if (callbacks.onThinking) callbacks.onThinking(event.token);
        } else if (event.type === "content") {
          if (callbacks.onContent) callbacks.onContent(event.token);
        } else if (event.type === "error") {
          if (callbacks.onError) callbacks.onError(event.token);
        } else if (event.type === "done") {
          if (callbacks.onDone) callbacks.onDone();
        }
      } catch {
        // ignore
      }
    }
  }

  if (buffer.trim().startsWith("data: ")) {
    try {
      const event = JSON.parse(buffer.trim().slice(6));
      if (event.type === "content" && callbacks.onContent) callbacks.onContent(event.token);
      if (event.type === "done" && callbacks.onDone) callbacks.onDone();
    } catch {
      // ignore
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════
// ANALYSIS
// ═══════════════════════════════════════════════════════════════════════

export async function apiAnalyzeSkinImage(file) {
  const formData = new FormData();
  formData.append("file", file);
  return apiFetch("/api/analysis/skin-image", {
    method: "POST",
    body: formData,
  });
}

export async function apiStreamAnalyzeSkin(file, callbacks = {}) {
  const token = getToken();
  const headers = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const formData = new FormData();
  formData.append("file", file);

  const res = await fetch(`${API_BASE}/api/analysis/skin-image`, {
    method: "POST",
    headers,
    body: formData,
  });

  if (!res.ok) {
    const data = await res.json().catch(() => null);
    const msg = data?.detail || `Analysis request failed (${res.status})`;
    if (callbacks.onError) callbacks.onError(msg);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop();

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith("data: ")) continue;
      const jsonStr = trimmed.slice(6);

      try {
        const event = JSON.parse(jsonStr);
        if (event.type === "thinking") {
          if (callbacks.onThinking) callbacks.onThinking(event.token);
        } else if (event.type === "content") {
          if (callbacks.onContent) callbacks.onContent(event.token);
        } else if (event.type === "error") {
          if (callbacks.onError) callbacks.onError(event.token);
        } else if (event.type === "done") {
          if (callbacks.onDone) callbacks.onDone();
        }
      } catch {
        // ignore
      }
    }
  }

  if (buffer.trim().startsWith("data: ")) {
    try {
      const event = JSON.parse(buffer.trim().slice(6));
      if (event.type === "content" && callbacks.onContent) callbacks.onContent(event.token);
      if (event.type === "done" && callbacks.onDone) callbacks.onDone();
    } catch {
      // ignore
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════
// REVIEWS
// ═══════════════════════════════════════════════════════════════════════

export async function apiSubmitReview(rating, comment) {
  return apiFetch("/api/reviews", {
    method: "POST",
    body: JSON.stringify({ rating, comment }),
  });
}

export async function apiGetReviews(limit = 20) {
  return apiFetch(`/api/reviews?limit=${limit}`);
}
