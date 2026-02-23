/**
 * lib/socket.ts
 *
 * Socket.io client singleton.
 *
 * withCredentials: true — the session cookie is sent with the WebSocket
 * handshake so the server can validate the session without a separate
 * authentication step.
 *
 * We use a module-level singleton so the same socket instance is reused
 * across React re-renders.  Call connect() lazily (after login) and
 * disconnect() on logout.
 */

import { io, Socket } from "socket.io-client";

const SOCKET_URL =
  typeof window !== "undefined"
    ? process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:4000"
    : "";

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io(SOCKET_URL, {
      withCredentials: true, // Send "gpt.sid" cookie with handshake
      autoConnect: false,    // We connect manually after verifying auth
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    // Debug logging in development
    if (process.env.NODE_ENV === "development") {
      socket.onAny((event, ...args) => {
        console.debug("[Socket →]", event, args);
      });
    }
  }
  return socket;
}

export function connectSocket(): Socket {
  const s = getSocket();
  if (!s.connected) s.connect();
  return s;
}

export function disconnectSocket(): void {
  socket?.disconnect();
  socket = null; // Reset singleton so a fresh socket is created after re-login
}
