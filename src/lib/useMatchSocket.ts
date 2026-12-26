import { useEffect, useRef, useState } from 'react';
import type { BallEvent, ChatMessage, MatchRecord, PredictionEntry, WsServerPayload } from '../../shared/types.ts';
import { apiClient } from './api.ts';

export type ConnectionState = 'connecting' | 'connected' | 'reconnecting';

interface UseMatchSocketOptions {
  matchId: string;
  onMatchUpdate: (match: MatchRecord, isReset?: boolean) => void;
  onBallsReceived: (balls: BallEvent[], replace?: boolean) => void;
  onCommentaryUpdated: (ballId: string, text: string) => void;
  onChatMessage: (msg: ChatMessage) => void;
  onPredictionResolved: (pred: PredictionEntry) => void;
}

export function useMatchSocket({
  matchId,
  onMatchUpdate,
  onBallsReceived,
  onCommentaryUpdated,
  onChatMessage,
  onPredictionResolved,
}: UseMatchSocketOptions) {
  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
  const [onlineCount, setOnlineCount] = useState<number>(1);
  const lastSeqRef = useRef<number>(0);
  const seenBallIdsRef = useRef<Set<string>>(new Set());
  const callbacksRef = useRef({
    onMatchUpdate,
    onBallsReceived,
    onCommentaryUpdated,
    onChatMessage,
    onPredictionResolved,
  });

  callbacksRef.current = {
    onMatchUpdate,
    onBallsReceived,
    onCommentaryUpdated,
    onChatMessage,
    onPredictionResolved,
  };

  useEffect(() => {
    let active = true;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    const recordAndEmitBalls = (balls: BallEvent[], replace = false) => {
      if (replace) {
        seenBallIdsRef.current.clear();
        lastSeqRef.current = 0;
      }
      const unique: BallEvent[] = [];
      for (const b of balls) {
        if (!seenBallIdsRef.current.has(b.id)) {
          seenBallIdsRef.current.add(b.id);
          unique.push(b);
          if (b.seq > lastSeqRef.current) lastSeqRef.current = b.seq;
        }
      }
      if (unique.length > 0 || replace) {
        callbacksRef.current.onBallsReceived(unique, replace);
      }
    };

    const recoverMissed = async (targetMatchId: string) => {
      try {
        const res = await apiClient.getBalls(targetMatchId, lastSeqRef.current, 120);
        if (active && res.balls.length > 0) {
          recordAndEmitBalls(res.balls);
        }
      } catch {
        // Silent recovery retry happens on next reconnect
      }
    };

    const connect = () => {
      if (!active) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}&chatRoom=demo&lastSeq=${lastSeqRef.current}`;

      setConnectionState(attempt === 0 ? 'connecting' : 'reconnecting');
      ws = new WebSocket(url);

      ws.onopen = () => {
        if (!active) return;
        attempt = 0;
        setConnectionState('connected');
      };

      ws.onmessage = (event) => {
        if (!active) return;
        try {
          const payload = JSON.parse(String(event.data)) as WsServerPayload;
          if (typeof payload.onlineCount === 'number') {
            setOnlineCount(payload.onlineCount);
          }

          if (payload.type === 'connected') {
            if (payload.match) {
              callbacksRef.current.onMatchUpdate(payload.match);
            }
            if (payload.missedBalls && payload.missedBalls.length > 0) {
              recordAndEmitBalls(payload.missedBalls);
            }
          } else if (payload.type === 'ball:new' && payload.match && payload.ball) {
            if (payload.ball.seq > lastSeqRef.current + 1 && lastSeqRef.current > 0) {
              recoverMissed(payload.match.id);
            }
            recordAndEmitBalls([payload.ball]);
            callbacksRef.current.onMatchUpdate(payload.match);
          } else if (payload.type === 'match:update' && payload.match) {
            callbacksRef.current.onMatchUpdate(payload.match);
            if (payload.missedBalls && payload.missedBalls.length > 0) {
              recordAndEmitBalls(payload.missedBalls);
            }
          } else if (payload.type === 'match:reset' && payload.match) {
            callbacksRef.current.onMatchUpdate(payload.match, true);
            recordAndEmitBalls(payload.match.recentBalls, true);
          } else if (payload.type === 'commentary:updated' && payload.commentary) {
            callbacksRef.current.onCommentaryUpdated(
              payload.commentary.ballId,
              payload.commentary.text,
            );
          } else if (payload.type === 'chat:message' && payload.chatMessage) {
            callbacksRef.current.onChatMessage(payload.chatMessage);
          } else if (payload.type === 'prediction:resolved' && payload.prediction) {
            callbacksRef.current.onPredictionResolved(payload.prediction);
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onclose = () => {
        if (!active) return;
        setConnectionState('reconnecting');
        const delay = Math.min(8000, 1000 * Math.pow(1.6, attempt));
        attempt += 1;
        reconnectTimer = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    const pingInterval = setInterval(() => {
      if (ws?.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, 20000);

    return () => {
      active = false;
      clearInterval(pingInterval);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [matchId]);

  return { connectionState, onlineCount };
}
