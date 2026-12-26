import type { AssistantLocationCard, AssistantMapAction } from '@/types/campus';

export interface AssistantHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

export interface AssistantUserLocation {
  lat: number;
  lng: number;
  accuracy_m: number;
  consented: boolean;
}

export interface AssistantShownEntity {
  id?: string;
  name?: string;
  category?: string;
  type?: string;
  location?: string;
  hours?: string;
  code?: string;
  coordinates?: [number, number] | null;
}

export interface AssistantChatPayload {
  message: string;
  history: AssistantHistoryItem[];
  last_entity?: { id?: string; name?: string } | null;
  last_shown_entities?: AssistantShownEntity[] | null;
  user_location?: AssistantUserLocation | null;
}

export interface AssistantFinalPayload {
  reply: string;
  actions?: AssistantMapAction[];
  suggestions?: string[];
  location_card?: AssistantLocationCard | null;
  location_cards?: AssistantLocationCard[] | null;
  last_entity?: AssistantShownEntity | null;
  last_shown_entities?: AssistantShownEntity[] | null;
}

export interface AssistantStatusStep {
  key: string;
  label: string;
  done: boolean;
}

export interface AssistantStreamCallbacks {
  onChunk: (token: string) => void;
  onFinal: (data: AssistantFinalPayload) => void;
  onStatus?: (text: string, steps?: AssistantStatusStep[]) => void;
  onResetText?: () => void;
}

/**
 * Streams reply from the new Tool-Calling FastAPI endpoint (/api/agent/chat/stream),
 * falling back only to /api/agent/chat (never to legacy /api/chat).
 */
export async function sendAssistantMessage(
  payload: AssistantChatPayload,
  onChunk: (token: string) => void,
  onFinal: (data: AssistantFinalPayload) => void,
  extra?: Pick<AssistantStreamCallbacks, 'onStatus' | 'onResetText'>,
): Promise<boolean> {
  const onStatus = extra?.onStatus;
  const onResetText = extra?.onResetText;

  try {
    const streamRes = await fetch('/api/agent/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (streamRes.ok && streamRes.body) {
      const reader = streamRes.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let receivedFinal = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const rawEvent of events) {
          const lines = rawEvent.split('\n');
          for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr || jsonStr === '[DONE]') continue;
            try {
              const evt = JSON.parse(jsonStr);
              if (evt.type === 'status' && typeof evt.text === 'string') {
                const steps = Array.isArray(evt.steps) ? (evt.steps as AssistantStatusStep[]) : undefined;
                onStatus?.(evt.text, steps);
              } else if (evt.type === 'reset_text') {
                onResetText?.();
              } else if (evt.type === 'chunk' && typeof evt.text === 'string') {
                onChunk(evt.text);
              } else if (evt.type === 'token' && typeof evt.content === 'string') {
                onChunk(evt.content);
              } else if (evt.type === 'final' || evt.type === 'done') {
                receivedFinal = true;
                const d = evt.data || evt;
                onFinal({
                  reply: d.reply || '',
                  actions: d.actions || [],
                  suggestions: d.suggestions || [],
                  location_card: d.location_card || null,
                  location_cards: d.location_cards || null,
                  last_entity: d.last_entity || null,
                  last_shown_entities: d.last_shown_entities || null,
                });
              } else if (evt.reply && !evt.type) {
                receivedFinal = true;
                onFinal({
                  reply: evt.reply,
                  actions: evt.actions || [],
                  suggestions: evt.suggestions || [],
                  location_card: evt.location_card || null,
                  location_cards: evt.location_cards || null,
                  last_entity: evt.last_entity || null,
                  last_shown_entities: evt.last_shown_entities || null,
                });
              }
            } catch {
              // ignore malformed SSE chunk
            }
          }
        }
      }

      if (receivedFinal) return true;
    }
  } catch {
    // fall through to non-streaming /api/agent/chat
  }

  // Fallback: non-streaming /api/agent/chat (same new tool-calling backend)
  const res = await fetch('/api/agent/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Assistant HTTP ${res.status}`);
  const data = await res.json();
  onFinal({
    reply: data.reply || '',
    actions: data.actions || [],
    suggestions: data.suggestions || [],
    location_card: data.location_card || null,
    location_cards: data.location_cards || null,
    last_entity: data.last_entity || null,
    last_shown_entities: data.last_shown_entities || null,
  });
  return true;
}
