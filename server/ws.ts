import type { Server as HttpServer } from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import type { BallEvent, ChatMessage, MatchRecord, PredictionEntry, WsServerPayload } from '../shared/types.ts';
import { db, verifyJwt } from './store.ts';

interface ExtendedSocket extends WebSocket {
  isAlive: boolean;
  matchRooms: Set<string>;
  chatRooms: Set<string>;
  userId: string | null;
}

class MatchWebSocketHub {
  private wss: WebSocketServer | null = null;
  private clients = new Set<ExtendedSocket>();
  private heartbeatTimer: NodeJS.Timeout | null = null;

  public attach(server: HttpServer): void {
    if (this.wss) return;
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', (ws: WebSocket, req) => {
      const sock = ws as ExtendedSocket;
      sock.isAlive = true;
      sock.matchRooms = new Set<string>();
      sock.chatRooms = new Set<string>();
      sock.userId = null;

      try {
        const host = req.headers.host || 'localhost:3000';
        const url = new URL(req.url || '/ws', `http://${host}`);
        const matchId = url.searchParams.get('matchId') || 'demo';
        const chatRoom = url.searchParams.get('chatRoom') || 'demo';
        const lastSeqParam = Number(url.searchParams.get('lastSeq') || '0');
        const lastSeq = Number.isFinite(lastSeqParam) && lastSeqParam >= 0 ? lastSeqParam : 0;

        // Optional cookie auth extraction
        const cookieHeader = req.headers.cookie || '';
        const tokenMatch = cookieHeader.match(/(?:^|;\s*)kb_token=([^;]+)/);
        if (tokenMatch) {
          const verified = verifyJwt(decodeURIComponent(tokenMatch[1]));
          if (verified) sock.userId = verified.sub;
        }

        sock.matchRooms.add(matchId);
        sock.chatRooms.add(chatRoom);
        this.clients.add(sock);

        const match = db.getMatch(matchId);
        const missedBalls = lastSeq > 0 ? db.getBalls(matchId, lastSeq, 100) : [];

        this.send(sock, {
          type: 'connected',
          matchId,
          match,
          missedBalls,
          onlineCount: this.clients.size,
        });

        this.broadcastPresence();
      } catch (err) {
        console.error('WS connection setup error:', err);
      }

      sock.on('pong', () => {
        sock.isAlive = true;
      });

      sock.on('message', (raw) => {
        try {
          const payload = JSON.parse(String(raw)) as {
            type?: string;
            matchId?: string;
            chatRoom?: string;
            lastSeq?: number;
          };

          if (payload.type === 'ping') {
            this.send(sock, { type: 'pong', onlineCount: this.clients.size });
          } else if (payload.type === 'subscribe' && payload.matchId) {
            sock.matchRooms.add(payload.matchId);
            const match = db.getMatch(payload.matchId);
            const lastSeq = typeof payload.lastSeq === 'number' && payload.lastSeq > 0 ? payload.lastSeq : 0;
            const missedBalls = lastSeq > 0 ? db.getBalls(payload.matchId, lastSeq, 100) : [];
            this.send(sock, {
              type: 'match:update',
              matchId: payload.matchId,
              match,
              missedBalls,
              onlineCount: this.clients.size,
            });
          } else if (payload.type === 'unsubscribe' && payload.matchId) {
            sock.matchRooms.delete(payload.matchId);
          } else if (payload.type === 'sync' && payload.matchId) {
            const lastSeq = typeof payload.lastSeq === 'number' ? payload.lastSeq : 0;
            const missedBalls = db.getBalls(payload.matchId, lastSeq, 100);
            const match = db.getMatch(payload.matchId);
            this.send(sock, {
              type: 'match:update',
              matchId: payload.matchId,
              match,
              missedBalls,
            });
          } else if (payload.type === 'join_chat' && payload.chatRoom) {
            sock.chatRooms.add(payload.chatRoom);
          }
        } catch {
          this.send(sock, { type: 'error', message: 'Invalid WebSocket payload format.' });
        }
      });

      sock.on('close', () => {
        this.clients.delete(sock);
        this.broadcastPresence();
      });

      sock.on('error', () => {
        this.clients.delete(sock);
      });
    });

    this.heartbeatTimer = setInterval(() => {
      for (const sock of this.clients) {
        if (!sock.isAlive) {
          this.clients.delete(sock);
          sock.terminate();
          continue;
        }
        sock.isAlive = false;
        sock.ping();
      }
    }, 25000);
  }

  private send(sock: ExtendedSocket, payload: WsServerPayload): void {
    if (sock.readyState === WebSocket.OPEN) {
      sock.send(JSON.stringify(payload));
    }
  }

  public getOnlineCount(): number {
    return this.clients.size;
  }

  public broadcastPresence(): void {
    const payload: WsServerPayload = { type: 'presence', onlineCount: this.clients.size };
    for (const sock of this.clients) {
      this.send(sock, payload);
    }
  }

  public broadcastBall(matchId: string, ball: BallEvent, match: MatchRecord): void {
    const payload: WsServerPayload = {
      type: 'ball:new',
      matchId,
      ball,
      match,
      onlineCount: this.clients.size,
    };
    for (const sock of this.clients) {
      if (sock.matchRooms.has(matchId)) {
        this.send(sock, payload);
      }
    }
  }

  public broadcastMatchReset(matchId: string, match: MatchRecord): void {
    const payload: WsServerPayload = {
      type: 'match:reset',
      matchId,
      match,
      onlineCount: this.clients.size,
    };
    for (const sock of this.clients) {
      if (sock.matchRooms.has(matchId)) {
        this.send(sock, payload);
      }
    }
  }

  public broadcastCommentaryUpdate(matchId: string, ballId: string, seq: number, text: string): void {
    const payload: WsServerPayload = {
      type: 'commentary:updated',
      matchId,
      commentary: { ballId, seq, text },
    };
    for (const sock of this.clients) {
      if (sock.matchRooms.has(matchId)) {
        this.send(sock, payload);
      }
    }
  }

  public broadcastChatMessage(roomId: string, chatMessage: ChatMessage): void {
    const payload: WsServerPayload = {
      type: 'chat:message',
      chatMessage,
    };
    for (const sock of this.clients) {
      if (sock.chatRooms.has(roomId) || sock.chatRooms.has('demo')) {
        this.send(sock, payload);
      }
    }
  }

  public broadcastPredictionResolved(prediction: PredictionEntry): void {
    const payload: WsServerPayload = {
      type: 'prediction:resolved',
      prediction,
    };
    for (const sock of this.clients) {
      if (sock.userId === prediction.userId) {
        this.send(sock, payload);
      }
    }
  }

  public close(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.wss?.close();
  }
}

export const wsHub = new MatchWebSocketHub();
