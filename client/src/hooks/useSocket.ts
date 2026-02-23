"use client";

/**
 * hooks/useSocket.ts
 *
 * Returns a stable reference to the Socket.io client.
 * Subscribes to connection lifecycle events and exposes connection status.
 */

import { useEffect, useState } from "react";
import { getSocket } from "@/lib/socket";
import type { Socket } from "socket.io-client";

interface SocketState {
  socket: Socket;
  connected: boolean;
}

export function useSocket(): SocketState {
  const socket = getSocket();
  const [connected, setConnected] = useState(socket.connected);

  useEffect(() => {
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);

    // Sync initial state in case the socket connected before this hook ran
    setConnected(socket.connected);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
    };
  }, [socket]);

  return { socket, connected };
}
