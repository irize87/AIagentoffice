type MessageHandler = ((ev: { data: string }) => void) | null;
type CloseHandler = ((ev: { code: number }) => void) | null;

const sockets = new Map<string, Set<DemoSocket>>();

export class DemoSocket {
  url: string;
  readyState = 1;
  onopen: ((ev: unknown) => void) | null = null;
  onmessage: MessageHandler = null;
  onclose: CloseHandler = null;
  onerror: ((ev: unknown) => void) | null = null;
  private roomId: string;

  constructor(url: string) {
    this.url = url;
    this.roomId = new URL(url, "http://demo.local").searchParams.get("room_id") ?? "";
    let bucket = sockets.get(this.roomId);
    if (!bucket) {
      bucket = new Set();
      sockets.set(this.roomId, bucket);
    }
    bucket.add(this);
  }

  send(): void {
    /* 데모 소켓은 서버로 보내지 않는다 */
  }

  close(): void {
    this.readyState = 3;
    sockets.get(this.roomId)?.delete(this);
    this.onclose?.({ code: 1000 });
  }

  emit(payload: unknown): void {
    if (this.readyState !== 1) return;
    this.onmessage?.({ data: JSON.stringify(payload) });
  }
}

export function emitToRoom(roomId: string, payload: unknown): void {
  const bucket = sockets.get(roomId);
  if (!bucket) return;
  for (const socket of bucket) socket.emit(payload);
}

export function installDemoWebSocket(): void {
  const Native = window.WebSocket;
  const Patched = function WebSocketPatch(
    this: WebSocket,
    url: string | URL,
    protocols?: string | string[]
  ): WebSocket {
    if (String(url).includes("/ws/chat")) {
      return new DemoSocket(String(url)) as unknown as WebSocket;
    }
    return new Native(url, protocols);
  } as unknown as typeof WebSocket;
  Patched.CONNECTING = Native.CONNECTING;
  Patched.OPEN = Native.OPEN;
  Patched.CLOSING = Native.CLOSING;
  Patched.CLOSED = Native.CLOSED;
  window.WebSocket = Patched;
}
