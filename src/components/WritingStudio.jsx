import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eraser,
  PenLine,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { api } from '../api.js';
import useCountUp from '../hooks/useCountUp.js';

const CONTEXT_OPTIONS = [
  'Professional email',
  'Essay',
  'Cover letter',
  'Casual message',
];

export default function WritingStudio({ onNotify }) {
  const [context, setContext] = useState('Professional email');
  const [text, setText] = useState('');
  const [status, setStatus] = useState('idle');
  const [formError, setFormError] = useState('');
  const [apiError, setApiError] = useState('');
  const [result, setResult] = useState(null);

  const feedback = result?.feedback || {};
  const breakdown = feedback.score_breakdown || {};
  const errors = feedback.errors || [];
  const suggestions = feedback.suggestions || [];
  const alternatives = feedback.alternatives || [];

  const animOverall = useCountUp(result?.score ?? 0);
  const animGrammar = useCountUp(breakdown.grammar ?? 0);
  const animTone = useCountUp(breakdown.tone ?? 0);
  const animVocab = useCountUp(breakdown.vocabulary ?? 0);

  const charCount = text.trim().length;

  const analyze = async () => {
    setFormError('');
    setApiError('');
    const trimmed = text.trim();

    if (trimmed.length < 8 || trimmed.length > 2000) {
      setFormError('Write between 8 and 2,000 characters before analyzing.');
      return;
    }

    setStatus('loading');
    try {
      const data = await api('/api/feedback/analyze-text', {
        method: 'POST',
        body: { text: trimmed, context },
      });
      setResult(data);
      setStatus('ready');
    } catch (err) {
      setApiError(err.message || 'Could not analyze your writing right now.');
      setStatus('error');
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    analyze();
  };

  const applyReplacement = (original, replacement, label) => {
    if (!original || !replacement) return;
    if (!text.includes(original)) {
      onNotify?.('That excerpt was already updated in your draft.', 'warning');
      return;
    }
    setText((prev) => prev.replace(original, replacement));
    onNotify?.(`Applied ${label} to your draft.`, 'success');
  };

  const handleClear = () => {
    setText('');
    setFormError('');
    setApiError('');
    setResult(null);
    setStatus('idle');
  };

  return (
    <>
      <div className="page-header">
        <div className="page-header__copy">
          <h1>Writing studio</h1>
          <p>
            Submit a draft for strict grammar checks, tone calibration, and verbatim clarity edits.
          </p>
        </div>
      </div>

      <div className="writing-workbench">
        <section className="surface-panel" aria-label="Writing composer">
          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <div className="form-field">
              <span className="form-label" id="writing-context-label">
                Writing context
              </span>
              <div
                className="pill-tabs"
                role="group"
                aria-labelledby="writing-context-label"
                style={{
                  '--tab-count': CONTEXT_OPTIONS.length,
                  '--tab-index': Math.max(0, CONTEXT_OPTIONS.indexOf(context)),
                }}
              >
                <span className="pill-tabs__thumb" aria-hidden="true" />
                {CONTEXT_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    className={`pill-tab${context === opt ? ' is-active' : ''}`}
                    aria-pressed={context === opt}
                    onClick={() => setContext(opt)}
                    disabled={status === 'loading'}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-field" data-invalid={formError ? 'true' : undefined}>
              <label htmlFor="writing-draft">Your draft</label>
              <textarea
                id="writing-draft"
                rows={10}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="Write or paste between 8 and 2,000 characters."
                disabled={status === 'loading'}
              />
            </div>

            <div className="ruled-row">
              <span className="num">{charCount} / 2,000 characters (minimum 8)</span>
              <div className="page-header__actions">
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={handleClear}
                  disabled={status === 'loading' || (!text && !result)}
                >
                  <Eraser size={15} aria-hidden="true" />
                  <span>Clear</span>
                </button>
                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={status === 'loading'}
                >
                  <PenLine size={15} aria-hidden="true" />
                  <span>{status === 'loading' ? 'Analyzing...' : 'Analyze writing'}</span>
                </button>
              </div>
            </div>

            {formError && (
              <div className="form-error" role="alert">
                <AlertCircle size={16} aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}
          </form>
        </section>

        <section className="surface-panel" aria-label="Writing analysis feedback">
          {status === 'loading' && (
            <div className="auth-form" aria-busy="true" aria-label="Analyzing writing">
              <div className="score-trio">
                {[1, 2, 3].map((idx) => (
                  <div className="surface-well" key={idx}>
                    <span className="skeleton skeleton--text" style={{ width: '60%' }} />
                    <span className="skeleton skeleton--title" style={{ width: '45%' }} />
                  </div>
                ))}
              </div>
              <div className="surface-well">
                <span className="skeleton skeleton--text" style={{ width: '35%' }} />
                <span className="skeleton skeleton--text" style={{ width: '100%' }} />
                <span className="skeleton skeleton--text" style={{ width: '80%' }} />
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
              <button type="button" className="btn btn--clear" onClick={analyze}>
                <RefreshCw size={15} aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {status === 'idle' && (
            <div className="empty-state">
              <h2>Ready when your draft is</h2>
              <p>
                Choose the context that matches your audience, then enter 8 to 2,000 characters for
                calibrated grammar, tone, and vocabulary feedback.
              </p>
            </div>
          )}

          {status === 'ready' && result && (
            <div className="auth-form panel-reveal">
              <div className="ruled-row">
                <h2>Analysis summary</h2>
                <strong className="placement-stat num">Overall: {animOverall}%</strong>
              </div>

              <div className="score-trio">
                <div className="surface-well stagger-item" style={{ '--stagger-i': 0 }}>
                  <span>Grammar</span>
                  <strong className="num">{animGrammar}%</strong>
                </div>
                <div className="surface-well stagger-item" style={{ '--stagger-i': 1 }}>
                  <span>Tone</span>
                  <strong className="num">{animTone}%</strong>
                </div>
                <div className="surface-well stagger-item" style={{ '--stagger-i': 2 }}>
                  <span>Vocabulary</span>
                  <strong className="num">{animVocab}%</strong>
                </div>
              </div>

              <div className="surface-well stagger-item" style={{ '--stagger-i': 3 }}>
                <div className="ruled-row">
                  <strong>Tone assessment</strong>
                  {feedback.tone && <span className="placement-stat">{feedback.tone}</span>}
                </div>
                <p>{feedback.tone_feedback || 'Tone is aligned with your selected context.'}</p>
              </div>

              <div>
                <h3>Corrections ({errors.length})</h3>
                {errors.length ? (
                  <ul className="ruled-list">
                    {errors.map((item, idx) => (
                      <li
                        className="suggestion-row stagger-item"
                        key={idx}
                        style={{ '--stagger-i': idx }}
                      >
                        <div>
                          <div className="ruled-row">
                            <span className="placement-stat is-over">Error</span>
                          </div>
                          <p>
                            <span className="diff-del">{item.text}</span>{' '}
                            <span className="diff-add">{item.should_be}</span>
                          </p>
                          <p>{item.reason}</p>
                        </div>
                        <button
                          type="button"
                          className="btn btn--clear"
                          onClick={() => applyReplacement(item.text, item.should_be, 'fix')}
                        >
                          <span>Apply fix</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="inline-banner inline-banner--success">
                    <span className="rail-item__lead">
                      <CheckCircle2 size={16} aria-hidden="true" />
                      <span>No definitive grammar or spelling errors found.</span>
                    </span>
                  </div>
                )}
              </div>

              <div>
                <h3>Clarity and style suggestions ({suggestions.length})</h3>
                {suggestions.length ? (
                  <ul className="ruled-list">
                    {suggestions.map((item, idx) => (
                      <li
                        className="suggestion-row stagger-item"
                        key={idx}
                        style={{ '--stagger-i': idx }}
                      >
                        <div>
                          <div className="ruled-row">
                            <span className="placement-stat">{item.type || 'Style'}</span>
                          </div>
                          <p>
                            <span className="diff-del">{item.text}</span>{' '}
                            <span className="diff-add">{item.improved}</span>
                          </p>
                        </div>
                        <button
                          type="button"
                          className="btn btn--clear"
                          onClick={() => applyReplacement(item.text, item.improved, 'edit')}
                        >
                          <span>Apply edit</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No additional phrasing edits needed.</p>
                )}
              </div>

              {alternatives.length > 0 && (
                <div>
                  <h3>
                    <span className="rail-item__lead">
                      <Sparkles size={16} aria-hidden="true" />
                      <span>Vocabulary upgrades</span>
                    </span>
                  </h3>
                  <ul className="ruled-list">
                    {alternatives.map((alt, idx) => (
                      <li
                        className="suggestion-row stagger-item"
                        key={idx}
                        style={{ '--stagger-i': idx }}
                      >
                        <div>
                          <div className="ruled-row">
                            <span className="placement-stat">Upgrade</span>
                          </div>
                          <p>
                            <span className="diff-del">{alt.original}</span>{' '}
                            <span className="diff-add">{alt.improved}</span>
                          </p>
                          <p>{alt.reason}</p>
                        </div>
                        <button
                          type="button"
                          className="btn btn--clear"
                          onClick={() => applyReplacement(alt.original, alt.improved, 'upgrade')}
                        >
                          <span>Apply upgrade</span>
                        </button>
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
