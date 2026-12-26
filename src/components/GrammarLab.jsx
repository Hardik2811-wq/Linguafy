import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Info,
  RefreshCw,
} from 'lucide-react';
import { api } from '../api.js';
import { GRAMMAR_PILLARS, formatSeconds } from '../constants.js';
import useCountUp from '../hooks/useCountUp.js';
import { isGrammarLabV2FeatureEnabled } from '../services/grammarLabV2Client.js';
import GrammarLabCurriculum from './GrammarLabCurriculum.jsx';

export default function GrammarLab({
  user,
  onNotify,
  initialPillar = 'all',
  focusTopic = null,
  onClearFocusTopic,
}) {
  const v2Enabled = isGrammarLabV2FeatureEnabled();
  const [studioMode, setStudioMode] = useState('quick');
  const [pillar, setPillar] = useState(initialPillar || 'all');
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [drill, setDrill] = useState(null);
  const [selectedOption, setSelectedOption] = useState('');
  const [confidence, setConfidence] = useState('sure');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [feedback, setFeedback] = useState(null);

  const requestIdRef = useRef(0);
  const elapsedRef = useRef(0);

  useEffect(() => {
    if (initialPillar && GRAMMAR_PILLARS.some((item) => item.id === initialPillar)) {
      setPillar(initialPillar);
    }
    if (focusTopic || (initialPillar && initialPillar !== 'all')) {
      setStudioMode('quick');
    }
  }, [initialPillar, focusTopic]);

  const loadDrill = useCallback(async (targetPillar) => {
    const reqId = ++requestIdRef.current;

    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    setStatus('loading');
    setError('');
    setSubmitError('');
    setSelectedOption('');
    setConfidence('sure');
    setFeedback(null);
    elapsedRef.current = 0;
    setElapsedSeconds(0);

    try {
      const query =
        targetPillar && targetPillar !== 'all'
          ? `?pillar=${encodeURIComponent(targetPillar)}`
          : '';
      const data = await api(`/api/drills/grammar${query}`);
      if (reqId !== requestIdRef.current) return;
      setDrill(data);
      setStatus('ready');
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      setDrill(null);
      setError(err.message || 'Could not load a grammar drill.');
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    if (studioMode !== 'quick') return;
    loadDrill(pillar);
  }, [pillar, studioMode, loadDrill]);

  useEffect(() => {
    if (studioMode !== 'quick' || status !== 'ready' || feedback) return undefined;
    elapsedRef.current = 0;
    const id = window.setInterval(() => {
      elapsedRef.current += 1;
      setElapsedSeconds(elapsedRef.current);
    }, 1000);
    return () => window.clearInterval(id);
  }, [studioMode, status, feedback, drill?.id]);

  const optionEntries = Array.isArray(drill?.options)
    ? drill.options.map((opt, idx) => [
        String.fromCharCode(65 + idx),
        typeof opt === 'string' ? opt : opt.text,
      ])
    : Object.entries(drill?.options || {});

  const handleSubmit = useCallback(async () => {
    if (!drill || !selectedOption || submitting || feedback) return;
    setSubmitting(true);
    setSubmitError('');

    try {
      const data = await api('/api/feedback/grammar-drill', {
        method: 'POST',
        body: {
          drill_id: drill.id,
          user_answer: selectedOption,
          confidence,
          time_spent_seconds: Math.max(1, elapsedRef.current),
        },
      });
      setFeedback(data);
    } catch (err) {
      setSubmitError(err.message || 'Unable to submit your drill answer.');
    } finally {
      setSubmitting(false);
    }
  }, [drill, selectedOption, submitting, feedback, confidence]);

  useEffect(() => {
    if (studioMode !== 'quick' || status !== 'ready' || !drill || submitting) return undefined;

    const handleKeyDown = (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = event.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (feedback) {
        if (event.key === 'Enter') {
          if (
            event.target?.closest?.(
              'button, a, [role="button"], [role="tab"], input, textarea, select'
            )
          ) {
            return;
          }
          event.preventDefault();
          loadDrill(pillar);
        }
        return;
      }

      const keyUpper = event.key.toUpperCase();
      if (/^[1-4]$/.test(event.key)) {
        const entry = optionEntries[Number(event.key) - 1];
        if (entry) {
          event.preventDefault();
          setSelectedOption(entry[0]);
        }
        return;
      }

      if (/^[A-D]$/.test(keyUpper)) {
        const entry = optionEntries.find(([optKey]) => optKey === keyUpper);
        if (entry) {
          event.preventDefault();
          setSelectedOption(entry[0]);
        }
        return;
      }

      if (event.key === 'Enter') {
        if (
          event.target?.closest?.(
            'button, a, [role="button"], [role="tab"], input, textarea, select'
          )
        ) {
          return;
        }
        if (selectedOption) {
          event.preventDefault();
          handleSubmit();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    studioMode,
    status,
    drill,
    submitting,
    feedback,
    optionEntries,
    selectedOption,
    handleSubmit,
    loadDrill,
    pillar,
  ]);

  const animCredited = useCountUp(feedback?.credited_accuracy ?? 0);
  const animRaw = useCountUp(feedback?.raw_accuracy ?? 0);

  const pillarLabel =
    GRAMMAR_PILLARS.find((item) => item.id === (drill?.pillar || pillar))?.label ||
    String(drill?.pillar || pillar).replaceAll('_', ' ');

  const optionCount = optionEntries.length;
  const maxLetter = optionCount > 0 ? String.fromCharCode(64 + optionCount) : 'B';
  const keyHint =
    optionCount > 1
      ? `keys 1 to ${optionCount} or A to ${maxLetter}, Enter to check`
      : 'Enter to check';

  const handleSelectPillar = (nextPillar) => {
    setPillar(nextPillar);
    onClearFocusTopic?.();
  };

  return (
    <div className={studioMode === 'quick' ? 'drill-stage' : 'auth-form'}>
      <div className="page-header">
        <div className="page-header__copy">
          <h1>Grammar lab</h1>
          <p>
            {studioMode === 'quick'
              ? 'Credit is awarded only when an answer is both accurate and backed by confidence.'
              : 'Structured concept lessons, sequential pools, spaced reviews, and mistake cards.'}
          </p>
        </div>
      </div>

      {v2Enabled && (
        <div
          className="pill-tabs"
          role="group"
          aria-label="Grammar Lab mode"
          style={{ '--tab-index': studioMode === 'quick' ? 0 : 1 }}
        >
          <span className="pill-tabs__thumb" aria-hidden="true" />
          <button
            type="button"
            className={`pill-tab${studioMode === 'quick' ? ' is-active' : ''}`}
            aria-pressed={studioMode === 'quick'}
            onClick={() => setStudioMode('quick')}
          >
            Quick drills
          </button>
          <button
            type="button"
            className={`pill-tab${studioMode === 'curriculum' ? ' is-active' : ''}`}
            aria-pressed={studioMode === 'curriculum'}
            onClick={() => setStudioMode('curriculum')}
          >
            Curriculum studio
          </button>
        </div>
      )}

      {studioMode === 'curriculum' && v2Enabled ? (
        <GrammarLabCurriculum
          user={user}
          onNotify={onNotify}
          onSwitchToQuickDrills={() => setStudioMode('quick')}
        />
      ) : (
        <>
          <div className="pillar-bar" role="group" aria-label="Grammar topic filter">
            {GRAMMAR_PILLARS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`pill-tab${pillar === item.id ? ' is-active' : ''}`}
                aria-pressed={pillar === item.id}
                onClick={() => handleSelectPillar(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {focusTopic && pillar === 'all' && (
            <div className="inline-banner" role="status">
              <span className="rail-item__lead">
                <Info size={16} aria-hidden="true" />
                <span>
                  Focused from your heatmap: {focusTopic} (practicing across mixed drills).
                </span>
              </span>
              {onClearFocusTopic && (
                <button type="button" className="btn btn--ghost" onClick={onClearFocusTopic}>
                  <span>Dismiss</span>
                </button>
              )}
            </div>
          )}

          {status === 'loading' && (
            <section className="surface-panel" aria-busy="true" aria-label="Loading grammar drill">
              <span className="skeleton skeleton--text" style={{ width: '40%' }} />
              <span className="skeleton skeleton--title" style={{ width: '90%' }} />
              <div className="drill-options">
                <span className="skeleton skeleton--pill" />
                <span className="skeleton skeleton--pill" />
              </div>
            </section>
          )}

          {status === 'error' && (
            <div className="empty-state" role="alert">
              <h2>No drill loaded</h2>
              <p>{error}</p>
              <div className="page-header__actions">
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => loadDrill(pillar)}
                >
                  <RefreshCw size={15} aria-hidden="true" />
                  <span>Retry</span>
                </button>
                {pillar !== 'all' && (
                  <button
                    type="button"
                    className="btn btn--clear"
                    onClick={() => handleSelectPillar('all')}
                  >
                    <span>Show all topics</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {status === 'ready' && drill && (
            <section key={drill.id} className="surface-panel step-enter">
              <div className="ruled-row">
                <span className="placement-stat">{pillarLabel}</span>
                <span className="placement-stat num" aria-label="Elapsed seconds">
                  <Clock size={14} aria-hidden="true" />
                  <span>{formatSeconds(elapsedSeconds)}</span>
                </span>
              </div>

              <h2>{drill.question}</h2>

              <div className="drill-options" role="group" aria-label="Drill choices">
                {optionEntries.map(([key, label]) => {
                  const isSelected = selectedOption === key;
                  let tileClass = 'option-tile';
                  if (feedback) {
                    if (isSelected && feedback.correct) tileClass += ' is-correct';
                    else if (isSelected && !feedback.correct) tileClass += ' is-incorrect';
                  } else if (isSelected) {
                    tileClass += ' is-selected';
                  }

                  return (
                    <button
                      key={key}
                      type="button"
                      className={tileClass}
                      aria-pressed={isSelected}
                      disabled={Boolean(feedback) || submitting}
                      onClick={() => setSelectedOption(key)}
                    >
                      <span>
                        <strong className="num">{key}.</strong> {label}
                      </span>
                      <span className="option-tile__indicator" aria-hidden="true">
                        <Check size={12} />
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="form-field">
                <span id="drill-confidence-label" className="form-label">
                  Confidence check
                </span>
                <div
                  className="confidence-row"
                  role="group"
                  aria-labelledby="drill-confidence-label"
                >
                  <button
                    type="button"
                    className={`confidence-chip${confidence === 'sure' ? ' is-selected' : ''}`}
                    aria-pressed={confidence === 'sure'}
                    disabled={Boolean(feedback) || submitting}
                    onClick={() => setConfidence('sure')}
                  >
                    Sure
                  </button>
                  <button
                    type="button"
                    className={`confidence-chip${confidence === 'not_sure' ? ' is-selected' : ''}`}
                    aria-pressed={confidence === 'not_sure'}
                    disabled={Boolean(feedback) || submitting}
                    onClick={() => setConfidence('not_sure')}
                  >
                    Not sure
                  </button>
                </div>
              </div>

              {submitError && (
                <div className="form-error" role="alert">
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>{submitError}</span>
                </div>
              )}

              {!feedback ? (
                <div className="ruled-row">
                  <span>
                    Difficulty level {drill.difficulty || 2} ({keyHint})
                  </span>
                  <button
                    type="button"
                    className="btn btn--primary"
                    disabled={!selectedOption || submitting}
                    onClick={handleSubmit}
                  >
                    <span>{submitting ? 'Checking...' : 'Check answer'}</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <div
                  className={`feedback-strip ${
                    feedback.correct ? 'feedback-strip--success' : 'feedback-strip--error'
                  }`}
                  role="status"
                >
                  <div className="auth-form">
                    <p className="rail-item__lead">
                      {feedback.correct ? (
                        <CheckCircle2 size={18} aria-hidden="true" />
                      ) : (
                        <AlertCircle size={18} aria-hidden="true" />
                      )}
                      <strong>
                        {feedback.awarded_points > 0
                          ? 'Accurate and credited (+1 point)'
                          : feedback.correct
                          ? 'Correct answer, 0 credited (marked Not sure)'
                          : 'Incorrect answer (0 points credited)'}
                      </strong>
                    </p>
                    <p>{feedback.explanation}</p>
                    <div className="confidence-row">
                      <span className="placement-stat num">
                        Credited (Correct and Sure): {animCredited}% ({feedback.accuracy_this_pillar})
                      </span>
                      <span className="placement-stat num">Raw accuracy: {animRaw}%</span>
                      <span className="placement-stat num">
                        Avg pace: {feedback.average_time_seconds}s
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => loadDrill(pillar)}
                  >
                    <span>Next drill</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
