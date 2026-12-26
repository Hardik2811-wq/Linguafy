import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  Clock,
  Compass,
  Gauge,
  Library,
  MessageSquare,
  RotateCcw,
  Target,
} from 'lucide-react';
import { api } from '../api.js';
import {
  CEFR_METADATA,
  GRAMMAR_TOPICS,
  LEVEL_TO_ESTIMATE,
  STARTING_LEVELS,
  formatSeconds,
} from '../constants.js';
import useCountUp from '../hooks/useCountUp.js';

const CATEGORY_LABELS = {
  C: 'Conversation',
  P: 'Passage comprehension',
  V: 'Vocabulary',
};

const PACE_BANDS = {
  C: { target: 25, max: 40 },
  V: { target: 20, max: 35 },
  P: { target: 75, max: 120 },
};

const CPV_META = [
  {
    key: 'C',
    label: 'Conversation',
    icon: MessageSquare,
    summary: 'Natural spoken register, turn-taking, and everyday phrasing.',
  },
  {
    key: 'P',
    label: 'Passage comprehension',
    icon: BookOpen,
    summary: 'Reading precision across multi-sentence context and inference.',
  },
  {
    key: 'V',
    label: 'Vocabulary',
    icon: Library,
    summary: 'Adaptive Tier 1 and Tier 2 lexical recall in sentence frames.',
  },
];

const CONFIDENCE_OPTIONS = [
  { id: 'certain', label: 'Certain' },
  { id: 'fairly_sure', label: 'Fairly sure' },
  { id: 'not_sure', label: 'Not sure' },
];

function deriveZones(grammarHeatmap = {}) {
  const scored = Object.values(grammarHeatmap).filter((item) => item && item.sampleSize >= 1);
  const sorted = [...scored].sort((a, b) => (b.accuracy ?? 0) - (a.accuracy ?? 0));
  const champions = sorted
    .filter((item) => item.status === 'strong' || (item.accuracy ?? 0) >= 70)
    .slice(0, 3);
  const growth = [...sorted]
    .reverse()
    .filter((item) => item.status === 'weak' || (item.accuracy ?? 0) < 65)
    .slice(0, 3);
  return { champions, growth };
}

function parsePromptDisplay(questionText) {
  if (!questionText) return { type: 'heading', text: '' };
  if (!/\b[AB]:\s*/i.test(questionText)) return { type: 'heading', text: questionText };

  const rawLines = questionText
    .split(/\n+|(?=\b[AB]:\s)/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (rawLines.length >= 2) {
    const matchA = rawLines[0].match(/^A:\s*(.*)$/i);
    const matchB = rawLines[1].match(/^B:\s*(.*)$/i);
    if (matchA && matchB) {
      const lineA = matchA[1].trim();
      const lineB = matchB[1].trim();
      if (/^(Choose|Select|Which|Identify|Pick)\b/i.test(lineA) && /^_+$/.test(lineB)) {
        return { type: 'heading', text: lineA };
      }
      const turns = [
        { speaker: 'A', text: lineA },
        { speaker: 'B', text: lineB },
        ...rawLines.slice(2).map((line) => {
          const match = line.match(/^([A-Za-z]):\s*(.*)$/);
          return match
            ? { speaker: match[1].toUpperCase(), text: match[2].trim() }
            : { speaker: 'B', text: line };
        }),
      ];
      return { type: 'dialogue', turns };
    }
  }

  return { type: 'heading', text: questionText };
}

export default function PlacementTest({
  user,
  latestPlacement,
  onPlacementComplete,
  onNavigate,
}) {
  const [phase, setPhase] = useState(() => (latestPlacement ? 'results' : 'intro'));
  const [error, setError] = useState('');
  const [latestResults, setLatestResults] = useState(() => latestPlacement || null);
  const [estimatedLevel, setEstimatedLevel] = useState(
    () => LEVEL_TO_ESTIMATE[user?.level] || 'confident'
  );

  const [sessionId, setSessionId] = useState('');
  const [question, setQuestion] = useState(null);
  const [questionNumber, setQuestionNumber] = useState(1);
  const [totalQuestions, setTotalQuestions] = useState(30);
  const [selectedIndex, setSelectedIndex] = useState(null);
  const [confidence, setConfidence] = useState('fairly_sure');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const elapsedRef = useRef(0);

  useEffect(() => {
    if (phase === 'active') return;
    if (latestPlacement) {
      setLatestResults(latestPlacement);
    }
  }, [latestPlacement, phase]);

  useEffect(() => {
    if (phase !== 'active') return undefined;
    elapsedRef.current = 0;
    const id = window.setInterval(() => {
      elapsedRef.current += 1;
      setElapsedSeconds(elapsedRef.current);
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, question?.id]);

  const startTest = async () => {
    setStarting(true);
    setError('');
    setSubmitError('');
    try {
      const data = await api('/api/placement/start', {
        method: 'POST',
        body: { estimated_level: estimatedLevel },
      });
      setSessionId(data.session_id);
      setQuestion(data.currentQuestion);
      setQuestionNumber(data.questionNumber || 1);
      setTotalQuestions(data.totalQuestions || 30);
      setSelectedIndex(null);
      setConfidence('fairly_sure');
      elapsedRef.current = 0;
      setElapsedSeconds(0);
      setPhase('active');
    } catch (err) {
      setError(err.message || 'Could not start the placement diagnostic.');
    } finally {
      setStarting(false);
    }
  };

  const submitAnswer = useCallback(async () => {
    if (selectedIndex === null || !question || submitting) return;
    setSubmitting(true);
    setSubmitError('');
    try {
      const data = await api('/api/placement/submit-answer', {
        method: 'POST',
        body: {
          session_id: sessionId,
          question_id: question.id,
          user_answer_index: selectedIndex,
          confidence,
          time_taken_seconds: Math.max(1, elapsedRef.current),
        },
      });

      if (document.activeElement && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }

      if (data.completed) {
        setLatestResults(data.results);
        setPhase('results');
        onPlacementComplete?.(data.results);
      } else {
        setQuestion(data.currentQuestion);
        setQuestionNumber(data.questionNumber);
        setTotalQuestions(data.totalQuestions || 30);
        setSelectedIndex(null);
        setConfidence('fairly_sure');
        elapsedRef.current = 0;
        setElapsedSeconds(0);
      }
    } catch (err) {
      setSubmitError(err.message || 'Could not record your answer. Try submitting again.');
    } finally {
      setSubmitting(false);
    }
  }, [selectedIndex, question, submitting, sessionId, confidence, onPlacementComplete]);

  useEffect(() => {
    if (phase !== 'active' || !question || submitting) return undefined;

    const handleKeyDown = (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = event.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const options = question.options || [];
      const keyLower = event.key.toLowerCase();

      if (/^[1-4]$/.test(keyLower)) {
        const idx = Number(keyLower) - 1;
        if (options[idx]) {
          event.preventDefault();
          setSelectedIndex(options[idx].index);
        }
        return;
      }

      if (/^[a-d]$/.test(keyLower)) {
        const idx = keyLower.charCodeAt(0) - 97;
        if (options[idx]) {
          event.preventDefault();
          setSelectedIndex(options[idx].index);
        }
        return;
      }

      if (event.key === 'Enter') {
        if (event.target?.closest?.('button, a, [role="button"], [role="tab"], input, textarea, select')) {
          return;
        }
        if (selectedIndex !== null && confidence) {
          event.preventDefault();
          submitAnswer();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [phase, question, submitting, selectedIndex, confidence, submitAnswer]);

  const results = latestResults || {};
  const animAbility = useCountUp(results.abilityScore ?? 0, 520, 1);
  const animAccuracy = useCountUp(results.overallAccuracy ?? 0);

  if (phase === 'intro') {
    return (
      <div className="placement-stage">
        <div className="placement-intro panel-reveal">
          <div className="page-header">
            <div className="page-header__copy">
              <h1>CPV Placement Diagnostic</h1>
              <p>
                30 adaptive questions calibrated across Conversation, Passage comprehension, and
                Vocabulary.
              </p>
            </div>
            {latestResults && (
              <div className="page-header__actions">
                <button
                  type="button"
                  className="btn btn--clear"
                  onClick={() => setPhase('results')}
                >
                  <span>View latest results</span>
                </button>
              </div>
            )}
          </div>

          <div className="placement-cpv-stack" aria-label="Diagnostic structure">
            {CPV_META.map((lane, index) => {
              const Icon = lane.icon;
              return (
                <article
                  className="cpv-card stagger-item"
                  key={lane.key}
                  style={{ '--stagger-i': index }}
                >
                  <div className="cpv-card__head">
                    <Icon size={18} aria-hidden="true" />
                    <span>{lane.label}</span>
                  </div>
                  <p>{lane.summary}</p>
                </article>
              );
            })}
          </div>

          <section className="surface-panel" aria-label="Start diagnostic">
            <h2>Calibrate your baseline</h2>
            <ul className="ruled-list">
              <li className="ruled-row">
                <span>15 grammar topics</span>
                <span>Guaranteed heatmap coverage</span>
              </li>
              <li className="ruled-row">
                <span>Confidence weighting</span>
                <span>Guessing stays anchored</span>
              </li>
              <li className="ruled-row">
                <span>Keyboard controls</span>
                <span>Keys 1 to 4 or A to D, Enter</span>
              </li>
            </ul>

            <div className="form-field">
              <span id="placement-focus-label" className="form-label">
                Starting focus
              </span>
              <div
                className="level-selector"
                role="group"
                aria-labelledby="placement-focus-label"
              >
                {STARTING_LEVELS.map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    className="level-option"
                    aria-pressed={estimatedLevel === lvl.id}
                    disabled={starting}
                    onClick={() => setEstimatedLevel(lvl.id)}
                  >
                    <span>{lvl.label}</span>
                    <small>{lvl.detail}</small>
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="form-error" role="alert">
                <AlertCircle size={16} aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="button"
              className="btn btn--primary btn--full"
              onClick={startTest}
              disabled={starting}
            >
              <Compass size={16} aria-hidden="true" />
              <span>{starting ? 'Preparing questions...' : 'Start 30-question diagnostic'}</span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </section>
        </div>
      </div>
    );
  }

  if (phase === 'active' && question) {
    const progressRatio = Math.min(1, Math.max(0, questionNumber / totalQuestions));
    const categoryLabel = CATEGORY_LABELS[question.category] || 'Language check';
    const paceBand = PACE_BANDS[question.category] || {
      target: question.expected_time_seconds || 25,
      max: 40,
    };
    const isOver = elapsedSeconds > paceBand.max;
    const isSlow = !isOver && elapsedSeconds > paceBand.target;
    const promptDisplay = parsePromptDisplay(question.question);
    const optionCount = (question.options || []).length;

    return (
      <div className="placement-stage">
        <span className="visually-hidden" aria-live="polite">
          Question {questionNumber} of {totalQuestions}: {categoryLabel}
        </span>

        <div className="placement-hud">
          <strong className="num">
            Question {questionNumber} of {totalQuestions}
          </strong>
          <div className="placement-progress">
            <div className="placement-progress__track" aria-hidden="true">
              <div
                className="placement-progress__fill"
                style={{ '--progress': progressRatio }}
              />
            </div>
          </div>
          <span className="placement-stat">{categoryLabel}</span>
          <span
            className={`placement-stat num${isOver ? ' is-over' : isSlow ? ' is-slow' : ''}`}
            data-pace={isOver ? 'over' : isSlow ? 'slow' : 'on_pace'}
            aria-label="Elapsed time on this question"
          >
            <Clock size={14} aria-hidden="true" />
            <span>{formatSeconds(elapsedSeconds)}</span>
          </span>
        </div>

        <section key={question.id} className="surface-panel step-enter">
          {question.category === 'P' && question.passage && (
            <article className="passage-pane" aria-label="Reading passage">
              <p>{question.passage}</p>
            </article>
          )}

          {promptDisplay.type === 'dialogue' ? (
            <div className="dialogue-turns" aria-label="Conversation prompt">
              {promptDisplay.turns.map((turn, idx) => (
                <div className="dialogue-turn" key={idx}>
                  <span className="speaker-tag">Speaker {turn.speaker}</span>
                  <span>{turn.text}</span>
                </div>
              ))}
            </div>
          ) : (
            <h2>{promptDisplay.text}</h2>
          )}

          <div className="option-list" role="group" aria-label="Answer choices">
            {(question.options || []).map((opt) => {
              const letter = String.fromCharCode(65 + opt.index);
              const isSelected = selectedIndex === opt.index;
              return (
                <button
                  key={opt.index}
                  type="button"
                  className={`option-tile${isSelected ? ' is-selected' : ''}`}
                  aria-pressed={isSelected}
                  disabled={submitting}
                  onClick={() => setSelectedIndex(opt.index)}
                >
                  <span>
                    <strong className="num">{letter}.</strong> {opt.text}
                  </span>
                  <span className="option-tile__indicator" aria-hidden="true">
                    <Check size={12} />
                  </span>
                </button>
              );
            })}
          </div>

          <div className="form-field">
            <span id="placement-confidence-label" className="form-label">
              How certain are you?
            </span>
            <div
              className="confidence-row"
              role="group"
              aria-labelledby="placement-confidence-label"
            >
              {CONFIDENCE_OPTIONS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`confidence-chip${confidence === item.id ? ' is-selected' : ''}`}
                  aria-pressed={confidence === item.id}
                  disabled={submitting}
                  onClick={() => setConfidence(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {submitError && (
            <div className="form-error" role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="ruled-row">
            <span>
              Target pace: {paceBand.target}s (keys 1 to {Math.max(2, optionCount)} and Enter)
            </span>
            <button
              type="button"
              className="btn btn--primary"
              disabled={selectedIndex === null || submitting}
              onClick={submitAnswer}
            >
              <span>{submitting ? 'Submitting...' : 'Submit answer'}</span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>
    );
  }

  const levelCode = results.finalLevel || user?.level || 'B2';
  const levelInfo = results.levelDetails || CEFR_METADATA[levelCode] || {};
  const derived = deriveZones(results.grammarHeatmap);
  const championZones = results.championZones?.length ? results.championZones : derived.champions;
  const growthZones = results.growthZones?.length ? results.growthZones : derived.growth;
  const recommendations = results.recommendations || [];
  const paceInsights = results.paceInsights || [];

  const heatmapEntries = GRAMMAR_TOPICS.map((topic) => {
    const entry = results.grammarHeatmap?.[topic.key];
    const accuracy = entry?.accuracy ?? null;
    const status =
      entry?.status && entry.status !== 'insufficient_data'
        ? entry.status
        : accuracy === null
        ? 'untested'
        : accuracy >= 75
        ? 'strong'
        : accuracy >= 45
        ? 'average'
        : 'weak';

    return {
      ...topic,
      label: entry?.displayName || topic.label,
      accuracy,
      status,
    };
  });

  const paceIcons = [Gauge, BookOpen, Target];

  return (
    <>
      <div className="page-header">
        <div className="page-header__copy">
          <h1>Diagnostic results</h1>
          <p>
            {levelInfo.title || levelCode}
            {levelInfo.tagline ? `: ${levelInfo.tagline}` : ''}
          </p>
        </div>

        <div className="page-header__actions">
          <button type="button" className="btn btn--clear" onClick={() => setPhase('intro')}>
            <RotateCcw size={15} aria-hidden="true" />
            <span>Retake diagnostic</span>
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => onNavigate('overview')}
          >
            <span>Open Studio overview</span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      <section className="metric-strip panel-reveal" aria-label="Placement summary scores">
        <div className="metric-cell">
          <span className="metric-cell__label">Placed CEFR level</span>
          <span className="metric-cell__value">{levelCode}</span>
        </div>
        <div className="metric-cell">
          <span className="metric-cell__label">Ability score</span>
          <span className="metric-cell__value">{animAbility}</span>
        </div>
        <div className="metric-cell">
          <span className="metric-cell__label">Vocabulary tier</span>
          <span className="metric-cell__value">{results.vocabTierReached || 'Tier 1'}</span>
        </div>
        {results.overallAccuracy !== undefined && (
          <div className="metric-cell">
            <span className="metric-cell__label">Overall accuracy</span>
            <span className="metric-cell__value">{animAccuracy}%</span>
          </div>
        )}
      </section>

      <section className="cpv-lanes panel-reveal" aria-label="CPV lane breakdown">
        {CPV_META.map((lane, index) => {
          const Icon = lane.icon;
          const score = results.cpvScores?.[lane.key];
          const accuracy = score?.accuracy ?? 0;

          return (
            <article
              className="cpv-lane stagger-item"
              key={lane.key}
              style={{ '--stagger-i': index }}
            >
              <div className="ruled-row">
                <span className="rail-item__lead">
                  <Icon size={18} aria-hidden="true" />
                  <strong>{lane.label}</strong>
                </span>
                <strong className="num">{accuracy}%</strong>
              </div>
              <div className="cpv-lane__meter" aria-hidden="true">
                <div
                  className="cpv-lane__fill"
                  style={{ '--progress': Math.min(1, Math.max(0, accuracy / 100)) }}
                />
              </div>
              {score && (
                <>
                  <div className="ruled-row">
                    <span>
                      {score.correctCount} of {score.totalCount} accurate
                    </span>
                    <span className="num">{score.avgSeconds}s avg</span>
                  </div>
                  <p>{score.note}</p>
                </>
              )}
            </article>
          );
        })}
      </section>

      <section className="surface-panel panel-reveal" aria-label="15-topic grammar heatmap">
        <div className="ruled-row">
          <div>
            <h2>15-topic grammar heatmap</h2>
            <p>Click any topic to drill that structure in Grammar Lab.</p>
          </div>
        </div>
        <div className="heatmap-grid">
          {heatmapEntries.map((item, idx) => (
            <button
              key={item.key}
              type="button"
              className={`heatmap-cell heatmap-cell--${item.status} stagger-item`}
              data-mastery={item.status}
              style={{ '--stagger-i': idx }}
              onClick={() =>
                onNavigate('grammar', { pillar: item.drillPillar, focusTopic: item.label })
              }
            >
              <span>{item.label}</span>
              <strong className="num">
                {item.accuracy !== null ? `${item.accuracy}%` : 'Untested'}
              </strong>
            </button>
          ))}
        </div>
      </section>

      <section className="results-summary panel-reveal">
        <div className="surface-panel">
          <h2>Champion and growth zones</h2>

          <div className="surface-well">
            <span className="rail-item__lead">
              <Award size={16} aria-hidden="true" />
              <strong>Champion zones</strong>
            </span>
            {championZones.length ? (
              <ul className="ruled-list">
                {championZones.map((zone) => (
                  <li className="ruled-row" key={zone.topic}>
                    <span>{zone.displayName}</span>
                    <strong className="num">{zone.accuracy}%</strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Complete more grammar drills to highlight top strengths.</p>
            )}
          </div>

          <div className="surface-well">
            <span className="rail-item__lead">
              <Target size={16} aria-hidden="true" />
              <strong>Priority growth zones</strong>
            </span>
            {growthZones.length ? (
              <ul className="ruled-list">
                {growthZones.map((zone) => (
                  <li className="ruled-row" key={zone.topic}>
                    <span>{zone.displayName}</span>
                    <strong className="num">{zone.accuracy}%</strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p>No weak topics flagged in this diagnostic run.</p>
            )}
          </div>
        </div>

        <div className="surface-panel">
          <h2>Pace and next steps</h2>

          {paceInsights.length > 0 && (
            <ul className="ruled-list">
              {paceInsights.map((insight, index) => {
                const PaceIcon = paceIcons[index % paceIcons.length];
                return (
                  <li className="ruled-row" key={index}>
                    <span className="rail-item__lead">
                      <PaceIcon size={16} aria-hidden="true" />
                      <span>{insight.text}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          {recommendations.length > 0 ? (
            <ul className="recommendation-list">
              {recommendations.map((rec, idx) => (
                <li key={rec.id} className="stagger-item" style={{ '--stagger-i': idx }}>
                  <div>
                    <strong>{rec.title}</strong>
                    <p>{rec.reason}</p>
                  </div>
                  <button
                    type="button"
                    className="btn btn--clear"
                    onClick={() => {
                      const topicObj = GRAMMAR_TOPICS.find((t) => t.key === rec.actionTopic);
                      onNavigate(rec.actionView || 'grammar', {
                        pillar: topicObj?.drillPillar || 'all',
                        focusTopic: topicObj?.label || null,
                      });
                    }}
                  >
                    <span>Practice</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="surface-well">
              <p>
                {levelInfo.encouragement ||
                  'Your diagnostic is saved. Launch Grammar Lab or Writing Studio to keep building precision.'}
              </p>
            </div>
          )}

          <div className="ruled-row">
            <span>Ready to recalibrate your score?</span>
            <button type="button" className="btn btn--clear" onClick={() => setPhase('intro')}>
              <RotateCcw size={15} aria-hidden="true" />
              <span>Retake diagnostic</span>
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
