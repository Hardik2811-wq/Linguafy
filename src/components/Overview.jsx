import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Compass,
  Gauge,
  Library,
  MessageSquare,
  RefreshCw,
} from 'lucide-react';
import { api } from '../api.js';
import { CEFR_METADATA, GRAMMAR_PILLARS, GRAMMAR_TOPICS } from '../constants.js';
import useCountUp from '../hooks/useCountUp.js';

const CPV_META = [
  { key: 'C', label: 'Conversation', icon: MessageSquare },
  { key: 'P', label: 'Passage comprehension', icon: BookOpen },
  { key: 'V', label: 'Vocabulary', icon: Library },
];

function statusFromAccuracy(accuracy, sampleSize) {
  if (!sampleSize || accuracy === null || accuracy === undefined) return 'untested';
  if (accuracy >= 75) return 'strong';
  if (accuracy >= 45) return 'average';
  return 'weak';
}

export default function Overview({ user, latestPlacement, onNavigate }) {
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(null);

  const placement = latestPlacement || null;

  const loadData = useCallback(async () => {
    setStatus('loading');
    setError('');
    try {
      const progressRes = await api('/api/user/progress');
      setProgress(progressRes);
      setStatus('ready');
    } catch (err) {
      setError(err.message || 'Could not load your studio progress.');
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const weekly = progress?.this_week || {};
  const animWriting = useCountUp(weekly.writing_avg_score || 0);
  const animGrammar = useCountUp(weekly.grammar_accuracy || 0);
  const animVocab = useCountUp(weekly.vocab_learned || 0);
  const animExam = useCountUp(weekly.exam_avg_band || 0, 520, 1);

  if (status === 'loading') {
    return (
      <>
        <div className="page-header">
          <div className="page-header__copy">
            <h1>Studio overview</h1>
            <p>Loading your weekly training signals and diagnostic profile.</p>
          </div>
        </div>

        <div className="metric-strip" aria-busy="true" aria-label="Loading weekly metrics">
          {[1, 2, 3, 4].map((idx) => (
            <div className="metric-cell" key={idx}>
              <span className="skeleton skeleton--text" style={{ width: '60%' }} />
              <span className="skeleton skeleton--title" style={{ width: '44%' }} />
            </div>
          ))}
        </div>

        <div className="cpv-lanes">
          {[1, 2, 3].map((idx) => (
            <div className="cpv-lane" key={idx}>
              <span className="skeleton skeleton--text" style={{ width: '55%' }} />
              <span className="skeleton skeleton--bar" style={{ width: '100%' }} />
              <span className="skeleton skeleton--text" style={{ width: '80%' }} />
            </div>
          ))}
        </div>

        <section className="surface-panel">
          <span className="skeleton skeleton--title" style={{ width: '240px' }} />
          <div className="heatmap-grid">
            {GRAMMAR_TOPICS.map((topic) => (
              <div className="heatmap-cell heatmap-cell--untested" key={topic.key}>
                <span className="skeleton skeleton--text" style={{ width: '80%' }} />
                <span className="skeleton skeleton--text" style={{ width: '40%' }} />
              </div>
            ))}
          </div>
        </section>
      </>
    );
  }

  if (status === 'error') {
    return (
      <>
        <div className="page-header">
          <div className="page-header__copy">
            <h1>Studio overview</h1>
            <p>Weekly accuracy, placement diagnostic lanes, and grammar coverage.</p>
          </div>
        </div>

        <div className="inline-banner inline-banner--error" role="alert">
          <span className="rail-item__lead">
            <AlertCircle size={18} aria-hidden="true" />
            <span>{error}</span>
          </span>
          <button type="button" className="btn btn--clear" onClick={loadData}>
            <RefreshCw size={15} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      </>
    );
  }

  const hasAnyWeeklyActivity =
    (weekly.writing_submissions || 0) > 0 ||
    (weekly.grammar_drills || 0) > 0 ||
    (weekly.vocab_learned || 0) > 0 ||
    (weekly.exam_attempts || 0) > 0 ||
    (weekly.conversations || 0) > 0;

  if (!placement && !hasAnyWeeklyActivity) {
    return (
      <>
        <div className="page-header">
          <div className="page-header__copy">
            <h1>Studio overview</h1>
            <p>Welcome back, {progress?.user?.name || user?.name || 'Learner'}.</p>
          </div>
        </div>

        <div className="empty-state panel-reveal">
          <h2>Calibrate your baseline first</h2>
          <p>
            Complete the 30-question CPV diagnostic to populate your Conversation, Passage, and
            Vocabulary lanes alongside your 15-topic grammar heatmap.
          </p>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => onNavigate('placement')}
          >
            <Compass size={16} aria-hidden="true" />
            <span>Start diagnostic</span>
          </button>
        </div>
      </>
    );
  }

  const activeLevel = placement?.finalLevel || progress?.user?.level || user?.level || 'B2';
  const cefrInfo = CEFR_METADATA[activeLevel];
  const practiceByPillar = Object.fromEntries(
    (progress?.grammar_topics || []).map((item) => [item.pillar, item])
  );

  const heatmapItems = GRAMMAR_TOPICS.map((topic) => {
    const placementEntry = placement?.grammarHeatmap?.[topic.key];
    const livePractice = practiceByPillar[topic.drillPillar];

    let accuracy = placementEntry?.accuracy ?? null;
    let sampleSize = placementEntry?.sampleSize ?? 0;

    if (accuracy === null && livePractice && livePractice.attempts > 0) {
      accuracy = livePractice.accuracy;
      sampleSize = livePractice.attempts;
    }

    const cellStatus =
      placementEntry?.status && placementEntry.status !== 'insufficient_data'
        ? placementEntry.status
        : statusFromAccuracy(accuracy, sampleSize);

    return {
      ...topic,
      label: placementEntry?.displayName || topic.label,
      accuracy,
      sampleSize,
      status: cellStatus,
    };
  });

  const weakAreas = progress?.weak_areas || [];
  const weeklyRecommendations = (progress?.recommendations || []).map((text, index) => {
    const area = weakAreas[index];
    const view = area?.kind === 'vocabulary' ? 'vocabulary' : 'grammar';
    const areaLabelLower = String(area?.label || '').toLowerCase();
    const matchedPillar =
      view === 'grammar'
        ? GRAMMAR_PILLARS.find(
            (p) => p.id !== 'all' && p.id.replaceAll('_', ' ') === areaLabelLower
          )?.id ||
          GRAMMAR_TOPICS.find((t) => areaLabelLower.includes(t.label.toLowerCase()))?.drillPillar ||
          'all'
        : undefined;

    return {
      id: `weekly-${index}`,
      title: area?.label ? `Focus: ${area.label}` : 'Weekly training focus',
      reason: text,
      actionView: view,
      actionPillar: matchedPillar,
      actionFocusTopic: view === 'grammar' ? area?.label : undefined,
      actionLabel: view === 'vocabulary' ? 'Open Vocabulary Lab' : 'Open Grammar Lab',
    };
  });

  const fallbackRecommendations = !weeklyRecommendations.length
    ? [
        {
          id: 'starter-grammar',
          title: 'Calibrate grammar under time',
          reason: 'Run confidence-checked drills in Grammar Lab to track credited accuracy.',
          actionView: 'grammar',
          actionLabel: 'Open Grammar Lab',
        },
        {
          id: 'starter-writing',
          title: 'Analyze a writing sample',
          reason: 'Submit an email, essay, or cover letter for sentence-level edits and tone scoring.',
          actionView: 'writing',
          actionLabel: 'Open Writing Studio',
        },
      ]
    : [];

  const recommendations = weeklyRecommendations.length
    ? weeklyRecommendations
    : fallbackRecommendations;

  const cpvList = CPV_META.map((lane) => ({
    ...lane,
    score: placement?.cpvScores?.[lane.key] || null,
  }));
  const averageCpvAccuracy = placement?.cpvScores
    ? Math.round(
        cpvList.reduce((acc, item) => acc + (item.score?.accuracy || 0), 0) / cpvList.length
      )
    : null;

  return (
    <>
      <div className="page-header">
        <div className="page-header__copy">
          <h1>Studio overview</h1>
          <p>
            Current standing: {cefrInfo ? cefrInfo.title : activeLevel}. Select any grammar topic to
            launch targeted drills.
          </p>
        </div>

        <div className="page-header__actions">
          <button
            type="button"
            className="btn btn--clear"
            onClick={() => onNavigate('placement')}
          >
            <Compass size={16} aria-hidden="true" />
            <span>{placement ? 'Placement results' : 'Take placement'}</span>
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => onNavigate('grammar')}
          >
            <span>Practice grammar</span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      <section className="metric-strip panel-reveal" aria-label="Weekly performance metrics">
        <div className="metric-cell">
          <span className="metric-cell__label">Writing average (7 days)</span>
          <span className="metric-cell__value">
            {weekly.writing_submissions ? `${animWriting}%` : 'No drafts'}
          </span>
          <span className="metric-cell__label">
            {weekly.writing_submissions || 0} submission{weekly.writing_submissions === 1 ? '' : 's'}
          </span>
        </div>

        <div className="metric-cell">
          <span className="metric-cell__label">Grammar credited accuracy</span>
          <span className="metric-cell__value">
            {weekly.grammar_drills ? `${animGrammar}%` : 'No drills'}
          </span>
          <span className="metric-cell__label">
            {weekly.grammar_drills || 0} drill{weekly.grammar_drills === 1 ? '' : 's'}
          </span>
        </div>

        <div className="metric-cell">
          <span className="metric-cell__label">Vocabulary mastered</span>
          <span className="metric-cell__value">{animVocab}</span>
          <span className="metric-cell__label">{weekly.vocab_mastery || 0}% mastery rate</span>
        </div>

        <div className="metric-cell">
          <span className="metric-cell__label">IELTS band estimate</span>
          <span className="metric-cell__value">
            {weekly.exam_attempts ? animExam : 'Not tested'}
          </span>
          <span className="metric-cell__label">
            {weekly.exam_attempts || 0} exam attempt{weekly.exam_attempts === 1 ? '' : 's'}
          </span>
        </div>
      </section>

      <section className="surface-panel panel-reveal" aria-label="Confidence and pace snapshot">
        <div className="ruled-row">
          <div>
            <h2>Confidence and pace snapshot</h2>
            <p>
              {averageCpvAccuracy !== null
                ? `Across Conversation, Passage, and Vocabulary, your diagnostic baseline is ${averageCpvAccuracy}% accuracy.`
                : 'Complete the 30-question diagnostic to map your three CPV lanes.'}
            </p>
          </div>
          <span className="placement-stat">
            <Gauge size={16} aria-hidden="true" />
            <span>
              {weekly.grammar_average_time_seconds
                ? `${weekly.grammar_average_time_seconds}s drill pace`
                : 'Pace calibration ready'}
            </span>
          </span>
        </div>

        <div className="cpv-lanes">
          {cpvList.map((lane, index) => {
            const Icon = lane.icon;
            const score = lane.score;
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
                  <strong className="num">{score ? `${accuracy}%` : 'Untested'}</strong>
                </div>

                <div className="cpv-lane__meter" aria-hidden="true">
                  <div
                    className="cpv-lane__fill"
                    style={{ '--progress': score ? Math.min(1, Math.max(0, accuracy / 100)) : 0 }}
                  />
                </div>

                {score ? (
                  <>
                    <div className="ruled-row">
                      <span>
                        {score.correctCount} of {score.totalCount} accurate
                      </span>
                      <span className="num">{score.avgSeconds}s avg</span>
                    </div>
                    <p>{score.note}</p>
                  </>
                ) : (
                  <p>Take the CPV placement test to benchmark this lane.</p>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <section className="surface-panel panel-reveal" aria-label="15-topic grammar heatmap">
        <div className="ruled-row">
          <div>
            <h2>Grammar coverage heatmap</h2>
            <p>Select any topic to open targeted drills in Grammar Lab.</p>
          </div>
          {placement?.abilityScore !== undefined && (
            <span className="placement-stat num">
              Ability score: {placement.abilityScore}
            </span>
          )}
        </div>

        <div className="heatmap-grid">
          {heatmapItems.map((item, idx) => (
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

      <section className="surface-panel panel-reveal" aria-label="Recommended next steps">
        <div className="ruled-row">
          <h2>Recommended next steps</h2>
          <button type="button" className="btn btn--ghost" onClick={loadData}>
            <RefreshCw size={15} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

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
                onClick={() =>
                  onNavigate(
                    rec.actionView,
                    rec.actionView === 'grammar'
                      ? { pillar: rec.actionPillar || 'all', focusTopic: rec.actionFocusTopic }
                      : undefined
                  )
                }
              >
                <span>{rec.actionLabel}</span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
