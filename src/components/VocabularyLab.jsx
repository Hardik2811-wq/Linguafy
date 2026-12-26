import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  CheckCircle2,
  RefreshCw,
  Volume2,
} from 'lucide-react';
import { api } from '../api.js';
import useCountUp from '../hooks/useCountUp.js';

const DIFFICULTY_LEVELS = [
  { id: 'basic', label: 'Basic' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'advanced', label: 'Advanced' },
  { id: 'hard', label: 'Hard' },
];

export default function VocabularyLab({ onNotify }) {
  const [level, setLevel] = useState('basic');
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [wordData, setWordData] = useState(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const [sentence, setSentence] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [result, setResult] = useState(null);

  const requestIdRef = useRef(0);
  const speakTimeoutRef = useRef(0);
  const elapsedRef = useRef(0);

  const loadWord = useCallback(async (targetLevel) => {
    const reqId = ++requestIdRef.current;

    window.clearTimeout(speakTimeoutRef.current);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    setStatus('loading');
    setError('');
    setFormError('');
    setSubmitError('');
    setSentence('');
    setResult(null);
    elapsedRef.current = 0;
    setIsSpeaking(false);

    try {
      const data = await api(`/api/vocabulary/daily?level=${encodeURIComponent(targetLevel)}`);
      if (reqId !== requestIdRef.current) return;
      setWordData(data);
      setStatus(data && data.word ? 'ready' : 'empty');
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      setWordData(null);
      setError(err.message || 'Unable to load today’s vocabulary word.');
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    loadWord(level);
  }, [level, loadWord]);

  useEffect(() => {
    return () => {
      window.clearTimeout(speakTimeoutRef.current);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (status !== 'ready' || !wordData) return undefined;
    elapsedRef.current = 0;
    const id = window.setInterval(() => {
      elapsedRef.current += 1;
    }, 1000);
    return () => window.clearInterval(id);
  }, [status, wordData?.word_id]);

  const handlePronounce = () => {
    if (!wordData?.word) return;
    if (!('speechSynthesis' in window)) {
      onNotify?.('Speech synthesis is not supported in this browser.', 'warning');
      return;
    }

    window.clearTimeout(speakTimeoutRef.current);
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(wordData.word);
    utterance.lang = 'en-US';
    utterance.rate = 0.92;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => {
      window.clearTimeout(speakTimeoutRef.current);
      setIsSpeaking(false);
    };
    utterance.onerror = () => {
      window.clearTimeout(speakTimeoutRef.current);
      setIsSpeaking(false);
    };

    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
    speakTimeoutRef.current = window.setTimeout(() => setIsSpeaking(false), 3200);
  };

  const handleCheck = async (event) => {
    event.preventDefault();
    if (!wordData || submitting) return;

    setFormError('');
    setSubmitError('');
    const trimmed = sentence.trim();

    if (trimmed.length < 5 || trimmed.length > 500) {
      setFormError('Write a sentence between 5 and 500 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await api('/api/feedback/vocabulary-check', {
        method: 'POST',
        body: {
          word_id: wordData.word_id,
          user_sentence: trimmed,
          time_spent_seconds: Math.max(1, elapsedRef.current),
        },
      });
      setResult(data);
      elapsedRef.current = 0;
    } catch (err) {
      setSubmitError(err.message || 'Could not evaluate your sentence.');
    } finally {
      setSubmitting(false);
    }
  };

  const correctUses = result?.user_progress?.correct_uses ?? 0;
  const mastered = Boolean(result?.mastered || correctUses >= 3);
  const masteryProgress = Math.min(1, Math.max(0, correctUses / 3));
  const animSophistication = useCountUp(result?.sophistication_score ?? 0);
  const levelIndex = Math.max(
    0,
    DIFFICULTY_LEVELS.findIndex((item) => item.id === level)
  );

  return (
    <div className="vocab-stage">
      <div className="page-header">
        <div className="page-header__copy">
          <h1>Vocabulary in context</h1>
          <p>
            Practice active recall by writing natural sentences. Three accurate uses mark a word
            mastered.
          </p>
        </div>
      </div>

      <div
        className="pill-tabs"
        role="group"
        aria-label="Vocabulary difficulty filter"
        style={{ '--tab-index': levelIndex }}
      >
        <span className="pill-tabs__thumb" aria-hidden="true" />
        {DIFFICULTY_LEVELS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`pill-tab${level === item.id ? ' is-active' : ''}`}
            aria-pressed={level === item.id}
            onClick={() => setLevel(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {status === 'loading' && (
        <section className="word-display" aria-busy="true" aria-label="Loading daily word">
          <span className="skeleton skeleton--title" style={{ width: '40%' }} />
          <span className="skeleton skeleton--text" style={{ width: '85%' }} />
          <span className="skeleton skeleton--text" style={{ width: '100%' }} />
          <span className="skeleton skeleton--bar" style={{ width: '100%' }} />
        </section>
      )}

      {status === 'error' && (
        <div className="inline-banner inline-banner--error" role="alert">
          <span className="rail-item__lead">
            <AlertCircle size={18} aria-hidden="true" />
            <span>{error}</span>
          </span>
          <button type="button" className="btn btn--clear" onClick={() => loadWord(level)}>
            <RefreshCw size={15} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {status === 'empty' && (
        <div className="empty-state">
          <h2>No vocabulary word available</h2>
          <p>Select another difficulty tier or refresh to check again.</p>
          {level !== 'basic' ? (
            <button type="button" className="btn btn--primary" onClick={() => setLevel('basic')}>
              <span>Switch to Basic</span>
            </button>
          ) : (
            <button type="button" className="btn btn--primary" onClick={() => loadWord('basic')}>
              <RefreshCw size={15} aria-hidden="true" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      {status === 'ready' && wordData && (
        <>
          <section className="word-display panel-reveal" aria-label="Daily target word">
            <div className="ruled-row">
              <span className="placement-stat">
                {wordData.category || wordData.level || level}
              </span>
              <button
                type="button"
                className={`audio-btn${isSpeaking ? ' is-speaking' : ''}`}
                aria-pressed={isSpeaking}
                onClick={handlePronounce}
                aria-label={`Pronounce ${wordData.word}`}
              >
                <Volume2 size={16} aria-hidden="true" />
                <span>{isSpeaking ? 'Speaking' : 'Pronounce'}</span>
                <span className={`audio-waves${isSpeaking ? ' is-active' : ''}`} aria-hidden="true">
                  <span />
                  <span />
                  <span />
                  <span />
                </span>
              </button>
            </div>

            <h2 className="word-display__term">{wordData.word}</h2>
            <p>{wordData.definition}</p>

            {(wordData.context_examples || []).length > 0 && (
              <div className="surface-well">
                <strong>Context examples</strong>
                <ul className="ruled-list">
                  {wordData.context_examples.map((example, idx) => (
                    <li className="ruled-row" key={idx}>
                      <span>{example}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mastery-meter">
              <span>Mastery progress</span>
              <div className="mastery-meter__track" aria-hidden="true">
                <div
                  className="mastery-meter__fill"
                  style={{ '--progress': masteryProgress }}
                />
              </div>
              <strong className="num">
                {correctUses} / 3 {mastered ? '(Mastered)' : 'accurate uses'}
              </strong>
            </div>

            {mastered && (
              <div className="inline-banner inline-banner--success panel-reveal" role="status">
                <span className="rail-item__lead">
                  <Award size={18} aria-hidden="true" />
                  <span>Word mastered across three accurate uses. Ready for spaced review.</span>
                </span>
              </div>
            )}
          </section>

          <section className="surface-panel panel-reveal" aria-label="Sentence practice">
            <form className="auth-form" onSubmit={handleCheck} noValidate>
              <div className="form-field" data-invalid={formError ? 'true' : undefined}>
                <label htmlFor="vocab-sentence">
                  Write a sentence using "{wordData.word}"
                </label>
                <textarea
                  id="vocab-sentence"
                  rows={4}
                  value={sentence}
                  onChange={(e) => {
                    setSentence(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder={`Compose an original sentence containing "${wordData.word}".`}
                  disabled={submitting}
                />
              </div>

              <div className="ruled-row">
                <span className="num">{sentence.trim().length} / 500 characters (min 5)</span>
                <button type="submit" className="btn btn--primary" disabled={submitting}>
                  <span>{submitting ? 'Checking...' : 'Check sentence'}</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>

              {formError && (
                <div className="form-error" role="alert">
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              {submitError && (
                <div className="inline-banner inline-banner--error" role="alert">
                  <span className="rail-item__lead">
                    <AlertCircle size={16} aria-hidden="true" />
                    <span>{submitError}</span>
                  </span>
                </div>
              )}
            </form>

            {result && (
              <div
                className={`feedback-strip panel-reveal ${
                  result.correct ? 'feedback-strip--success' : 'feedback-strip--error'
                }`}
                role="status"
              >
                <div className="auth-form">
                  <p className="rail-item__lead">
                    {result.correct ? (
                      <CheckCircle2 size={18} aria-hidden="true" />
                    ) : (
                      <AlertCircle size={18} aria-hidden="true" />
                    )}
                    <strong>
                      {result.correct ? 'Natural usage confirmed' : 'Needs adjustment'}
                    </strong>
                    {result.sophistication_score > 0 && (
                      <span className="placement-stat num">
                        Sophistication: {animSophistication} / 10
                      </span>
                    )}
                  </p>
                  <p>{result.feedback}</p>
                  {result.better_version && (
                    <p>
                      <strong>Stronger phrasing:</strong> {result.better_version}
                    </p>
                  )}
                  {result.user_progress && (
                    <p className="num">
                      Attempts: {result.user_progress.attempts} | Accuracy:{' '}
                      {result.user_progress.accuracy}%
                    </p>
                  )}
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
