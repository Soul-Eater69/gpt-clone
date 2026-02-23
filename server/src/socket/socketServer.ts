/**
 * socket/socketServer.ts
 *
 * ┌─────────────────────────────────────────────────────────────────────────┐
 * │  HOW SESSIONS BRIDGE HTTP ↔ SOCKET.IO                                  │
 * │                                                                         │
 * │  Background                                                             │
 * │  ──────────                                                             │
 * │  When a browser opens a Socket.io connection it first performs an HTTP │
 * │  handshake (GET /socket.io/?…).  The browser automatically includes all │
 * │  cookies for the domain — including our "gpt.sid" session cookie.       │
 * │                                                                         │
 * │  The challenge is that socket.request is an IncomingMessage (raw Node  │
 * │  HTTP), NOT a full Express request.  express-session doesn't run        │
 * │  automatically for socket connections.                                  │
 * │                                                                         │
 * │  The solution                                                           │
 * │  ──────────                                                             │
 * │  We call getSessionMiddleware() which returns the SAME singleton        │
 * │  express-session instance used for HTTP routes.  We then apply it in    │
 * │  io.use() — Socket.io's equivalent of Express middleware.               │
 * │                                                                         │
 * │  io.use((socket, next) => {                                             │
 * │    sessionMiddleware(socket.request, {}, next);                         │
 * │  });                                                                    │
 * │                                                                         │
 * │  After this runs:                                                       │
 * │  • socket.request.session is a fully populated Session object          │
 * │  • The session store lookup is identical to what happens on HTTP        │
 * │  • session.userId is available immediately — no second round-trip       │
 * │                                                                         │
 * │  Rooms                                                                  │
 * │  ─────                                                                  │
 * │  Each authenticated user is placed into a Socket.io room named         │
 * │  "user:<userId>".  This lets us target events at a specific user        │
 * │  across all of their open tabs/devices without iterating all sockets.  │
 * └─────────────────────────────────────────────────────────────────────────┘
 */

import { Server as HttpServer } from "http";
import { Server as IOServer } from "socket.io";
import type { Request, Response, NextFunction } from "express";
import { env } from "../config/env";
import { getSessionMiddleware } from "../config/session";
import type {
  ServerToClientEvents,
  ClientToServerEvents,
  SocketData,
  AppSocket,
} from "../types";
import { registerChatHandlers } from "./handlers/chatHandler";

export function createSocketServer(httpServer: HttpServer): IOServer {
  const io = new IOServer<
    ClientToServerEvents,
    ServerToClientEvents,
    Record<string, never>,
    SocketData
  >(httpServer, {
    cors: {
      origin: env.CORS_ORIGINS,
      credentials: true, // Required so the session cookie is sent with the WS handshake
    },
    // Use both WebSocket and long-polling so the connection works behind
    // proxies that don't support WebSocket upgrades.
    transports: ["websocket", "polling"],
  });

  // ── Step 1: Session middleware ─────────────────────────────────────────
  // Apply the exact same express-session middleware that HTTP routes use.
  // After this runs, `socket.request.session` is a live Session object.
  const sessionMiddleware = getSessionMiddleware();

  io.use((socket, next) => {
    // socket.request is IncomingMessage — cast to Express Request/Response
    // so the session middleware signature is satisfied.
    // We pass an empty object as `res` because express-session only needs
    // it to call res.on('finish') for header flushing, which doesn't apply
    // to socket connections.
    sessionMiddleware(
      socket.request as Request,
      {} as Response,
      next as NextFunction
    );
  });

  // ── Step 2: Authentication guard ──────────────────────────────────────
  // After the session middleware above, socket.request.session is populated.
  // Reject the connection if there's no authenticated session.
  io.use((socket, next) => {
    const session = (socket.request as Request & { session: Express.Request["session"] }).session;
    const userId = (session as any)?.userId as string | undefined;

    if (!userId) {
      return next(new Error("UNAUTHORIZED"));
    }

    // Attach user info directly onto socket.data so handlers don't need to
    // touch the session on every event.
    socket.data.userId = userId;
    socket.data.username = (session as any).username;
    next();
  });

  // ── Step 3: Connection lifecycle ──────────────────────────────────────
  io.on("connection", (socket: AppSocket) => {
    const { userId, username } = socket.data;

    console.log(`[Socket] + ${username} (${userId}) connected  [sid: ${socket.id}]`);

    // Place the socket in a per-user room.
    // Multiple tabs → multiple sockets → all in the same room.
    socket.join(`user:${userId}`);

    // Register all chat-related event handlers.
    registerChatHandlers(io, socket);

    // Keep the session alive while the socket is connected.
    // touch() updates the session's expiry without requiring a full save.
    const touchInterval = setInterval(() => {
      const req = socket.request as Request;
      (req as any).session?.touch?.();
    }, 5 * 60 * 1000); // every 5 minutes

    socket.on("disconnect", (reason) => {
      clearInterval(touchInterval);
      console.log(`[Socket] - ${username} disconnected  reason=${reason}`);
    });
  });

  return io;
}
