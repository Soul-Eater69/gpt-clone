/**
 * lib/api.ts
 *
 * Axios instance pre-configured for the Express backend.
 *
 * Key points:
 *  • baseURL uses the Next.js rewrite proxy (/api → :4000/api)
 *    so cookies are sent to the same origin — no CORS issues.
 *  • withCredentials: true ensures the session cookie ("gpt.sid")
 *    is included in every request.
 *  • On 401, the interceptor redirects to /login.
 */

import axios from "axios";

export const api = axios.create({
  baseURL: "/api",
  withCredentials: true, // CRITICAL — sends the session cookie cross-origin
  headers: { "Content-Type": "application/json" },
  timeout: 15_000,
});

// Redirect to login on 401 (session expired or logged out)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
        window.location.href = "/login";
      }
    }
    return Promise.reject(error instanceof Error ? error : new Error(String(error)));
  }
);

// ── Auth helpers ─────────────────────────────────────────────────────────────

export const authApi = {
  register: (data: { username: string; email: string; password: string }) =>
    api.post<{ user: { id: string; username: string; email: string } }>("/auth/register", data),

  login: (data: { email: string; password: string }) =>
    api.post<{ user: { id: string; username: string; email: string } }>("/auth/login", data),

  logout: () => api.post("/auth/logout"),

  me: () =>
    api.get<{
      user: { id: string; username: string; email: string };
      session: { expiresAt: string; maxAge: number };
    }>("/auth/me"),
};

// ── Conversation helpers ──────────────────────────────────────────────────────

export const conversationsApi = {
  list: () =>
    api.get<{ conversations: import("@/types").Conversation[] }>("/conversations"),

  get: (id: string) =>
    api.get<{
      conversation: import("@/types").Conversation;
      messages: import("@/types").Message[];
    }>(`/conversations/${id}`),

  create: (model?: string) =>
    api.post<{ conversation: import("@/types").Conversation }>("/conversations", { model }),

  delete: (id: string) => api.delete(`/conversations/${id}`),
};
