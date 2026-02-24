/**
 * index.ts — Server entry point
 *
 * Creates the HTTP server, attaches the Express app and Socket.io server,
 * then starts listening.  Handles graceful shutdown on SIGTERM/SIGINT.
 */

import http from "http";
import { env } from "./config/env";
import { createApp } from "./app";
import { createSocketServer } from "./socket/socketServer";

// Fail fast if any required env vars are missing
// (env.ts throws in its module-level code)

async function bootstrap() {
  // DB schema is initialised by database.ts at import time (before any
  // module calls db.prepare()), so no explicit call needed here.

  // 2. Create Express app
  const app = createApp();

  // 3. Wrap in a plain HTTP server so Socket.io can share it
  const httpServer = http.createServer(app);

  // 4. Attach Socket.io (shares the same port as Express)
  const io = createSocketServer(httpServer);
  // io is available here for future use (e.g. admin namespace)
  void io;

  // 5. Start listening
  httpServer.listen(env.PORT, () => {
    console.log(`
╔══════════════════════════════════════════════════════╗
║  GPT Clone Server                                    ║
║  ─────────────────────────────────────────────────  ║
║  HTTP  →  http://localhost:${env.PORT}                      ║
║  WS    →  ws://localhost:${env.PORT}                        ║
║  ENV   →  ${env.NODE_ENV.padEnd(41)}║
╚══════════════════════════════════════════════════════╝
    `);
  });

  // 6. Graceful shutdown
  const shutdown = (signal: string) => {
    console.log(`\n[Server] Received ${signal}. Shutting down gracefully…`);
    httpServer.close(() => {
      console.log("[Server] HTTP server closed.");
      process.exit(0);
    });

    // Force-exit after 10 s if connections are still open
    setTimeout(() => {
      console.error("[Server] Force exit after timeout.");
      process.exit(1);
    }, 10_000);
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));

  process.on("unhandledRejection", (reason) => {
    console.error("[Server] Unhandled Rejection:", reason);
  });
}

bootstrap().catch((err) => {
  console.error("[Server] Fatal error during bootstrap:", err);
  process.exit(1);
});
