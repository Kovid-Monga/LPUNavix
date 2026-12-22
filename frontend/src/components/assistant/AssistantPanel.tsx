import React, { useEffect, useRef, useState } from 'react';
import { MapPin, Send, Trash2, X } from 'lucide-react';
import type { AssistantLocationCard, AssistantMessage } from '@/types/campus';
import { useCampusApp } from '@/context/CampusAppContext';
import { sendAssistantMessage, type AssistantHistoryItem, type AssistantUserLocation } from '@/services/assistantApi';

// Exact same localStorage keys as js/assistant.js
const STORAGE_MESSAGES = 'lpunavix_assistant_chat_messages';
const STORAGE_HISTORY = 'lpunavix_assistant_session_history';
const STORAGE_LAST_ENTITY = 'lpunavix_assistant_last_entity';

const DEFAULT_GREETING: AssistantMessage = {
  role: 'bot',
  text: "Hi there! I'm your LPUNavix Campus Assistant.\n\nAsk me about the Central Library, Placement Cell (TPC), Shanti Devi Mittal Auditorium, faculty cabins, academic departments, blocks, hostels, or campus services!",
};

function loadSavedMessages(): AssistantMessage[] {
  try {
    const raw = localStorage.getItem(STORAGE_MESSAGES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return [DEFAULT_GREETING];
}

function loadSavedHistory(): AssistantHistoryItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_HISTORY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export function AssistantPanel() {
  const { assistantOpen, setAssistantOpen, mapEngineRef, triggerShowOnMap } = useCampusApp();
  const [messages, setMessages] = useState<AssistantMessage[]>(loadSavedMessages);
  const [history, setHistory] = useState<AssistantHistoryItem[]>(loadSavedHistory);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const lastEntityRef = useRef<{ id?: string; name?: string } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_LAST_ENTITY);
      if (raw) lastEntityRef.current = JSON.parse(raw);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_MESSAGES, JSON.stringify(messages.slice(-40)));
      localStorage.setItem(STORAGE_HISTORY, JSON.stringify(history.slice(-10)));
      if (lastEntityRef.current) {
        localStorage.setItem(STORAGE_LAST_ENTITY, JSON.stringify(lastEntityRef.current));
      }
    } catch {
      // ignore
    }
  }, [messages, history]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, assistantOpen]);

  const clearHistory = () => {
    try {
      localStorage.removeItem(STORAGE_MESSAGES);
      localStorage.removeItem(STORAGE_HISTORY);
      localStorage.removeItem(STORAGE_LAST_ENTITY);
    } catch {
      // ignore
    }
    lastEntityRef.current = null;
    setMessages([DEFAULT_GREETING]);
    setHistory([]);
  };

  const getUserLocation = async (): Promise<AssistantUserLocation | null> => {
    const engine = mapEngineRef.current;
    if (engine?.currentUserCoords) {
      return {
        lat: engine.currentUserCoords[0],
        lng: engine.currentUserCoords[1],
        accuracy_m: engine.currentUserAccuracy || 10,
        consented: true,
      };
    }
    if (!navigator.geolocation) return null;
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 3500, enableHighAccuracy: true }),
      );
      return {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy_m: pos.coords.accuracy || 15,
        consented: true,
      };
    } catch {
      return null;
    }
  };

  const handleSend = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    setInput('');
    setSending(true);

    setMessages((prev) => [...prev, { role: 'user', text }, { role: 'bot', text: '' }]);
    const nextHistory: AssistantHistoryItem[] = [...history, { role: 'user', content: text }];
    setHistory(nextHistory);

    let streamedText = '';
    const revealQueue: string[] = [];
    let revealTimer: number | null = null;

    const flushQueue = () => {
      if (revealTimer) return;
      revealTimer = window.setInterval(() => {
        if (revealQueue.length === 0) {
          if (revealTimer) {
            window.clearInterval(revealTimer);
            revealTimer = null;
          }
          return;
        }
        const ch = revealQueue.shift() || '';
        streamedText += ch;
        const snapshot = streamedText;
        setMessages((prev) => {
          const copy = [...prev];
          if (copy.length > 0 && copy[copy.length - 1].role === 'bot') {
            copy[copy.length - 1] = { ...copy[copy.length - 1], text: snapshot };
          }
          return copy;
        });
      }, 18);
    };

    try {
      const userLocation = await getUserLocation();
      await sendAssistantMessage(
        {
          message: text,
          history: nextHistory.slice(-10),
          last_entity: lastEntityRef.current,
          user_location: userLocation,
        },
        (chunk) => {
          for (const ch of chunk) revealQueue.push(ch);
          flushQueue();
        },
        (finalData) => {
          if (revealTimer) {
            window.clearInterval(revealTimer);
            revealTimer = null;
          }
          revealQueue.length = 0;

          const card = finalData.location_card || finalData.location_cards?.[0] || null;
          if (card?.id || card?.name) {
            lastEntityRef.current = { id: card.id, name: card.name || card.title };
          }

          const replyText = finalData.reply || streamedText || "Sorry, I couldn't get a response right now.";
          setMessages((prev) => {
            const copy = [...prev];
            if (copy.length > 0 && copy[copy.length - 1].role === 'bot') {
              copy[copy.length - 1] = {
                role: 'bot',
                text: replyText,
                actions: finalData.actions || [],
                suggestions: finalData.suggestions || [],
                location_card: finalData.location_card || null,
                location_cards: finalData.location_cards || null,
              };
            }
            return copy;
          });
          setHistory((prev) =>
            [...prev, { role: 'assistant' as const, content: replyText }].slice(-10),
          );
        },
      );
    } catch {
      if (revealTimer) window.clearInterval(revealTimer);
      setMessages((prev) => {
        const copy = [...prev];
        if (copy.length > 0 && copy[copy.length - 1].role === 'bot') {
          copy[copy.length - 1] = {
            role: 'bot',
            text: "Sorry, I'm having trouble connecting to the Campus Assistant right now.",
          };
        }
        return copy;
      });
    } finally {
      setSending(false);
    }
  };

  if (!assistantOpen) return null;

  const renderCards = (msg: AssistantMessage) => {
    const cards: AssistantLocationCard[] = msg.location_cards?.length
      ? msg.location_cards
      : msg.location_card
        ? [msg.location_card]
        : [];
    if (cards.length === 0) return null;

    return (
      <div className="mt-2 flex flex-col gap-1.5">
        {cards.map((card, i) => {
          const title = card.name || card.title || 'Campus Place';
          return (
            <button
              key={`${card.id || title}-${i}`}
              type="button"
              onClick={() => triggerShowOnMap(card.id || title)}
              className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-app border border-line-light text-left hover:bg-pill transition-colors"
            >
              <div className="min-w-0">
                <div className="text-[12.5px] font-bold text-ink-primary truncate">{title}</div>
                <div className="text-[11px] text-ink-secondary truncate">
                  {card.location_notation || card.type || card.category || 'Tap to view on map'}
                </div>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-brand-primary text-ink-inverse text-[10.5px] font-bold shrink-0">
                <MapPin className="w-3 h-3" /> Map
              </span>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <section className="fixed right-3 left-3 md:left-auto md:right-5 bottom-[80px] md:bottom-5 md:w-[390px] h-[540px] max-h-[75vh] z-40 glass-panel rounded-3xl flex flex-col overflow-hidden animate-fade-in">
      <div className="flex items-center justify-between px-4 py-3 bg-surface border-b border-line-light shrink-0">
        <div>
          <div className="text-[14.5px] font-extrabold text-ink-primary">Campus Assistant</div>
          <div className="text-[11px] text-ink-secondary">LPUNavix AI Guide</div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Clear chat history"
            onClick={clearHistory}
            className="w-8 h-8 rounded-full flex items-center justify-center text-ink-secondary hover:bg-pill"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Close"
            onClick={() => setAssistantOpen(false)}
            className="w-8 h-8 rounded-full flex items-center justify-center text-ink-secondary hover:bg-pill"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-3">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] whitespace-pre-wrap leading-relaxed ${
              msg.role === 'user'
                ? 'self-end bg-brand-primary text-ink-inverse font-medium'
                : 'self-start bg-card border border-line-light text-ink-primary'
            }`}
          >
            {msg.text || (sending && idx === messages.length - 1 ? '...' : '')}
            {msg.role === 'bot' && renderCards(msg)}
            {msg.role === 'bot' && msg.suggestions && msg.suggestions.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {msg.suggestions.map((s, si) => (
                  <button
                    key={si}
                    type="button"
                    onClick={() => handleSend(s)}
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-pill text-ink-primary hover:bg-pill-hover border border-line-light"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="flex items-center gap-2 p-3 border-t border-line-light bg-surface shrink-0"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about blocks, food, cabins..."
          disabled={sending}
          className="flex-1 bg-app border border-line-light rounded-full px-4 py-2 text-[13px] text-ink-primary outline-none focus:border-line-focus"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="w-9 h-9 rounded-full bg-brand-primary text-ink-inverse flex items-center justify-center disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </section>
  );
}
