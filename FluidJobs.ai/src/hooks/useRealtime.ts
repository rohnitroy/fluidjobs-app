import { useEffect, useRef, useCallback } from 'react';

const API_BASE = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

export type RealtimeEventType =
  | 'connected'
  | 'candidate_stage_moved'
  | 'candidate_added'
  | 'candidate_updated'
  | 'job_created'
  | 'job_updated'
  | 'user_created'
  | 'user_deleted'
  | 'interview_scheduled';

export interface RealtimeEvent {
  type: RealtimeEventType;
  accountId?: number | null;
  [key: string]: any;
}

type Handler = (event: RealtimeEvent) => void;

/**
 * Subscribe to real-time SSE events from the backend.
 * Automatically reconnects on disconnect.
 *
 * @param handlers - map of event type → callback
 * @param enabled  - set false to skip connecting (e.g. on public pages)
 */
export function useRealtime(
  handlers: Partial<Record<RealtimeEventType | '*', Handler>>,
  enabled = true
) {
  const esRef = useRef<EventSource | null>(null);
  const handlersRef = useRef(handlers);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep handlers ref fresh without re-subscribing
  useEffect(() => {
    handlersRef.current = handlers;
  });

  const connect = useCallback(() => {
    if (!enabled) return;

    const token =
      localStorage.getItem('superadmin_token') ||
      sessionStorage.getItem('fluidjobs_token') ||
      localStorage.getItem('token');

    if (!token) return;

    const url = `${API_BASE}/api/realtime/events?token=${encodeURIComponent(token)}`;
    const es = new EventSource(url);
    esRef.current = es;

    es.onmessage = (e) => {
      try {
        const event: RealtimeEvent = JSON.parse(e.data);
        const h = handlersRef.current;
        // Call specific handler
        if (h[event.type]) h[event.type]!(event);
        // Call wildcard handler
        if (h['*']) h['*']!(event);
      } catch (_) {}
    };

    es.onerror = () => {
      es.close();
      esRef.current = null;
      // Reconnect after 5s
      reconnectTimer.current = setTimeout(connect, 5000);
    };
  }, [enabled]);

  useEffect(() => {
    connect();
    return () => {
      esRef.current?.close();
      esRef.current = null;
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
    };
  }, [connect]);
}
