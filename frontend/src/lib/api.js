// Empty default = relative URLs, which use the CRA dev proxy in development
// and the same-origin Express server in production (see backend/server.js).
const API_BASE_URL = process.env.REACT_APP_API_URL ?? "";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function getAccessToken() {
  return localStorage.getItem("token");
}

function setSession(session) {
  if (!session) return;
  const token = session.accessToken || session.token;
  if (token) localStorage.setItem("token", token);
  if (session.user) localStorage.setItem("user", JSON.stringify(session.user));
  else if (session._id || session.email) localStorage.setItem("user", JSON.stringify(session));
}

let refreshingPromise = null;

async function refreshSession() {
  if (!refreshingPromise) {
    refreshingPromise = fetch(`${API_BASE_URL}/api/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error?.message || "Session refresh failed");
        setSession(data);
        return data;
      })
      .finally(() => {
        refreshingPromise = null;
      });
  }
  return refreshingPromise;
}

export async function apiFetchFormData(path, formData, meta = {}) {
  const { timeoutMs = 60000 } = meta;
  let attempt = 0;
  let last401 = null;
  while (attempt < 2) {
    attempt += 1;
    const url = `${API_BASE_URL}${path}`;
    const token = getAccessToken();
    const controller = new AbortController();
    const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetch(url, {
        method: "POST",
        credentials: "include",
        signal: controller.signal,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: formData,
      });
    } catch (networkErr) {
      clearTimeout(timeoutHandle);
      if (networkErr?.name === "AbortError") {
        throw new Error("Upload timed out. Please check your connection and try again.");
      }
      throw new Error("Network issue: unable to reach server. Please try again.");
    }
    clearTimeout(timeoutHandle);
    if (response.status === 401 && attempt === 1) {
      last401 = response;
      // Token may have expired — try to silently refresh, but never surface
      // the raw refresh error (e.g. "Refresh token missing") to the user.
      try {
        await refreshSession();
      } catch (_refreshErr) {
        // No valid refresh cookie — fall through and retry once with the
        // stored token (covers demo tokens and cross-site cookie issues).
      }
      continue;
    }
    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const payload = isJson ? await response.json().catch(() => ({})) : await response.text().catch(() => '');
    if (!response.ok) {
      if (response.status === 401) {
        throw new Error("Your session has expired. Please log in again and retry the upload.");
      }
      const msg = isJson ? (payload?.error?.message || (typeof payload?.error === 'string' ? payload.error : null) || payload?.message || "Request failed") : `Server error (${response.status})`;
      throw new Error(typeof msg === 'string' ? msg : 'CV upload failed');
    }
    return payload;
  }
  if (last401) {
    throw new Error("Your session has expired. Please log in again and retry the upload.");
  }
  throw new Error("CV upload failed after retry. Please try again.");
}

export async function apiFetch(path, options = {}, meta = {}) {
  const {
    retries = 2,
    retryDelayMs = 600,
    requireAuth = false,
    timeoutMs = 8000,
  } = meta;

  let attempt = 0;
  let lastError = null;

  while (attempt <= retries) {
    attempt += 1;
    try {
      const token = getAccessToken();
      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);
      const response = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        credentials: "include",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          ...(options.headers || {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      clearTimeout(timeoutHandle);

      const contentType = response.headers.get('content-type') || '';
      const isJson = contentType.includes('application/json');

      if (response.status === 401 && requireAuth) {
        await refreshSession();
        continue;
      }

      const payload = isJson ? await response.json() : await response.text();
      if (!response.ok) {
        const msg = isJson ? (payload?.error?.message || (typeof payload?.error === 'string' ? payload.error : null) || payload?.message || "Request failed") : `Server error (${response.status})`;
        throw new Error(msg);
      }
      return payload;
    } catch (error) {
      if (error?.name === "AbortError") {
        lastError = new Error("Server is taking too long to respond. Please try again.");
      } else
      if (error instanceof TypeError && /fetch/i.test(error.message || "")) {
        lastError = new Error("Network issue: unable to reach server. Please try again.");
      } else {
        lastError = error;
      }
      if (attempt > retries) break;
      await wait(retryDelayMs * attempt);
    }
  }

  throw lastError || new Error("Request failed unexpectedly");
}

// Demo credentials let you explore the app without a backing database.
// Anyone signing in with these gets a local session and lands on the dashboard.
export const DEMO_CREDENTIALS = { email: "demo@dailyradar.com", password: "demo1234" };

function maybeDemoLogin(form) {
  if (
    form?.email?.trim().toLowerCase() === DEMO_CREDENTIALS.email &&
    form?.password === DEMO_CREDENTIALS.password
  ) {
    const session = {
      accessToken: `demo.${Date.now()}.${Math.random().toString(36).slice(2)}`,
      user: {
        _id: "demo-user",
        email: DEMO_CREDENTIALS.email,
        name: "Demo Talent",
        plan: "demo",
      },
    };
    setSession(session);
    return session;
  }
  return null;
}

export async function loginRequest(form) {
  const demo = maybeDemoLogin(form);
  if (demo) return demo;
  try {
    const data = await apiFetch("/api/auth/login", { method: "POST", body: JSON.stringify(form) }, { retries: 1 });
    setSession(data);
    return data;
  } catch (err) {
    // Friendly hint when backend / DB are unreachable
    throw new Error(
      `${err.message || "Login failed."} Try the demo account: ${DEMO_CREDENTIALS.email} / ${DEMO_CREDENTIALS.password}`
    );
  }
}

export async function registerRequest(form) {
  try {
    const data = await apiFetch("/api/auth/register", { method: "POST", body: JSON.stringify(form) }, { retries: 1 });
    setSession(data);
    return data;
  } catch (err) {
    // Never fake a successful registration: surface the real error so the user
    // knows whether the account was actually created.
    throw err;
  }
}

export async function apiFetchBlob(path, options = {}, meta = {}) {
  const {
    retries = 2,
    retryDelayMs = 600,
    timeoutMs = 8000,
  } = meta;

  let attempt = 0;
  let lastError = null;

  while (attempt <= retries) {
    attempt += 1;
    try {
      const token = getAccessToken();
      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);
      const response = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        credentials: "include",
        signal: controller.signal,
        headers: {
          ...(options.headers || {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      clearTimeout(timeoutHandle);

      if (response.status === 401 && attempt < retries) {
        try {
          await refreshSession();
        } catch (_refreshErr) {
          // Session refresh failed — retry once with the original token
        }
        continue;
      }

      if (!response.ok) {
        const text = await response.text();
        throw new Error(`Server error (${response.status}): ${text}`);
      }

      return {
        ok: true,
        blob: await response.blob(),
        headers: response.headers,
      };
    } catch (error) {
      if (error?.name === "AbortError") {
        lastError = new Error("Server is taking too long to respond. Please try again.");
      } else
      if (error instanceof TypeError && /fetch/i.test(error.message || "")) {
        lastError = new Error("Network issue: unable to reach server. Please try again.");
      } else {
        lastError = error;
      }
      if (attempt > retries) break;
      await wait(retryDelayMs * attempt);
    }
  }

  throw lastError || new Error("Blob request failed unexpectedly");
}

export { API_BASE_URL, setSession, refreshSession };
