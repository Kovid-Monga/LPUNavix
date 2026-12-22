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

export interface AssistantChatPayload {
  message: string;
  history: AssistantHistoryItem[];
  last_entity?: { id?: string; name?: string } | null;
  user_location?: AssistantUserLocation | null;
}

export interface AssistantFinalPayload {
  reply: string;
  actions?: AssistantMapAction[];
  suggestions?: string[];
  location_card?: AssistantLocationCard | null;
  location_cards?: AssistantLocationCard[] | null;
}

/**
 * Streams reply from the UNTOUCHED FastAPI chatbot endpoint (/api/agent/chat/stream),
 * falling back to /api/agent/chat and /api/chat exactly like js/assistant.js.
 */
export async function sendAssistantMessage(
  payload: AssistantChatPayload,
  onChunk: (token: string) => void,
  onFinal: (data: AssistantFinalPayload) => void,
): Promise<boolean> {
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
              if (evt.type === 'chunk' && typeof evt.text === 'string') {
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
                });
              } else if (evt.reply && !evt.type) {
                receivedFinal = true;
                onFinal({
                  reply: evt.reply,
                  actions: evt.actions || [],
                  suggestions: evt.suggestions || [],
                  location_card: evt.location_card || null,
                  location_cards: evt.location_cards || null,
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
    // fall through to non-streaming endpoints
  }

  // Fallback 1: /api/agent/chat
  try {
    const res = await fetch('/api/agent/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      onFinal({
        reply: data.reply || '',
        actions: data.actions || [],
        suggestions: data.suggestions || [],
        location_card: data.location_card || null,
        location_cards: data.location_cards || null,
      });
      return true;
    }
  } catch {
    // fall through to legacy /api/chat
  }

  // Fallback 2: legacy /api/chat
  const legacyRes = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: payload.message,
      history: payload.history,
      lastEntity: payload.last_entity || undefined,
    }),
  });
  if (!legacyRes.ok) throw new Error(`Assistant HTTP ${legacyRes.status}`);
  const data = await legacyRes.json();
  onFinal({
    reply: data.reply || '',
    actions: [],
    suggestions: data.chips || [],
    location_card: data.locationId ? { id: data.locationId, name: data.title } : null,
  });
  return true;
}
