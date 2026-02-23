"use client";

/**
 * context/AuthContext.tsx
 *
 * Provides authentication state to the entire application.
 *
 * On mount, calls GET /api/auth/me to check if the session cookie is
 * still valid.  If so, the user is considered authenticated and the
 * Socket.io connection is opened.
 *
 * On logout, destroys the session server-side, closes the socket,
 * and clears local state.
 */

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import { authApi } from "@/lib/api";
import { connectSocket, disconnectSocket } from "@/lib/socket";
import type { User } from "@/types";

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // ── Session hydration ────────────────────────────────────────────────────
  // Called once on app load to check the session cookie.
  // This is why you don't need to store a JWT in localStorage — the browser
  // sends the httpOnly cookie automatically and we just ask the server
  // whether it's valid.
  useEffect(() => {
    authApi
      .me()
      .then(({ data }) => {
        setUser(data.user);
        connectSocket(); // Open WS connection once we know the user is authed
      })
      .catch(() => {
        setUser(null); // Session invalid / expired
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { data } = await authApi.login({ email, password });
    setUser(data.user);
    connectSocket();
  }, []);

  const register = useCallback(
    async (username: string, email: string, password: string) => {
      const { data } = await authApi.register({ username, email, password });
      setUser(data.user);
      connectSocket();
    },
    []
  );

  const logout = useCallback(async () => {
    await authApi.logout();
    disconnectSocket();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within <AuthProvider>");
  return ctx;
}
