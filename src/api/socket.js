import { io } from 'socket.io-client';
import { API_BASE_URL } from './client';

let socketInstance = null;
let connectedToken = null;

export function connectSocket(token) {
  if (!API_BASE_URL || !token) return null;
  if (socketInstance && connectedToken === token) return socketInstance;

  disconnectSocket();
  let origin;
  try { origin = new URL(API_BASE_URL).origin; } catch { return null; }
  socketInstance = io(origin, { auth: { token }, reconnection: true });
  connectedToken = token;
  return socketInstance;
}

export function disconnectSocket(expectedSocket) {
  if (expectedSocket && socketInstance !== expectedSocket) return;
  if (!socketInstance) return;
  const currentSocket = socketInstance;
  socketInstance = null;
  connectedToken = null;
  currentSocket.removeAllListeners();
  currentSocket.disconnect();
}

export function getSocket() {
  return socketInstance;
}
