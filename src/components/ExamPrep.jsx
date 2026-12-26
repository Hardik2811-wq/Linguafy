import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
} from 'lucide-react';
import { api } from '../api.js';
import { formatSeconds } from '../constants.js';
import useCountUp from '../hooks/useCountUp.js';

const IELTS_PROMPTS = [
  {
    id: 'remote-work',
    label: 'Remote work',
    prompt:
      'Many organizations now allow employees to work remotely full-time. Do the advantages of this trend outweigh the disadvantages for companies and individuals?',
  },
  {
    id: 'public-transit',
    label: 'Urban transit',
    prompt:
      'Some cities invest heavily in free public transportation to reduce traffic congestion and emissions, while others expand road networks. Discuss both views and give your own opinion.',
  },
  {
    id: 'lifelong-learning',
    label: 'Adult education',
    prompt:
      'Rapid automation means workers must retrain several times during their careers. To what extent should governments and employers fund continuous adult education?',
  },
];

const INITIAL_SECONDS = 40 * 60;
const RING_RADIUS = 9;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export default function ExamPrep() {
  const [selectedPromptId, setSelectedPromptId] = useState(IELTS_PROMPTS[0].id);
  const [essay, setEssay] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(INITIAL_SECONDS);
  const [timerRunning, setTimerRunning] = useState(false);

  const [status, setStatus] = useState('idle');
  const [formError, setFormError] = useState('');
  const [apiError, setApiError] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!timerRunning) return undefined;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    if (secondsLeft <= 0 && timerRunning) {
      setTimerRunning(false);
    }
  }, [secondsLeft, timerRunning]);

  const activePrompt =
    IELTS_PROMPTS.find((item) => item.id === selectedPromptId) || IELTS_PROMPTS[0];
  const promptIndex = Math.max(
    0,
    IELTS_PROMPTS.findIndex((item) => item.id === selectedPromptId)
  );

  const trimmed = essay.trim();
  const charCount = trimmed.length;
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;

  const isLow = secondsLeft <= 600 && secondsLeft > 180;
  const isCritical = secondsLeft <= 180;
  const ringOffset = RING_CIRCUMFERENCE * (1 - Math.max(0, Math.min(1, secondsLeft / INITIAL_SECONDS)));

  const scores = result?.scores || {};
  const animBand = useCountUp(scores.band_estimate ?? 0, 520, 1);
  const animTask = useCountUp(scores.task_achievement ?? 0, 520, 1);
  const animCoherence = useCountUp(scores.coherence ?? 0, 520, 1);
  const animLexical = useCountUp(scores.lexical ?? 0, 520, 1);
  const animGrammar = useCountUp(scores.grammar ?? 0, 520, 1);

  const submitEssay = async () => {
    setFormError('');
    setApiError('');

    if (charCount < 150) {
      setFormError(`Write at least 150 characters (currently ${charCount}) before scoring.`);
      return;
    }
    if (charCount > 4000) {
      setFormError(`Keep your essay within 4,000 characters (currently ${charCount}).`);
      return;
    }

    setStatus('loading');
    try {
      const data = await api('/api/exam/submit', {
        method: 'POST',
        body: {
          exam_type: 'IELTS',
          task_type: 'Writing Task 2',
          essay_text: trimmed,
        },
      });
      setResult(data);
      setTimerRunning(false);
      setStatus('ready');
    } catch (err) {
      setApiError(err.message || 'Could not score your IELTS essay.');
      setStatus('error');
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    submitEssay();
  };

  const handleResetTimer = () => {
    setTimerRunning(false);
    setSecondsLeft(INITIAL_SECONDS);
  };

  const criteriaItems = [
    { label: 'Task achievement', value: animTask, raw: scores.task_achievement },
    { label: 'Coherence and cohesion', value: animCoherence, raw: scores.coherence },
    { label: 'Lexical resource', value: animLexical, raw: scores.lexical },
    { label: 'Grammatical accuracy', value: animGrammar, raw: scores.grammar },
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-header__copy">
          <h1>IELTS Task 2 simulator</h1>
          <p>Plan and write a 250-word academic response within a 40-minute window.</p>
        </div>

        <div className="page-header__actions">
          <span
            className={`timer-pill${isCritical ? ' timer-pill--critical' : isLow ? ' timer-pill--low' : ''}`}
            data-low={isLow ? 'true' : undefined}
            data-critical={isCritical ? 'true' : undefined}
            aria-label="Exam countdown timer"
          >
            <svg className="timer-ring" viewBox="0 0 24 24" aria-hidden="true">
              <circle className="timer-ring__track" cx="12" cy="12" r={RING_RADIUS} />
              <circle
                className="timer-ring__progress"
                cx="12"
                cy="12"
                r={RING_RADIUS}
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <span>{formatSeconds(secondsLeft)}</span>
          </span>

          <button
            type="button"
            className="btn btn--clear"
            onClick={() => setTimerRunning((prev) => !prev)}
            disabled={secondsLeft === 0}
          >
            {timerRunning ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
            <span>{timerRunning ? 'Pause' : 'Start timer'}</span>
          </button>

          <button
            type="button"
            className="btn btn--ghost"
            onClick={handleResetTimer}
            aria-label="Reset 40 minute timer"
          >
            <RotateCcw size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="exam-workbench">
        <section className="surface-panel" aria-label="Essay workspace">
          <div className="form-field">
            <span id="exam-prompt-label" className="form-label">
              Prompt preset
            </span>
            <div
              className="pill-tabs"
              role="group"
              aria-labelledby="exam-prompt-label"
              style={{ '--tab-index': promptIndex }}
            >
              <span className="pill-tabs__thumb" aria-hidden="true" />
              {IELTS_PROMPTS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`pill-tab${selectedPromptId === item.id ? ' is-active' : ''}`}
                  aria-pressed={selectedPromptId === item.id}
                  onClick={() => setSelectedPromptId(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="surface-well">
            <strong>Writing Task 2 prompt</strong>
            <p>{activePrompt.prompt}</p>
          </div>

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <div className="form-field" data-invalid={formError ? 'true' : undefined}>
              <label htmlFor="exam-essay">Your Task 2 essay</label>
              <textarea
                id="exam-essay"
                rows={12}
                value={essay}
                onChange={(e) => {
                  setEssay(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="Write at least 250 words for a realistic Task Achievement score (minimum 150 characters)."
                disabled={status === 'loading'}
              />
            </div>

            <div className="ruled-row">
              <div className="confidence-row">
                <span className="num">
                  {wordCount} words ({charCount} / 4,000 characters)
                </span>
                <span className="placement-stat num">
                  {wordCount >= 250 ? (
                    <>
                      <CheckCircle2 size={14} aria-hidden="true" />
                      <span>250+ target met</span>
                    </>
                  ) : (
                    <span>{250 - wordCount} words to 250-word target</span>
                  )}
                </span>
              </div>
              <button
                type="submit"
                className="btn btn--primary"
                disabled={status === 'loading'}
              >
                <Send size={15} aria-hidden="true" />
                <span>{status === 'loading' ? 'Scoring essay...' : 'Score essay'}</span>
              </button>
            </div>

            {formError && (
              <div className="form-error" role="alert">
                <AlertCircle size={16} aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}
          </form>
        </section>

        <section className="surface-panel" aria-label="Examiner band breakdown">
          {status === 'loading' && (
            <div className="auth-form" aria-busy="true" aria-label="Scoring essay">
              <span className="skeleton skeleton--title" style={{ width: '50%' }} />
              <div className="criteria-grid">
                {[1, 2, 3, 4].map((idx) => (
                  <div className="surface-well" key={idx}>
                    <span className="skeleton skeleton--text" style={{ width: '70%' }} />
                    <span className="skeleton skeleton--title" style={{ width: '40%' }} />
                    <span className="skeleton skeleton--bar" style={{ width: '100%' }} />
                  </div>
                ))}
              </div>
              <span className="skeleton skeleton--title" style={{ width: '100%' }} />
            </div>
          )}

          {status === 'error' && (
            <div className="inline-banner inline-banner--error" role="alert">
              <span className="rail-item__lead">
                <AlertCircle size={18} aria-hidden="true" />
                <span>{apiError}</span>
              </span>
              <button type="button" className="btn btn--clear" onClick={submitEssay}>
                <RefreshCw size={15} aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {status === 'idle' && (
            <div className="empty-state">
              <h2>Examiner scorecard</h2>
              <p>
                Submit your essay to receive an estimated IELTS Band score across Task Achievement,
                Coherence and Cohesion, Lexical Resource, and Grammatical Accuracy.
              </p>
            </div>
          )}

          {status === 'ready' && result && (
            <div className="auth-form panel-reveal">
              <div className="ruled-row">
                <h2>Band estimate</h2>
                <strong className="placement-stat num">{animBand} / 9</strong>
              </div>

              <div className="criteria-grid">
                {criteriaItems.map((item, idx) => (
                  <div
                    className="surface-well stagger-item"
                    key={item.label}
                    style={{ '--stagger-i': idx }}
                  >
                    <div className="ruled-row">
                      <span>{item.label}</span>
                      <strong className="num">{item.value}</strong>
                    </div>
                    <div className="cpv-lane__meter" aria-hidden="true">
                      <div
                        className="cpv-lane__fill"
                        style={{
                          '--progress': Math.min(1, Math.max(0, Number(item.raw || 0) / 9)),
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="surface-well stagger-item" style={{ '--stagger-i': 4 }}>
                <strong>Examiner feedback</strong>
                <p>{result.feedback}</p>
              </div>

              {(result.common_errors || []).length > 0 && (
                <div>
                  <h3>Recurring issues to address</h3>
                  <ul className="ruled-list">
                    {result.common_errors.map((item, idx) => (
                      <li
                        className="ruled-row stagger-item"
                        key={idx}
                        style={{ '--stagger-i': idx }}
                      >
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
