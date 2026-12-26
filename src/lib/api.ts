import axios from 'axios';
import type {
  AskMessage,
  BallEvent,
  ChatMessage,
  LeaderboardEntry,
  MatchPredictionAnalytics,
  MatchRecord,
  PredictionEntry,
  UserPublic,
} from '../../shared/types.ts';

let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'KrikbuzzLive',
  },
  timeout: 30000,
});

api.interceptors.request.use((config) => {
  if (memoryToken) {
    config.headers.Authorization = `Bearer ${memoryToken}`;
  }
  return config;
});

export function getApiErrorMessage(err: unknown, fallback = 'Something went wrong.'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { error?: string } | undefined;
    if (data?.error) return data.error;
    if (err.message) return err.message;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}

export const apiClient = {
  // Auth
  me: async (): Promise<UserPublic | null> => {
    const { data } = await api.get<{ user: UserPublic | null }>('/auth/me');
    return data.user;
  },
  register: async (payload: {
    username: string;
    email: string;
    displayName: string;
    password: string;
    favoriteTeam: string;
  }): Promise<{ token: string; user: UserPublic }> => {
    const { data } = await api.post<{ token: string; user: UserPublic }>('/auth/register', payload);
    setAuthToken(data.token);
    return data;
  },
  login: async (identifier: string, password: string): Promise<{ token: string; user: UserPublic }> => {
    const { data } = await api.post<{ token: string; user: UserPublic }>('/auth/login', {
      identifier,
      password,
    });
    setAuthToken(data.token);
    return data;
  },
  logout: async (): Promise<void> => {
    await api.post('/auth/logout');
    setAuthToken(null);
  },
  updateProfile: async (payload: {
    displayName?: string;
    favoriteTeam?: string;
    currentPassword?: string;
    newPassword?: string;
  }): Promise<UserPublic | null> => {
    const { data } = await api.patch<{ user: UserPublic | null }>('/auth/profile', payload);
    return data.user;
  },

  // Matches
  getMatches: async (q = '', status = 'all'): Promise<{ matches: MatchRecord[]; onlineClients: number }> => {
    const { data } = await api.get<{ matches: MatchRecord[]; onlineClients: number }>('/matches', {
      params: { q: q || undefined, status: status !== 'all' ? status : undefined },
    });
    return data;
  },
  getMatch: async (matchId: string): Promise<{ match: MatchRecord; onlineClients: number }> => {
    const { data } = await api.get<{ match: MatchRecord; onlineClients: number }>(`/matches/${matchId}`);
    return data;
  },
  getBalls: async (matchId: string, afterSeq = 0, limit = 120): Promise<{ balls: BallEvent[]; lastSeq: number }> => {
    const { data } = await api.get<{ balls: BallEvent[]; lastSeq: number }>(`/matches/${matchId}/balls`, {
      params: { after_seq: afterSeq, limit },
    });
    return data;
  },
  refreshInsight: async (matchId: string): Promise<MatchRecord['aiInsight']> => {
    const { data } = await api.post<{ aiInsight: MatchRecord['aiInsight'] }>(`/matches/${matchId}/insight`);
    return data.aiInsight;
  },

  // Analytics & Predictions
  explainPrediction: async (matchId: string): Promise<MatchPredictionAnalytics> => {
    const { data } = await api.post<{ analytics: MatchPredictionAnalytics }>(
      `/matches/${matchId}/analytics/explain`,
    );
    return data.analytics;
  },
  getPredictions: async (params?: { matchId?: string; mine?: boolean }): Promise<PredictionEntry[]> => {
    const { data } = await api.get<{ predictions: PredictionEntry[] }>('/predictions', { params });
    return data.predictions;
  },
  createPrediction: async (payload: {
    matchId: string;
    market: 'match_winner' | 'next_over_runs' | 'wicket_next_12';
    selection: string;
    pointsWager: number;
  }): Promise<{ prediction: PredictionEntry; user: UserPublic }> => {
    const { data } = await api.post<{ prediction: PredictionEntry; user: UserPublic }>('/predictions', payload);
    return data;
  },

  // Leaderboard
  getLeaderboard: async (
    period: 'overall' | 'weekly',
  ): Promise<{ entries: LeaderboardEntry[]; myRank: LeaderboardEntry | null }> => {
    const { data } = await api.get<{ entries: LeaderboardEntry[]; myRank: LeaderboardEntry | null }>(
      '/leaderboard',
      { params: { period } },
    );
    return data;
  },

  // Chat
  getChatMessages: async (roomId = 'demo'): Promise<{ messages: ChatMessage[]; onlineClients: number }> => {
    const { data } = await api.get<{ messages: ChatMessage[]; onlineClients: number }>(`/chat/${roomId}`);
    return data;
  },
  sendChatMessage: async (roomId: string, message: string): Promise<ChatMessage> => {
    const { data } = await api.post<{ message: ChatMessage }>(`/chat/${roomId}`, { message });
    return data.message;
  },

  // Ask the Match
  askMatch: async (
    matchId: string,
    question: string,
    history: AskMessage[],
  ): Promise<{ answer: string; snapshotAt: string; score: string }> => {
    const { data } = await api.post<{ answer: string; snapshotAt: string; score: string }>(
      `/matches/${matchId}/ask`,
      {
        question,
        history: history.filter((m) => !m.error).slice(-8),
      },
    );
    return data;
  },
};
