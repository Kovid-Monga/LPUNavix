import { useEffect, useRef, useState } from 'react';
import type { AssistantLocationCard, AssistantMapAction, AssistantMessage } from '@/types/campus';
import { useCampusApp } from '@/context/CampusAppContext';
import {
  sendAssistantMessage,
  type AssistantHistoryItem,
  type AssistantShownEntity,
  type AssistantStatusStep,
  type AssistantUserLocation,
} from '@/services/assistantApi';

const STORAGE_MESSAGES = 'lpunavix_assistant_chat_messages';
const STORAGE_HISTORY = 'lpunavix_assistant_session_history';
const STORAGE_LAST_ENTITY = 'lpunavix_assistant_last_entity';
const STORAGE_LAST_SHOWN = 'lpunavix_assistant_last_shown_entities';

const DEFAULT_GREETING: AssistantMessage = {
  role: 'bot',
  text: "Hi there! 😊 I'm your LPUNavix Campus Assistant ✨\n\nAsk me about the Central Library, Placement Cell (TPC), Shanti Devi Mittal Auditorium, faculty cabins, academic departments, blocks, hostels, or campus services!",
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInline(text: string): string {
  let escaped = escapeHtml(text);
  escaped = escaped.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  escaped = escaped.replace(/\*([^*]+?)\*/g, '<em>$1</em>');
  escaped = escaped.replace(/(?:-&gt;|&rarr;|→)/g, '<span class="assistant-arrow">→</span>');
  escaped = escaped.replace(/(?:·|&middot;)/g, '<span class="assistant-dot">·</span>');
  return escaped;
}

function sanitizeReplyText(text: string): string {
  if (!text) return '';
  let cleaned = text.replace(/\r\n/g, '\n');
  // Strip any CARDS: directive line immediately so it never flashes mid-stream
  cleaned = cleaned.replace(/(?:^|\n)\s*CARDS?\s*:[^\r\n]*/gi, '');
  const cutPatterns = [
    /(?:^|\b|\n)(?:suggested\s+)?(?:follow[-\s]?up\s*)?questions?[:\s-].*$/is,
    /(?:^|\b|\n)(?:q1|q\.1|question\s*1|\[q1\])\s*[:\-)].*$/is,
    /(?:^|\b|\n)1[.)]\s+.+?\?\s*2[.)].*$/is,
  ];
  for (const pat of cutPatterns) cleaned = cleaned.replace(pat, '');
  cleaned = cleaned.replace(/^(?:reply|assistant|response|answer)\b[:\s-]*/i, '');
  return cleaned.trim();
}

function formatResponseHtml(rawText: string): string {
  const cleanedText = sanitizeReplyText(rawText);
  if (!cleanedText) return '';
  return cleanedText
    .split(/(?:\n\s*\n)+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((para) => {
      const lines = para.split('\n').map((l) => formatInline(l.trim())).filter(Boolean);
      return `<p class="assistant-msg-para">${lines.join('<br>')}</p>`;
    })
    .join('');
}

function getCardMeta(card: AssistantLocationCard) {
  let icon = '📍';
  const cat = (card.category || '').toLowerCase();
  let tagText = card.category ? card.category.toUpperCase() : 'CAMPUS';
  if (cat.includes('study') || cat.includes('library')) { icon = '📚'; tagText = 'LIBRARY'; }
  else if (cat.includes('food') || cat.includes('canteen') || cat.includes('mall')) { icon = '🍔'; tagText = 'DINING'; }
  else if (cat.includes('health') || cat.includes('doctor')) { icon = '🏥'; tagText = 'HEALTH'; }
  else if (cat.includes('finance') || cat.includes('atm')) { icon = '🏧'; tagText = 'ATM'; }
  else if (cat.includes('stationery') || cat.includes('print')) { icon = '🖨️'; tagText = 'PRINT'; }
  else if (cat.includes('faculty') || cat.includes('hod')) { icon = '👨‍🏫'; tagText = 'FACULTY'; }
  else if (cat.includes('block') || cat.includes('academic')) { icon = '🏛️'; tagText = 'BLOCK'; }
  else if (cat.includes('direction') || cat.includes('route')) { icon = '🧭'; tagText = 'ROUTE'; }
  else if (card.subtitle && card.subtitle.length <= 16) { tagText = card.subtitle; }
  return { icon, tagText };
}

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
  const [statusText, setStatusText] = useState('Checking campus records...');
  const [statusSteps, setStatusSteps] = useState<AssistantStatusStep[]>([]);
  const lastEntityRef = useRef<{ id?: string; name?: string } | null>(null);
  const lastShownRef = useRef<AssistantShownEntity[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_LAST_ENTITY);
      if (raw) lastEntityRef.current = JSON.parse(raw);
      const rawShown = localStorage.getItem(STORAGE_LAST_SHOWN);
      if (rawShown) {
        const parsed = JSON.parse(rawShown);
        if (Array.isArray(parsed)) lastShownRef.current = parsed;
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_MESSAGES, JSON.stringify(messages.slice(-40)));
      localStorage.setItem(STORAGE_HISTORY, JSON.stringify(history.slice(-12)));
      if (lastEntityRef.current) {
        localStorage.setItem(STORAGE_LAST_ENTITY, JSON.stringify(lastEntityRef.current));
      }
      if (lastShownRef.current.length > 0) {
        localStorage.setItem(STORAGE_LAST_SHOWN, JSON.stringify(lastShownRef.current.slice(0, 6)));
      }
    } catch {
      // ignore
    }
  }, [messages, history]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, assistantOpen, statusText, statusSteps]);

  const clearHistory = () => {
    try {
      localStorage.removeItem(STORAGE_MESSAGES);
      localStorage.removeItem(STORAGE_HISTORY);
      localStorage.removeItem(STORAGE_LAST_ENTITY);
      localStorage.removeItem(STORAGE_LAST_SHOWN);
    } catch {
      // ignore
    }
    lastEntityRef.current = null;
    lastShownRef.current = [];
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
    setStatusText('Understanding your request…');
    setStatusSteps([]);

    setMessages((prev) => [...prev, { role: 'user', text }, { role: 'bot', text: '' }]);
    const nextHistory: AssistantHistoryItem[] = [...history, { role: 'user', content: text }];
    setHistory(nextHistory);

    let streamedText = '';
    const revealQueue: string[] = [];
    let revealTimer: number | null = null;

    const resetStreamBuffer = () => {
      if (revealTimer) {
        window.clearInterval(revealTimer);
        revealTimer = null;
      }
      revealQueue.length = 0;
      streamedText = '';
      setMessages((prev) => {
        const copy = [...prev];
        if (copy.length > 0 && copy[copy.length - 1].role === 'bot') {
          copy[copy.length - 1] = { ...copy[copy.length - 1], text: '' };
        }
        return copy;
      });
    };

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
          history: nextHistory.slice(-12),
          last_entity: lastEntityRef.current,
          last_shown_entities: lastShownRef.current,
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

          if (finalData.last_entity) {
            lastEntityRef.current = { id: finalData.last_entity.id, name: finalData.last_entity.name };
          } else {
            const card = finalData.location_card || finalData.location_cards?.[0] || null;
            if (card?.id || card?.title || card?.name) {
              lastEntityRef.current = { id: card.id, name: card.title || card.name };
            }
          }
          if (Array.isArray(finalData.last_shown_entities)) {
            lastShownRef.current = finalData.last_shown_entities.slice(0, 6);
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
          setHistory((prev) => [...prev, { role: 'assistant' as const, content: replyText }].slice(-12));
        },
        {
          onStatus: (label, steps) => {
            setStatusText(label);
            if (Array.isArray(steps) && steps.length > 0) {
              setStatusSteps(steps);
            }
          },
          onResetText: resetStreamBuffer,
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
      setStatusSteps([]);
    }
  };

  const renderActions = (actions?: AssistantMapAction[]) => {
    if (!Array.isArray(actions) || actions.length === 0) return null;
    return (
      <div className="assistant-actions">
        {actions.map((act, ai) => {
          if (act.action_type === 'SET_DIRECTIONS') {
            const dest = act.end?.label || act.end?.name || act.label || 'Destination';
            const origin = act.start?.label || act.start?.name || null;
            return (
              <button
                key={ai}
                type="button"
                className="assistant-action-btn assistant-action-btn--directions"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerShowOnMap(dest, origin, act.stops || []);
                }}
              >
                🧭 <strong>Get Directions</strong>
              </button>
            );
          }
          if (act.action_type === 'FLY_TO_LOCATION') {
            const dest = act.label || 'Campus Location';
            return (
              <button
                key={ai}
                type="button"
                className="assistant-action-btn assistant-action-btn--fly"
                onClick={(e) => {
                  e.stopPropagation();
                  if (act.coordinates && act.coordinates.length >= 2) {
                    mapEngineRef.current?.flyTo(act.coordinates, 18);
                  }
                  triggerShowOnMap(dest);
                }}
              >
                📍 <strong>View on Map</strong>
              </button>
            );
          }
          return null;
        })}
      </div>
    );
  };

  const renderCards = (msg: AssistantMessage) => {
    const cards: AssistantLocationCard[] = Array.isArray(msg.location_cards) && msg.location_cards.length > 0
      ? msg.location_cards
      : msg.location_card && (msg.location_card.title || msg.location_card.name)
        ? [msg.location_card]
        : [];

    // Exact rule from js/assistant.js: render individual cards if 1..3, 0 if > 3
    if (cards.length === 0 || cards.length > 3) {
      return cards.length === 0 ? renderActions(msg.actions) : null;
    }

    return cards.map((card, i) => {
      const title = card.title || card.name || 'Campus Place';
      const { icon, tagText } = getCardMeta(card);
      const effectiveActions = Array.isArray(card.actions) && card.actions.length > 0 ? card.actions : msg.actions;
      return (
        <div key={`${card.id || title}-${i}`} className="assistant-location-card">
          <div className="assistant-loc-card-header">
            <div className="assistant-loc-card-title">
              {icon} <strong>{title}</strong>
            </div>
            <span className="assistant-loc-card-tag">{tagText}</span>
          </div>
          <div className="assistant-loc-card-details">
            {card.subtitle && tagText !== card.subtitle && (
              <div className="assistant-loc-card-row" style={{ fontWeight: 600, color: 'var(--color-primary, #2563eb)' }}>
                <span className="assistant-loc-text">{card.subtitle}</span>
              </div>
            )}
            {(card.location || card.location_notation) && (
              <div className="assistant-loc-card-row">
                <span className="assistant-loc-icon">📍</span>
                <span className="assistant-loc-text">{card.location || card.location_notation}</span>
                {card.code && <span className="assistant-loc-badge">{card.code}</span>}
              </div>
            )}
            {card.hours && (
              <div className="assistant-loc-card-row">
                <span className="assistant-loc-icon">🕒</span>
                <span className="assistant-loc-text">{card.hours}</span>
              </div>
            )}
          </div>
          {effectiveActions && effectiveActions.length > 0 ? (
            renderActions(effectiveActions)
          ) : (
            <div className="assistant-actions">
              <button
                type="button"
                className="assistant-action-btn assistant-action-btn--fly"
                onClick={() => triggerShowOnMap(card.id || title)}
              >
                📍 <strong>View on Map</strong>
              </button>
            </div>
          )}
        </div>
      );
    });
  };

  return (
    <div className={`assistant-panel${assistantOpen ? '' : ' assistant-panel--hidden'}`}>
      <div className="assistant-header">
        <div className="assistant-title-wrap">
          <span className="assistant-title">Campus Assistant</span>
          <span className="assistant-subtitle">LPUNavix AI Guide</span>
        </div>
        <div className="assistant-header-actions">
          <button
            type="button"
            className="assistant-clear-btn"
            aria-label="Clear chat history"
            title="Clear chat history"
            onClick={clearHistory}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            </svg>
          </button>
          <button
            type="button"
            className="assistant-close"
            aria-label="Close assistant"
            title="Close assistant"
            onClick={() => setAssistantOpen(false)}
          >
            &times;
          </button>
        </div>
      </div>

      <div ref={scrollRef} className="assistant-messages" role="log" aria-live="polite">
        {messages.map((msg, idx) => {
          const isTyping = sending && msg.role === 'bot' && idx === messages.length - 1 && !msg.text;
          if (isTyping) {
            return (
              <div key={idx} className="assistant-msg assistant-msg--bot assistant-msg--typing">
                <div className="assistant-typing-container">
                  <span className="assistant-typing-label">{statusText}</span>
                  <span className="assistant-typing-dots">
                    <span className="typing-dot"></span>
                    <span className="typing-dot"></span>
                    <span className="typing-dot"></span>
                  </span>
                </div>
                {statusSteps.length > 1 && (
                  <ul className="assistant-status-steps" aria-live="polite">
                    {statusSteps.map((step) => (
                      <li
                        key={step.key}
                        className={`assistant-status-step${step.done ? ' assistant-status-step--done' : ''}`}
                      >
                        <span className="assistant-status-step-icon" aria-hidden="true">
                          {step.done ? '✓' : '•'}
                        </span>
                        <span>{step.done ? step.label.replace(/…$/, '') : step.label}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          }

          return (
            <div key={idx} className={`assistant-msg assistant-msg--${msg.role}`}>
              {msg.role === 'bot' ? (
                <div
                  className="assistant-msg-text"
                  dangerouslySetInnerHTML={{ __html: formatResponseHtml(msg.text) }}
                />
              ) : (
                <div className="assistant-msg-text">{msg.text}</div>
              )}
              {msg.role === 'bot' && renderCards(msg)}
              {msg.role === 'bot' && Array.isArray(msg.suggestions) && msg.suggestions.length > 0 && (
                <div className="assistant-followups">
                  <div className="assistant-followup-title">Suggested follow-up:</div>
                  {msg.suggestions.slice(0, 2).map((q, si) => (
                    <button key={si} type="button" className="assistant-followup-chip" onClick={() => handleSend(q)}>
                      <span className="assistant-followup-icon">💬</span>
                      <span className="assistant-followup-text">{q}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <form
        className="assistant-input-row"
        autoComplete="off"
        data-lpignore="true"
        data-form-type="other"
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
      >
        <input
          type="search"
          name="campus_assistant_message"
          className="assistant-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={sending}
          placeholder="Ask about central library, placement cell, faculty cabins, blocks…"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="send"
          data-lpignore="true"
          data-form-type="other"
        />
        <button type="submit" className="assistant-send" aria-label="Send message" disabled={sending}>
          Send
        </button>
      </form>
    </div>
  );
}
