import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  MessageSquarePlus,
  RefreshCw,
  SendHorizontal,
} from 'lucide-react';
import { api } from '../api.js';

const SCENARIOS = [
  {
    id: 'job_interview',
    label: 'Job interview',
    brief: 'Hiring manager discussing a recent project challenge and how you resolved it.',
  },
  {
    id: 'client_escalation',
    label: 'Client escalation',
    brief: 'Enterprise client asking for an update on a delayed deliverable.',
  },
  {
    id: 'networking_coffee',
    label: 'Networking coffee',
    brief: 'Industry peer chatting about current work, goals, and shared interests.',
  },
  {
    id: 'ielts_part_3',
    label: 'IELTS Part 3',
    brief: 'Examiner asking abstract follow-up questions about technology and society.',
  },
];

export default function RoleplayStudio() {
  const [scenario, setScenario] = useState('job_interview');
  const [sessionId, setSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [notes, setNotes] = useState([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [lastFailedMessage, setLastFailedMessage] = useState('');

  const threadEndRef = useRef(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    threadEndRef.current?.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [messages.length, sending]);

  const activeScenario = SCENARIOS.find((item) => item.id === scenario) || SCENARIOS[0];
  const scenarioIndex = Math.max(
    0,
    SCENARIOS.findIndex((item) => item.id === scenario)
  );

  const resetConversation = (nextScenario = scenario) => {
    setScenario(nextScenario);
    setSessionId(null);
    setMessages([]);
    setNotes([]);
    setDraft('');
    setError('');
    setLastFailedMessage('');
  };

  const sendMessage = async (textToSend) => {
    const trimmed = textToSend.trim();
    if (!trimmed || trimmed.length > 1000 || sending) {
      if (trimmed.length > 1000) {
        setError('Keep each turn under 1,000 characters.');
      }
      return;
    }

    setError('');
    setLastFailedMessage('');
    setSending(true);

    try {
      const data = await api('/api/conversation/send', {
        method: 'POST',
        body: {
          session_id: sessionId,
          scenario,
          user_message: trimmed,
        },
      });

      setSessionId(data.session_id);
      setDraft('');
      setMessages((prev) => [
        ...prev,
        { id: `u-${data.turn_number}`, role: 'user', text: trimmed, turn: data.turn_number },
        {
          id: `c-${data.turn_number}`,
          role: 'coach',
          text: data.bot_response,
          turn: data.turn_number,
        },
      ]);

      if (Array.isArray(data.grammar_notes) && data.grammar_notes.length > 0) {
        setNotes((prev) => [
          ...prev,
          ...data.grammar_notes.map((note, idx) => ({
            ...note,
            id: `n-${data.turn_number}-${idx}`,
            turn: data.turn_number,
          })),
        ]);
      }
    } catch (err) {
      setError(err.message || 'Could not send your message.');
      setLastFailedMessage(trimmed);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    sendMessage(draft);
  };

  const handleKeyDown = (event) => {
    if (event.nativeEvent?.isComposing) return;
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendMessage(draft);
    }
  };

  return (
    <>
      <div className="page-header">
        <div className="page-header__copy">
          <h1>Roleplay studio</h1>
          <p>
            Practice natural back-and-forth dialogue while grammar notes are collected silently on
            the side.
          </p>
        </div>

        <div className="page-header__actions">
          <button
            type="button"
            className="btn btn--clear"
            onClick={() => resetConversation(scenario)}
            disabled={sending}
          >
            <MessageSquarePlus size={15} aria-hidden="true" />
            <span>New conversation</span>
          </button>
        </div>
      </div>

      <div className="roleplay-layout auth-form">
        <div className="surface-panel">
          <div className="form-field">
            <span id="roleplay-scenario-label" className="form-label">
              Conversation scenario
            </span>
            <div
              className="pill-tabs"
              role="group"
              aria-labelledby="roleplay-scenario-label"
              style={{ '--tab-index': scenarioIndex }}
            >
              <span className="pill-tabs__thumb" aria-hidden="true" />
              {SCENARIOS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`pill-tab${scenario === item.id ? ' is-active' : ''}`}
                  aria-pressed={scenario === item.id}
                  disabled={sending}
                  onClick={() => resetConversation(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <p>{activeScenario.brief}</p>
        </div>

        <div className="chat-stage">
        <div className="auth-form">
          <section className="chat-thread" aria-label="Conversation transcript" aria-live="polite">
            {messages.length === 0 && !sending ? (
              <div className="empty-state">
                <h2>Start the {activeScenario.label.toLowerCase()}</h2>
                <p>
                  Send an opening greeting or statement below. Your partner will stay in character
                  and reply in 1 to 2 natural sentences.
                </p>
              </div>
            ) : (
              messages.map((msg) => (
                <article
                  key={msg.id}
                  className={`chat-bubble ${
                    msg.role === 'user' ? 'chat-bubble--user' : 'chat-bubble--coach'
                  }`}
                >
                  <small>{msg.role === 'user' ? `You (Turn ${msg.turn})` : 'Partner'}</small>
                  <p>{msg.text}</p>
                </article>
              ))
            )}

            {sending && (
              <div
                className="chat-bubble chat-bubble--coach"
                role="status"
                aria-label="Partner is replying"
              >
                <div className="typing-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            )}

            <div ref={threadEndRef} />
          </section>

          {error && (
            <div className="form-error" role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              <span>{error}</span>
              {lastFailedMessage && (
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => sendMessage(lastFailedMessage)}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          )}

          <div className="form-field">
            <label htmlFor="roleplay-input">Your reply</label>
            <form className="chat-composer" onSubmit={handleSubmit}>
              <textarea
                id="roleplay-input"
                rows={2}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (error) setError('');
                }}
                onKeyDown={handleKeyDown}
                placeholder="Write your response (Enter to send, Shift+Enter for a new line)."
                disabled={sending}
              />
              <button
                type="submit"
                className="btn btn--primary"
                disabled={sending || !draft.trim()}
              >
                <SendHorizontal size={16} aria-hidden="true" />
                <span>{sending ? 'Sending...' : 'Send'}</span>
              </button>
            </form>
          </div>
        </div>

        <aside className="notes-drawer" aria-label="Silent grammar notes">
          <div className="ruled-row">
            <h2>Silent grammar notes</h2>
            <span className="placement-stat num" aria-live="polite">
              {notes.length}
            </span>
          </div>

          {notes.length === 0 ? (
            <div className="empty-state">
              <p>
                Dialogue stays uninterrupted. Any phrasing or grammar adjustments spotted in your
                turns will appear here quietly.
              </p>
            </div>
          ) : (
            <ul className="ruled-list">
              {notes.map((note, idx) => (
                <li
                  className="diff-row stagger-item"
                  key={note.id}
                  style={{ '--stagger-i': idx }}
                >
                  <div className="ruled-row">
                    <strong>{note.type || 'Grammar'}</strong>
                    <small className="num">Turn {note.turn}</small>
                  </div>
                  <div>
                    <span className="diff-del">{note.error}</span>{' '}
                    <span className="diff-add">{note.correct}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
    </>
  );
}
