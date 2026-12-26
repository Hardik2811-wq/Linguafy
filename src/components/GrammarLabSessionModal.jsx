import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Flag,
  Info,
  RotateCcw,
  X,
} from 'lucide-react';
import GrammarLabQuestion, { FORMAT_META, isAnswerComplete } from './GrammarLabQuestion.jsx';
import { formatV2Error } from '../services/grammarLabV2Client.js';

const RESERVED_MODES = new Set(['placement', 'level']);

const MODE_LABELS = {
  mini: 'Concept Quick Check',
  exercise: 'Sequential Practice Pool',
  mixer: 'Weak Spots Mixer',
  review: 'Spaced Review',
  placement: 'Grammar Placement Pilot',
  level: 'CEFR Level Check',
};

function formatTimeRemaining(expiresMs, nowMs) {
  const diff = Math.max(0, Math.floor((expiresMs - nowMs) / 1000));
  const mins = Math.floor(diff / 60);
  const secs = diff % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export default function GrammarLabSessionModal({
  activeSession,
  initialAnswers = {},
  initialConfidence = {},
  initialFlags = [],
  onDraftChange,
  onSubmitSession,
  onClose,
  onRestartRequested,
}) {
  const { session, expires, mode, target, items = [] } = activeSession;
  const isReserved = RESERVED_MODES.has(mode);

  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState(() => initialAnswers);
  const [confidence, setConfidence] = useState(() => initialConfidence);
  const [flags, setFlags] = useState(() => new Set(initialFlags));
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [result, setResult] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (!result && onDraftChange) {
      onDraftChange({ session, answers, confidence, flags: [...flags] });
    }
  }, [session, answers, confidence, flags, result, onDraftChange]);

  const remainingSeconds = Math.max(0, Math.floor((expires - nowMs) / 1000));
  const expired = remainingSeconds === 0;
  const isLow = !expired && remainingSeconds <= 120 && remainingSeconds > 30;
  const isCritical = expired || remainingSeconds <= 30;

  const currentItem = items[index] || items[0];

  const completionMap = useMemo(
    () => items.map((item) => isAnswerComplete(item, answers[item.id])),
    [items, answers]
  );
  const completedCount = completionMap.filter(Boolean).length;
  const allComplete = items.length > 0 && completedCount === items.length;

  const setItemAnswer = (itemId, val) => {
    setSubmitError('');
    setAnswers((prev) => {
      const next = { ...prev };
      if (val == null) delete next[itemId];
      else next[itemId] = val;
      return next;
    });
  };

  const setItemConfidence = (itemId, val) => {
    setConfidence((prev) => ({ ...prev, [itemId]: val }));
  };

  const toggleItemFlag = (itemId) => {
    if (isReserved) return;
    setFlags((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };

  const handleSubmit = async () => {
    if (expired) {
      setSubmitError('Session expired. Start a new session.');
      return;
    }
    if (!allComplete) {
      const firstIncomplete = completionMap.findIndex((done) => !done);
      if (firstIncomplete >= 0) setIndex(firstIncomplete);
      setSubmitError(
        `Complete all ${items.length} questions before submitting (${completedCount} of ${items.length} answered).`
      );
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    try {
      const res = await onSubmitSession(session, answers, {
        confidence,
        flags: isReserved ? undefined : [...flags],
      });
      setResult(res);
    } catch (err) {
      setSubmitError(formatV2Error(err));
    } finally {
      setSubmitting(false);
    }
  };

  const itemById = useMemo(() => new Map(items.map((it) => [it.id, it])), [items]);
  const feedbackById = useMemo(() => {
    const map = new Map();
    for (const fb of result?.feedback || []) {
      map.set(fb.id, fb);
    }
    return map;
  }, [result]);

  return (
    <div
      className="session-overlay"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="session-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="v2-session-title"
      >
        <div className="session-header">
          <div className="topbar__group">
            <h2 id="v2-session-title">{MODE_LABELS[mode] || mode}</h2>
            {target && <span className="placement-stat">{target}</span>}
          </div>

          <div className="topbar__group">
            {!result && (
              <span
                className={`timer-pill${isCritical ? ' timer-pill--critical' : isLow ? ' timer-pill--low' : ''}`}
                aria-label={expired ? 'Session expired' : 'Time remaining'}
              >
                <Clock size={15} aria-hidden="true" />
                <span>
                  {expired ? 'Expired' : formatTimeRemaining(expires, nowMs)}
                </span>
              </span>
            )}
            <button
              type="button"
              className="btn btn--ghost"
              onClick={onClose}
              aria-label="Close session"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="session-stepper" aria-hidden="true">
          {items.map((it, i) => {
            let stepClass = 'session-step';
            if (result) {
              const fb = feedbackById.get(it.id);
              if (fb) stepClass += fb.correct ? ' is-correct' : ' is-incorrect';
            } else if (i === index) {
              stepClass += ' is-current';
            } else if (completionMap[i]) {
              stepClass += ' is-correct';
            }
            return <span key={it.id} className={stepClass} />;
          })}
        </div>

        {!result ? (
          <>
            {isReserved && (
              <div className="v2-banner v2-banner--info" role="status">
                <span className="rail-item__lead">
                  <Info size={16} aria-hidden="true" />
                  <span>
                    Reserved {mode} mode: server-side scoring only. Per-question feedback and review
                    flags are disabled.
                    {mode === 'placement'
                      ? ' Results remain in Grammar Lab pilot state and do not change your general CEFR level.'
                      : ''}
                  </span>
                </span>
              </div>
            )}

            {items.length > 1 && items.length <= 12 && (
              <div className="pool-grid" role="group" aria-label="Question navigator">
                {items.map((it, i) => {
                  const done = completionMap[i];
                  const isCurrent = i === index;
                  return (
                    <button
                      key={it.id}
                      type="button"
                      className={`pool-btn${isCurrent ? ' is-available' : done ? ' is-passed' : ''}`}
                      aria-current={isCurrent ? 'step' : undefined}
                      onClick={() => setIndex(i)}
                    >
                      <span className="num">{i + 1}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {currentItem && (
              <div key={currentItem.id} className="auth-form step-enter">
                <div className="ruled-row">
                  <strong className="num">
                    Question {index + 1} of {items.length}
                  </strong>
                  <span className="placement-stat">
                    {FORMAT_META[currentItem.format]?.label || currentItem.format}
                  </span>
                  <span className="num">
                    {completedCount} of {items.length} answered
                  </span>
                </div>

                <div className="surface-well">
                  <p>{currentItem.prompt}</p>
                </div>

                <GrammarLabQuestion
                  item={currentItem}
                  value={answers[currentItem.id]}
                  onChange={(val) => setItemAnswer(currentItem.id, val)}
                  disabled={submitting || expired}
                />

                <div className="ruled-row">
                  <div className="confidence-row" role="group" aria-label="Confidence check">
                    <span className="form-label">Confidence:</span>
                    <button
                      type="button"
                      className="confidence-chip"
                      aria-pressed={confidence[currentItem.id] === 'sure'}
                      disabled={submitting || expired}
                      onClick={() => setItemConfidence(currentItem.id, 'sure')}
                    >
                      Sure
                    </button>
                    <button
                      type="button"
                      className="confidence-chip"
                      aria-pressed={confidence[currentItem.id] === 'not sure'}
                      disabled={submitting || expired}
                      onClick={() => setItemConfidence(currentItem.id, 'not sure')}
                    >
                      Not sure
                    </button>
                  </div>

                  {!isReserved && (
                    <button
                      type="button"
                      className={`flag-btn${flags.has(currentItem.id) ? ' is-flagged' : ''}`}
                      aria-pressed={flags.has(currentItem.id)}
                      disabled={submitting || expired}
                      onClick={() => toggleItemFlag(currentItem.id)}
                    >
                      <Flag size={15} aria-hidden="true" />
                      <span>{flags.has(currentItem.id) ? 'Flagged' : 'Flag for review'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {submitError && (
              <div className="form-error" role="alert">
                <AlertCircle size={16} aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="ruled-row quiz-footer">
              <div className="page-header__actions">
                <button
                  type="button"
                  className="btn btn--clear"
                  disabled={index === 0}
                  onClick={() => setIndex((i) => Math.max(0, i - 1))}
                >
                  <ArrowLeft size={15} aria-hidden="true" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  className="btn btn--clear"
                  disabled={index >= items.length - 1}
                  onClick={() => setIndex((i) => Math.min(items.length - 1, i + 1))}
                >
                  <span>Next</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>

              <div className="page-header__actions">
                {expired && onRestartRequested && (
                  <button
                    type="button"
                    className="btn btn--clear"
                    onClick={onRestartRequested}
                  >
                    <RotateCcw size={15} aria-hidden="true" />
                    <span>Start new session</span>
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={submitting || expired || !allComplete}
                  onClick={handleSubmit}
                >
                  <span>
                    {submitting
                      ? 'Submitting...'
                      : `Submit all (${completedCount} of ${items.length})`}
                  </span>
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="session-results panel-reveal">
            {mode === 'placement' && result.estimate ? (
              <>
                <div className="v2-banner v2-banner--info">
                  <div>
                    <h3>Grammar Placement Pilot Result</h3>
                    <p>
                      Provisional band: <strong>{result.estimate.provisional || 'Below A1'}</strong>
                      {result.estimate.next ? `, next target: ${result.estimate.next}` : ''}
                      {result.estimate.recheck
                        ? ', higher-band signal detected (recheck recommended)'
                        : ''}
                    </p>
                  </div>
                  <span className="placement-stat">Pilot estimate only</span>
                </div>

                <div className="criteria-grid">
                  {['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((band, idx) => (
                    <div key={band} className="surface-well">
                      <div className="ruled-row">
                        <strong>{band}</strong>
                        <span className="num">{result.estimate.totals?.[idx] ?? 0} / 6</span>
                      </div>
                      <small>{result.estimate.status?.[idx] || 'Evaluated'}</small>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div
                className={`feedback-strip ${
                  result.pass === false ? 'feedback-strip--error' : 'feedback-strip--success'
                }`}
                role="status"
              >
                <div>
                  <h3>
                    {result.pass === true
                      ? 'Session passed'
                      : result.pass === false
                      ? 'Needs more practice'
                      : 'Session submitted'}
                  </h3>
                  <p className="num">
                    Server score: {result.score} of {items.length}
                    {result.action ? ` | Next step: ${result.action.replaceAll('_', ' ')}` : ''}
                  </p>
                  {result.action === 'reexplain_and_suggest_prerequisite' && (
                    <p>
                      Repeated Quick Check miss: review the lesson cards and prerequisite topics
                      before retrying.
                    </p>
                  )}
                </div>
                <strong className="placement-stat num">
                  {Math.round((Number(result.score || 0) * 100) / Math.max(1, items.length))}%
                </strong>
              </div>
            )}

            {Array.isArray(result.feedback) && result.feedback.length > 0 && (
              <div className="auth-form">
                <h3>Post-submission feedback</h3>
                <ul className="ruled-list">
                  {result.feedback.map((fb, i) => {
                    const orig = itemById.get(fb.id);
                    return (
                      <li key={fb.id} className="diff-row">
                        <div className="ruled-row">
                          <span className="rail-item__lead">
                            {fb.correct ? (
                              <CheckCircle2 size={16} aria-hidden="true" />
                            ) : (
                              <AlertCircle size={16} aria-hidden="true" />
                            )}
                            <strong>
                              Question {i + 1}: {fb.correct ? 'Correct' : 'Incorrect'}
                            </strong>
                          </span>
                          <span className="placement-stat">
                            {FORMAT_META[orig?.format]?.label || orig?.format}
                          </span>
                        </div>
                        <p>{orig?.prompt}</p>
                        <p>{fb.explanation}</p>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <div className="ruled-row">
              <span />
              <button type="button" className="btn btn--primary" onClick={onClose}>
                <span>Return to Curriculum Studio</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
