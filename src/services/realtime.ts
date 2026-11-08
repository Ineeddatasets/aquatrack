/**
 * Instant updates from the AquaTrack API over a WebSocket.
 *
 * The server says *what kind* of thing changed ("deliveries", "products"); live
 * queries (useApiQuery with `live`) then refresh through the normal API. One
 * shared connection serves the whole tab, opened while anything listens.
 *
 * If the socket can't connect (an old proxy, a flaky network) nothing breaks:
 * live queries keep polling, just less instantly. See useApiQuery.
 */
import { API_BASE_URL, TOKEN_CHANGE_EVENT, tokenStore, usingMockBackend } from "./api";

/** A change notice, or "*" after a reconnect: anything may have changed meanwhile. */
export type ChangeListener = (topics: readonly string[]) => void;

const listeners = new Set<ChangeListener>();
const statusListeners = new Set<(connected: boolean) => void>();

let socket: WebSocket | null = null;
let connected = false;
/** Whether a previous connection was up; a reconnect means updates may have been missed. */
let hadConnection = false;
let retryTimer: number | undefined;
let idleTimer: number | undefined;
let attempts = 0;

/** Same host and path as the API, with ws:// or wss:// to match http:// or https://. */
function socketUrl(): string {
  const url = new URL(API_BASE_URL, window.location.href);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.pathname = `${url.pathname.replace(/\/+$/, "")}/realtime`;
  url.search = "";
  return url.toString();
}

function setConnected(value: boolean): void {
  if (connected === value) return;
  connected = value;
  for (const listener of statusListeners) listener(value);
}

function emit(topics: readonly string[]): void {
  for (const listener of listeners) listener(topics);
}

function sendAuth(): void {
  if (socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: "auth", token: tokenStore.get() }));
  }
}

function connect(): void {
  if (socket || listeners.size === 0 || typeof window === "undefined") return;
  // In development without the API, the mock answers requests; there's nothing to hear.
  if (usingMockBackend()) return;

  let ws: WebSocket;
  try {
    ws = new WebSocket(socketUrl());
  } catch {
    scheduleReconnect();
    return;
  }
  socket = ws;

  ws.onopen = () => {
    attempts = 0;
    sendAuth();
  };
  ws.onmessage = (event) => {
    let message: { type?: string; topics?: unknown };
    try {
      message = JSON.parse(String(event.data)) as typeof message;
    } catch {
      return;
    }
    if (message.type === "ready") {
      const reconnected = hadConnection && !connected;
      hadConnection = true;
      setConnected(true);
      // After a dropped connection, changes made meanwhile were never announced.
      if (reconnected) emit(["*"]);
    } else if (message.type === "changed" && Array.isArray(message.topics)) {
      emit(message.topics.filter((t): t is string => typeof t === "string"));
    }
  };
  ws.onclose = () => {
    if (socket === ws) socket = null;
    setConnected(false);
    scheduleReconnect();
  };
  // An error is always followed by close, which handles the retry.
  ws.onerror = () => undefined;
}

/** Retries with growing waits (1s, 2s, 4s… up to 30s), spread out so a server restart isn't stampeded. */
function scheduleReconnect(): void {
  if (retryTimer !== undefined || listeners.size === 0) return;
  const delay = Math.min(30_000, 1000 * 2 ** attempts) * (0.75 + Math.random() * 0.5);
  attempts += 1;
  retryTimer = window.setTimeout(() => {
    retryTimer = undefined;
    connect();
  }, delay);
}

function disconnect(): void {
  window.clearTimeout(retryTimer);
  retryTimer = undefined;
  const ws = socket;
  socket = null;
  hadConnection = false;
  setConnected(false);
  ws?.close(1000, "No longer needed");
}

let started = false;
function startOnce(): void {
  if (started || typeof window === "undefined") return;
  started = true;
  // Signing in or out tells the server who's listening, so staff topics start or stop.
  window.addEventListener(TOKEN_CHANGE_EVENT, sendAuth);
  // Back online, or back to the tab after the computer slept: try again now.
  const retryNow = () => {
    if (socket || listeners.size === 0) return;
    window.clearTimeout(retryTimer);
    retryTimer = undefined;
    attempts = 0;
    connect();
  };
  window.addEventListener("online", retryNow);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") retryNow();
  });
}

/** Listens for changes. The connection opens with the first listener and closes after the last. */
export function subscribeToChanges(listener: ChangeListener): () => void {
  startOnce();
  listeners.add(listener);
  window.clearTimeout(idleTimer);
  connect();
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    // Page changes unsubscribe and resubscribe in quick succession; keep the socket through that.
    idleTimer = window.setTimeout(() => {
      if (listeners.size === 0) disconnect();
    }, 5000);
  };
}

/** Whether instant updates are flowing right now. */
export const isRealtimeConnected = (): boolean => connected;

export function onRealtimeStatus(listener: (connected: boolean) => void): () => void {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}
