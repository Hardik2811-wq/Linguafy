import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  Flag,
  History,
  Layers,
  LayoutGrid,
  Lock,
  Play,
  RefreshCw,
  RotateCw,
  Shuffle,
  TrendingUp,
} from 'lucide-react';
import {
  formatV2Error,
  grammarLabV2Client,
  isUnavailableDataPackError,
} from '../services/grammarLabV2Client.js';
import useCountUp from '../hooks/useCountUp.js';
import GrammarLabSessionModal from './GrammarLabSessionModal.jsx';

function describeAnswerObject(content, obj) {
  if (!obj || typeof obj !== 'object' || !content) return '';
  if (obj.option_id && Array.isArray(content.options)) {
    return content.options.find((o) => o.id === obj.option_id)?.text || obj.option_id;
  }
  if (Array.isArray(obj.option_ids) && Array.isArray(content.options)) {
    const byId = new Map(content.options.map((o) => [o.id, o.text]));
    return obj.option_ids.map((id) => byId.get(id) || id).join(', ');
  }
  if (Array.isArray(obj.pairs) && content.left_items && content.right_items) {
    const leftMap = new Map(content.left_items.map((x) => [x.id, x.text]));
    const rightMap = new Map(content.right_items.map((x) => [x.id, x.text]));
    return obj.pairs
      .map((p) => `${leftMap.get(p.left_id) || p.left_id}: ${rightMap.get(p.right_id) || p.right_id}`)
      .join('; ');
  }
  if (Array.isArray(obj.replacements) && Array.isArray(content.segments)) {
    const segMap = new Map(content.segments.map((s) => [s.id, s]));
    return obj.replacements
      .map((r) => {
        const seg = segMap.get(r.segment_id);
        const opt = seg?.options?.find((o) => o.id === r.option_id);
        return opt?.text || r.option_id;
      })
      .join(', ');
  }
  if (Array.isArray(obj.segment_ids) && Array.isArray(content.segments)) {
    const segMap = new Map(content.segments.map((s) => [s.id, s.text]));
    return obj.segment_ids.map((id) => segMap.get(id) || id).join(', ');
  }
  if (Array.isArray(obj.token_ids) && Array.isArray(content.tokens)) {
    const tokMap = new Map(content.tokens.map((t) => [t.id, t.text]));
    return obj.token_ids.map((id) => tokMap.get(id) || id).join(' ');
  }
  return JSON.stringify(obj);
}

function getDraftStorageKey(userId) {
  return `linguafy_r29_session_draft_${userId || 'anon'}`;
}

const SUBNAV_ITEMS = [
  { id: 'dashboard', label: 'Topics', icon: LayoutGrid },
  { id: 'mixer', label: 'Weak spots mixer', icon: Shuffle },
  { id: 'review', label: 'Spaced review', icon: RotateCw },
  { id: 'cards', label: 'Mistake cards', icon: Layers },
  { id: 'progress', label: 'CEFR checks', icon: TrendingUp },
  { id: 'placement', label: 'Pilot test', icon: Compass },
  { id: 'history', label: 'History', icon: History },
];

export default function GrammarLabCurriculum({
  user,
  onNotify,
  onSwitchToQuickDrills,
}) {
  const [viewMode, setViewMode] = useState('dashboard');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [isDataPackMissing, setIsDataPackMissing] = useState(false);

  const [catalogData, setCatalogData] = useState(null);
  const [progressData, setProgressData] = useState(null);
  const [historyRows, setHistoryRows] = useState([]);
  const [mistakeCards, setMistakeCards] = useState([]);
  const [cardsOffset, setCardsOffset] = useState(0);
  const [flaggedRows, setFlaggedRows] = useState([]);

  const [familyFilter, setFamilyFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showUnassessed, setShowUnassessed] = useState(false);

  const [activeTopicId, setActiveTopicId] = useState('T028');
  const [lessonCards, setLessonCards] = useState([]);
  const [lessonLoading, setLessonLoading] = useState(false);
  const [lessonAckedTopics, setLessonAckedTopics] = useState(() => new Set());
  const [activeCardIdx, setActiveCardIdx] = useState(0);

  const [activeSession, setActiveSession] = useState(null);
  const [sessionConflict, setSessionConflict] = useState(null);
  const [startingSession, setStartingSession] = useState(false);
  const [sessionDraft, setSessionDraft] = useState({ answers: {}, confidence: {}, flags: [] });

  const draftKey = useMemo(() => getDraftStorageKey(user?.id), [user?.id]);

  const loadDraftForSession = useCallback(
    (sessionId) => {
      try {
        const raw = sessionStorage.getItem(draftKey);
        if (!raw) return { answers: {}, confidence: {}, flags: [] };
        const parsed = JSON.parse(raw);
        if (parsed?.session === sessionId) {
          return {
            answers: parsed.answers || {},
            confidence: parsed.confidence || {},
            flags: Array.isArray(parsed.flags) ? parsed.flags : [],
          };
        }
      } catch {
        // Ignore storage read errors
      }
      return { answers: {}, confidence: {}, flags: [] };
    },
    [draftKey]
  );

  const saveDraft = useCallback(
    (draft) => {
      try {
        sessionStorage.setItem(draftKey, JSON.stringify(draft));
      } catch {
        // Ignore storage write errors
      }
    },
    [draftKey]
  );

  const clearDraft = useCallback(() => {
    try {
      sessionStorage.removeItem(draftKey);
    } catch {
      // Ignore storage clear errors
    }
  }, [draftKey]);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    setIsDataPackMissing(false);
    try {
      const [cat, prog, hist, cards, flags] = await Promise.all([
        grammarLabV2Client.catalog(),
        grammarLabV2Client.progress(),
        grammarLabV2Client.history(),
        grammarLabV2Client.cards(cardsOffset),
        grammarLabV2Client.flagged(),
      ]);
      setCatalogData(cat);
      setProgressData(prog);
      setLessonAckedTopics(new Set(prog.acknowledged || []));
      setHistoryRows(Array.isArray(hist) ? hist : []);
      setMistakeCards(Array.isArray(cards) ? cards : []);
      setFlaggedRows(Array.isArray(flags) ? flags : []);
      if (cat?.topics?.length) {
        const firstActive = cat.topics.find((t) => t.active);
        setActiveTopicId((prev) =>
          cat.topics.some((t) => t.id === prev && t.active) ? prev : firstActive?.id || prev
        );
      }
    } catch (err) {
      setIsDataPackMissing(isUnavailableDataPackError(err));
      setLoadError(formatV2Error(err));
    } finally {
      setLoading(false);
    }
  }, [cardsOffset]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const lessonRequest = useRef(0);
  const loadLesson = useCallback(
    async (topicId) => {
      if (!topicId) return;
      const request = ++lessonRequest.current;
      setLessonLoading(true);
      setLessonCards([]);
      setActiveCardIdx(0);
      try {
        const cards = await grammarLabV2Client.lesson(topicId);
        if (request !== lessonRequest.current) return;
        setLessonCards(Array.isArray(cards) ? cards : []);
      } catch (err) {
        onNotify?.(formatV2Error(err), 'error');
      } finally {
        if (request === lessonRequest.current) setLessonLoading(false);
      }
    },
    [onNotify]
  );

  const topicMap = useMemo(() => {
    const map = new Map();
    for (const t of catalogData?.topics || []) map.set(t.id, t);
    return map;
  }, [catalogData]);

  const progressTopicMap = useMemo(() => {
    const map = new Map();
    for (const t of progressData?.topics || []) map.set(t.id, t);
    return map;
  }, [progressData]);

  const openTopic = useCallback(
    (topicId) => {
      const meta = topicMap.get(topicId);
      if (meta && !meta.active) {
        onNotify?.(`${meta.title} (${meta.id}) is an unassessed ${meta.disposition} resource.`, 'warning');
        return;
      }
      setActiveTopicId(topicId);
      setViewMode('topic-dashboard');
      loadLesson(topicId);
    },
    [topicMap, loadLesson, onNotify]
  );

  const handleAckLesson = async (topicId) => {
    try {
      await grammarLabV2Client.ack(topicId);
      setLessonAckedTopics((prev) => new Set(prev).add(topicId));
      onNotify?.('Lesson acknowledged. Quick Check is now ready.', 'success');
    } catch (err) {
      onNotify?.(formatV2Error(err), 'error');
    }
  };

  const handleStartSession = async (mode, target = '') => {
    setStartingSession(true);
    setSessionConflict(null);
    try {
      const res = await grammarLabV2Client.start(mode, target);
      if (res.mode !== mode || (target && res.target !== target)) {
        setSessionConflict({
          requested: { mode, target },
          existing: res,
        });
        return;
      }
      setSessionDraft(loadDraftForSession(res.session));
      setActiveSession(res);
      setProgressData((prev) => ({
        ...prev,
        pending: { mode, target, expires: res.expires },
      }));
    } catch (err) {
      onNotify?.(formatV2Error(err), 'error');
    } finally {
      setStartingSession(false);
    }
  };

  const resumeConflictingSession = () => {
    if (!sessionConflict?.existing) return;
    const existing = sessionConflict.existing;
    setSessionDraft(loadDraftForSession(existing.session));
    setActiveSession(existing);
    setSessionConflict(null);
  };

  const handleSubmitSession = async (sessionId, answers, options) => {
    const res = await grammarLabV2Client.submit(sessionId, answers, options);
    clearDraft();
    await refreshAll();
    return res;
  };

  const handleUnflag = async (rid) => {
    try {
      await grammarLabV2Client.unflag(rid);
      setFlaggedRows((prev) => prev.filter((r) => r.rid !== rid));
      onNotify?.('Removed review flag.', 'success');
    } catch (err) {
      onNotify?.(formatV2Error(err), 'error');
    }
  };

  const handleLoadCardsPage = async (nextOffset) => {
    const safeOffset = Math.max(0, nextOffset);
    setCardsOffset(safeOffset);
    try {
      const rows = await grammarLabV2Client.cards(safeOffset);
      setMistakeCards(Array.isArray(rows) ? rows : []);
    } catch (err) {
      onNotify?.(formatV2Error(err), 'error');
    }
  };

  const activeTopics = useMemo(
    () => (catalogData?.topics || []).filter((t) => t.active),
    [catalogData]
  );
  const unassessedTopics = useMemo(
    () => (catalogData?.topics || []).filter((t) => !t.active),
    [catalogData]
  );
  const families = useMemo(
    () =>
      ['ALL', ...new Set(activeTopics.map((t) => t.family))].sort((a, b) =>
        a === 'ALL' ? -1 : a.localeCompare(b)
      ),
    [activeTopics]
  );

  const filteredActiveTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeTopics.filter((t) => {
      if (familyFilter !== 'ALL' && t.family !== familyFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q) ||
        t.family.toLowerCase().includes(q)
      );
    });
  }, [activeTopics, familyFilter, searchQuery]);

  const activeTopicMeta = topicMap.get(activeTopicId);
  const activeTopicProgress = progressTopicMap.get(activeTopicId);
  const currentLessonCard = lessonCards[activeCardIdx] || lessonCards[0];

  const totalAnswered = progressData?.activity?.questions ?? 0;
  const totalSessions = progressData?.activity?.sessions ?? 0;
  const dueReviews = progressData?.review || [];
  const masteredSkills = Object.values(progressData?.skills || {}).filter((s) => s.mastered).length;
  const totalSkills = Object.keys(progressData?.skills || {}).length;

  const animAnswered = useCountUp(totalAnswered);
  const animMastered = useCountUp(masteredSkills);
  const animDue = useCountUp(dueReviews.length);

  if (loading && !catalogData) {
    return (
      <div className="auth-form" aria-busy="true" aria-label="Loading Curriculum Studio">
        <div className="metric-strip">
          {[1, 2, 3, 4].map((idx) => (
            <div className="metric-cell" key={idx}>
              <span className="skeleton skeleton--text" style={{ width: '65%' }} />
              <span className="skeleton skeleton--title" style={{ width: '40%' }} />
            </div>
          ))}
        </div>
        <div className="topic-grid">
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div className="topic-card" key={idx}>
              <span className="skeleton skeleton--text" style={{ width: '40%' }} />
              <span className="skeleton skeleton--title" style={{ width: '80%' }} />
              <span className="skeleton skeleton--bar" style={{ width: '100%' }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <section className="surface-panel panel-reveal" role="alert">
        <h2>
          {isDataPackMissing
            ? 'Curriculum Studio data pack not installed locally'
            : 'Curriculum Studio unavailable'}
        </h2>
        <p>
          {isDataPackMissing
            ? 'This workspace clone does not include the private Linguafy_R30_Handover/allocation/sql pack yet. Quick drills remain available while Curriculum Studio staging is unconfigured.'
            : loadError}
        </p>
        <div className="page-header__actions">
          <button type="button" className="btn btn--primary" onClick={refreshAll}>
            <RefreshCw size={15} aria-hidden="true" />
            <span>Retry</span>
          </button>
          {onSwitchToQuickDrills && (
            <button type="button" className="btn btn--clear" onClick={onSwitchToQuickDrills}>
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Return to Quick drills</span>
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <div className="auth-form">
      <nav className="v2-subnav" aria-label="Curriculum studio sections">
        {SUBNAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive =
            viewMode === item.id || (viewMode === 'topic-dashboard' && item.id === 'dashboard');
          return (
            <button
              key={item.id}
              type="button"
              className={`v2-subnav__btn${isActive ? ' is-active' : ''}`}
              aria-pressed={isActive}
              onClick={() => setViewMode(item.id)}
            >
              <Icon size={16} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="v2-banner v2-banner--info" role="status">
        <span>
          Baseline {catalogData?.status?.baseline || 'R30'} draft pilot (
          {catalogData?.status?.runtimeMode || 'local'}). Server-authoritative grading across 11
          question formats.
        </span>
        <button
          type="button"
          className="btn btn--clear"
          onClick={refreshAll}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          <span>{loading ? 'Syncing...' : 'Sync state'}</span>
        </button>
      </div>

      {!activeSession && !sessionConflict && progressData?.pending?.expires > Date.now() && (
        <div className="v2-banner v2-banner--success">
          <span>
            You have an open {progressData.pending.mode} session
            {progressData.pending.target ? ` (${progressData.pending.target})` : ''}.
          </span>
          <button
            type="button"
            className="btn btn--primary"
            disabled={startingSession}
            onClick={() =>
              handleStartSession(progressData.pending.mode, progressData.pending.target)
            }
          >
            <Play size={14} aria-hidden="true" />
            <span>Resume session</span>
          </button>
        </div>
      )}

      {sessionConflict && (
        <div className="v2-banner" role="alert">
          <div>
            <strong>Active session conflict</strong>
            <p>
              You requested {sessionConflict.requested.mode}
              {sessionConflict.requested.target ? ` (${sessionConflict.requested.target})` : ''},
              but {sessionConflict.existing.mode}
              {sessionConflict.existing.target ? ` (${sessionConflict.existing.target})` : ''} is
              still open.
            </p>
          </div>
          <div className="page-header__actions">
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setSessionConflict(null)}
            >
              <span>Dismiss</span>
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={resumeConflictingSession}
            >
              <span>Resume active session</span>
            </button>
          </div>
        </div>
      )}

      {viewMode === 'dashboard' && (
        <div className="auth-form panel-reveal">
          <section className="metric-strip" aria-label="Curriculum studio metrics">
            <div className="metric-cell">
              <span className="metric-cell__label">Server answers</span>
              <span className="metric-cell__value">{animAnswered}</span>
              <span className="metric-cell__label">{totalSessions} completed sessions</span>
            </div>
            <div className="metric-cell">
              <span className="metric-cell__label">Mastered skills</span>
              <span className="metric-cell__value">{animMastered}</span>
              <span className="metric-cell__label">{totalSkills} attempted scopes</span>
            </div>
            <div className="metric-cell">
              <span className="metric-cell__label">Due spaced reviews</span>
              <span className="metric-cell__value">{animDue}</span>
              <span className="metric-cell__label">3-day unseen item gate</span>
            </div>
            <div className="metric-cell">
              <span className="metric-cell__label">Grammar pilot band</span>
              <span className="metric-cell__value">
                {progressData?.estimate?.provisional || 'Unplaced'}
              </span>
              <span className="metric-cell__label">Independent of CPV level</span>
            </div>
          </section>

          <section className="surface-panel" aria-label="Recommended next topics">
            <h2>Recommended next topics</h2>
            {(progressData?.recommendations || []).length ? (
              <div className="topic-grid">
                {progressData.recommendations.map((rec, idx) => {
                  const meta = topicMap.get(rec.id);
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      className="topic-card topic-card--weak stagger-item"
                      data-status="weak"
                      style={{ '--stagger-i': idx }}
                      onClick={() => openTopic(rec.id)}
                    >
                      <div className="topic-card__head">
                        <span className="topic-card__title">{rec.title}</span>
                        <span className="placement-stat is-over num">{rec.errors} misses</span>
                      </div>
                      <div className="topic-card__meta">
                        <span>{rec.id}</span>
                        <span>{meta?.family || 'Grammar'}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="surface-well">
                <p>
                  No weak-topic recommendations yet. Select any topic below or take the Grammar
                  Placement Pilot.
                </p>
              </div>
            )}
          </section>

          <section className="surface-panel" aria-label="Assessed grammar topics">
            <div className="ruled-row">
              <div>
                <h2>Assessed grammar topics ({filteredActiveTopics.length})</h2>
                <p>
                  {catalogData?.counts?.activeTopics || 0} active topics across 17 grammar families.
                </p>
              </div>
            </div>

            <div className="criteria-grid">
              <div className="form-field">
                <label htmlFor="v2-topic-search">Search topic or ID</label>
                <input
                  id="v2-topic-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search e.g. T028 or Conditionals"
                />
              </div>

              <div className="form-field">
                <label htmlFor="v2-family-filter">Grammar family</label>
                <select
                  id="v2-family-filter"
                  value={familyFilter}
                  onChange={(e) => setFamilyFilter(e.target.value)}
                >
                  {families.map((fam) => (
                    <option key={fam} value={fam}>
                      {fam === 'ALL' ? 'All 17 families' : fam}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filteredActiveTopics.length === 0 ? (
              <div className="empty-state">
                <h3>No matching topics</h3>
                <p>Clear your search query or switch back to all 17 families.</p>
                <button
                  type="button"
                  className="btn btn--clear"
                  onClick={() => {
                    setSearchQuery('');
                    setFamilyFilter('ALL');
                  }}
                >
                  <span>Reset filters</span>
                </button>
              </div>
            ) : (
              <div className="topic-grid">
                {filteredActiveTopics.map((topic, idx) => {
                  const prog = progressTopicMap.get(topic.id);
                  const passed = prog?.passed ?? 0;
                  const poolTotal = Math.max(1, topic.pools.length);
                  const progressRatio = Math.min(1, Math.max(0, passed / poolTotal));
                  const statusAttr = prog?.mastered
                    ? 'mastered'
                    : prog?.mini
                    ? 'unlocked'
                    : 'locked';

                  return (
                    <button
                      key={topic.id}
                      type="button"
                      className={`topic-card stagger-item${
                        prog?.mastered ? ' topic-card--mastered' : ''
                      }`}
                      data-status={statusAttr}
                      style={{ '--stagger-i': idx }}
                      onClick={() => openTopic(topic.id)}
                    >
                      <div className="topic-card__head">
                        <span className="topic-card__title">{topic.title}</span>
                        <span className="placement-stat num">{topic.id}</span>
                      </div>

                      <div className="topic-card__meter" aria-hidden="true">
                        <div
                          className="topic-card__fill"
                          style={{ '--progress': progressRatio }}
                        />
                      </div>

                      <div className="topic-card__meta">
                        <span>{topic.family}</span>
                        <span>
                          {prog?.mastered
                            ? 'Mastered'
                            : prog?.mini
                            ? `${passed}/${topic.pools.length} pools`
                            : 'Lesson first'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {unassessedTopics.length > 0 && (
            <section className="surface-panel" aria-label="Unassessed resources">
              <div className="ruled-row">
                <div>
                  <h3>Unassessed resources and aliases ({unassessedTopics.length})</h3>
                  <p>Separated from assessed progression. Open any linked assessed topic instead.</p>
                </div>
                <button
                  type="button"
                  className="btn btn--clear"
                  onClick={() => setShowUnassessed((v) => !v)}
                >
                  <span>{showUnassessed ? 'Hide list' : 'Show list'}</span>
                </button>
              </div>

              {showUnassessed && (
                <ul className="ruled-list">
                  {unassessedTopics.map((u) => (
                    <li key={u.id} className="diff-row">
                      <div className="ruled-row">
                        <strong>
                          {u.id}: {u.title}
                        </strong>
                        <span className="placement-stat">{u.disposition}</span>
                      </div>
                      {u.reason && <p>{u.reason}</p>}
                      {u.linkedTopics?.length > 0 && (
                        <div className="pool-grid">
                          {u.linkedTopics.map((tid) => {
                            const target = topicMap.get(tid);
                            return target?.active ? (
                              <button
                                key={tid}
                                type="button"
                                className="pool-btn is-available"
                                onClick={() => openTopic(tid)}
                              >
                                {tid}: {target.title}
                              </button>
                            ) : (
                              <span key={tid} className="placement-stat">
                                {tid}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      )}

      {viewMode === 'topic-dashboard' && activeTopicMeta && (
        <div className="auth-form panel-reveal">
          <div className="surface-panel">
            <div className="ruled-row">
              <div className="page-header__actions">
                <button
                  type="button"
                  className="btn btn--clear"
                  onClick={() => setViewMode('dashboard')}
                >
                  <ArrowLeft size={15} aria-hidden="true" />
                  <span>All topics</span>
                </button>
                <div>
                  <h2>{activeTopicMeta.title}</h2>
                  <p>
                    {activeTopicMeta.id} in {activeTopicMeta.family}
                  </p>
                </div>
              </div>

              <div className="page-header__actions">
                <span className="placement-stat num">
                  Pools passed: {activeTopicProgress?.passed ?? 0} / {activeTopicMeta.pools.length}
                </span>
                <span className="placement-stat">
                  {activeTopicProgress?.mini ? 'Quick Check passed' : 'Quick Check required'}
                </span>
              </div>
            </div>
          </div>

          <div className="writing-workbench">
            <section className="surface-panel" aria-label="Concept lesson">
              <div className="ruled-row">
                <h3>Concept lesson ({lessonCards.length} stages)</h3>
                {lessonCards.length > 0 && currentLessonCard && (
                  <span className="placement-stat">
                    {currentLessonCard.skill} ({currentLessonCard.band})
                  </span>
                )}
              </div>

              {lessonLoading ? (
                <div className="auth-form" aria-busy="true">
                  <span className="skeleton skeleton--text" style={{ width: '40%' }} />
                  <span className="skeleton skeleton--title" style={{ width: '100%' }} />
                  <span className="skeleton skeleton--text" style={{ width: '85%' }} />
                </div>
              ) : lessonCards.length === 0 ? (
                <p>No lesson stage cards returned for this topic.</p>
              ) : (
                <div className="lesson-stack">
                  <div className="lesson-stage">
                    <span className="form-label num">
                      Stage {activeCardIdx + 1} of {lessonCards.length}
                    </span>
                    <p style={{ whiteSpace: 'pre-line' }}>{currentLessonCard?.card}</p>
                    {currentLessonCard?.supplement && (
                      <div className="surface-well">
                        <strong>Note:</strong> {currentLessonCard.supplement}
                      </div>
                    )}
                  </div>

                  <div className="lesson-stage">
                    <div className="ruled-row">
                      <div className="page-header__actions">
                        <button
                          type="button"
                          className="btn btn--clear"
                          disabled={activeCardIdx === 0}
                          onClick={() => setActiveCardIdx((i) => Math.max(0, i - 1))}
                        >
                          <ArrowLeft size={14} aria-hidden="true" />
                          <span>Previous</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn--clear"
                          disabled={activeCardIdx >= lessonCards.length - 1}
                          onClick={() =>
                            setActiveCardIdx((i) => Math.min(lessonCards.length - 1, i + 1))
                          }
                        >
                          <span>Next</span>
                          <ArrowRight size={14} aria-hidden="true" />
                        </button>
                      </div>

                      <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() => handleAckLesson(activeTopicId)}
                      >
                        <CheckCircle2 size={15} aria-hidden="true" />
                        <span>
                          {lessonAckedTopics.has(activeTopicId) || activeTopicProgress?.mini
                            ? 'Lesson acknowledged'
                            : 'Acknowledge lesson'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>

            <section className="surface-panel" aria-label="Quick check and exercise pools">
              <h3>1. Concept Quick Check (5 items)</h3>
              <p>
                Acknowledge the concept lesson first. Passing (at least 2 of 5) opens sequential
                exercise pools.
              </p>
              <button
                type="button"
                className="btn btn--primary btn--full"
                disabled={startingSession}
                onClick={() => handleStartSession('mini', activeTopicId)}
              >
                <span>
                  {startingSession
                    ? 'Starting...'
                    : activeTopicProgress?.mini
                    ? 'Retake Quick Check'
                    : 'Start Quick Check'}
                </span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>

              <h3>2. Sequential exercise pools ({activeTopicMeta.pools.length})</h3>
              <p>Each pool delivers 10 items. Scoring 7 or higher opens the next pool.</p>

              <div className="pool-grid">
                {activeTopicMeta.pools.map((pool, idx) => {
                  const nextPool = activeTopicProgress?.next;
                  const isUnlocked =
                    activeTopicProgress?.mini &&
                    (!pool.prev || idx < (activeTopicProgress?.passed || 0) || nextPool === pool.id);
                  const isPassed = idx < (activeTopicProgress?.passed || 0);
                  const stateAttr = isPassed ? 'passed' : isUnlocked ? 'available' : 'locked';

                  return (
                    <button
                      key={pool.id}
                      type="button"
                      className={`pool-btn pool-btn--${stateAttr}`}
                      data-state={stateAttr}
                      disabled={startingSession || !isUnlocked}
                      onClick={() => handleStartSession('exercise', pool.id)}
                    >
                      {!isUnlocked && <Lock size={13} aria-hidden="true" />}
                      {isPassed && <CheckCircle2 size={13} aria-hidden="true" />}
                      <span>{pool.id}</span>
                    </button>
                  );
                })}
              </div>

              {activeTopicMeta.prereqs?.length > 0 && (
                <div className="surface-well">
                  <strong>Advisory prerequisite topics</strong>
                  <div className="pool-grid">
                    {activeTopicMeta.prereqs.map((pid) => (
                      <button
                        key={pid}
                        type="button"
                        className="pool-btn is-available"
                        onClick={() => openTopic(pid)}
                      >
                        {pid}: {topicMap.get(pid)?.title || pid}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {viewMode === 'mixer' && (
        <section className="surface-panel panel-reveal" aria-label="Weak spots mixer">
          <h2>Weak Spots Mixer</h2>
          <p>
            Builds a 10-item mixed session across up to 3 weak topics from your server history,
            prioritizing unseen items in open pools.
          </p>
          {(progressData?.recommendations || []).length ? (
            <ul className="ruled-list">
              {progressData.recommendations.slice(0, 3).map((r) => (
                <li className="ruled-row" key={r.id}>
                  <span>
                    <strong>{r.id}:</strong> {r.title}
                  </span>
                  <span className="placement-stat is-over num">{r.errors} misses</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="surface-well">
              <p>
                Complete a Quick Check or exercise pool with at least one error before starting a
                Weak Spots Mixer.
              </p>
            </div>
          )}
          <div className="page-header__actions">
            <button
              type="button"
              className="btn btn--primary"
              disabled={startingSession}
              onClick={() => handleStartSession('mixer', '')}
            >
              <Shuffle size={15} aria-hidden="true" />
              <span>{startingSession ? 'Starting mixer...' : 'Start 10-item mixer'}</span>
            </button>
          </div>
        </section>
      )}

      {viewMode === 'review' && (
        <div className="auth-form panel-reveal">
          <section className="surface-panel" aria-label="Due skill reviews">
            <h2>Due skill reviews ({dueReviews.length})</h2>
            <p>
              A skill becomes review-due 3 days after qualifying exercise accuracy (80% or higher over
              10 attempts across 2 or more days), using an unseen equivalent item only.
            </p>
            {dueReviews.length === 0 ? (
              <div className="surface-well">
                <p>No spaced reviews are currently due.</p>
              </div>
            ) : (
              <ul className="ruled-list">
                {dueReviews.map((scopeKey) => (
                  <li className="ruled-row" key={scopeKey}>
                    <strong>{scopeKey}</strong>
                    <button
                      type="button"
                      className="btn btn--primary"
                      disabled={startingSession}
                      onClick={() => handleStartSession('review', scopeKey)}
                    >
                      <span>Start review</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="surface-panel" aria-label="Flagged questions">
            <h2>Flagged questions ({flaggedRows.length})</h2>
            {flaggedRows.length === 0 ? (
              <div className="surface-well">
                <p>No flagged items. You can flag questions during non-reserved practice sessions.</p>
              </div>
            ) : (
              <ul className="ruled-list">
                {flaggedRows.map((row) => (
                  <li className="suggestion-row" key={row.rid}>
                    <div>
                      <span className="placement-stat">
                        {row.format} ({row.rid})
                      </span>
                      <p>{row.prompt}</p>
                    </div>
                    <button
                      type="button"
                      className="btn btn--clear"
                      onClick={() => handleUnflag(row.rid)}
                    >
                      <Flag size={14} aria-hidden="true" />
                      <span>Unflag</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {viewMode === 'cards' && (
        <section className="surface-panel panel-reveal" aria-label="Mistake cards">
          <div className="ruled-row">
            <div>
              <h2>Mistake cards</h2>
              <p>
                Generated strictly from submitted incorrect answers in practice, mini-check, mixer,
                and review modes.
              </p>
            </div>
            <div className="page-header__actions">
              <button
                type="button"
                className="btn btn--clear"
                disabled={cardsOffset === 0}
                onClick={() => handleLoadCardsPage(cardsOffset - 50)}
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>Prev 50</span>
              </button>
              <button
                type="button"
                className="btn btn--clear"
                disabled={mistakeCards.length < 50}
                onClick={() => handleLoadCardsPage(cardsOffset + 50)}
              >
                <span>Next 50</span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </div>
          </div>

          {mistakeCards.length === 0 ? (
            <div className="surface-well">
              <p>No mistake cards recorded yet.</p>
            </div>
          ) : (
            <ul className="ruled-list">
              {mistakeCards.map((card, idx) => (
                <li
                  key={card.rid}
                  className="diff-row stagger-item"
                  style={{ '--stagger-i': idx }}
                >
                  <div className="ruled-row">
                    <strong>
                      {card.topic} | {card.skill} | {card.band} | {card.format}
                    </strong>
                    <span className="placement-stat is-over num">
                      {card.misses} miss{card.misses === 1 ? '' : 'es'}
                    </span>
                  </div>
                  <p>{card.prompt}</p>
                  <div className="surface-well">
                    <strong>Your answer:</strong>{' '}
                    <span>{describeAnswerObject(card.content, card.answer)}</span>
                  </div>
                  <p>{card.explanation}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {viewMode === 'progress' && (
        <div className="auth-form panel-reveal">
          <section className="surface-panel" aria-label="CEFR level checks">
            <h2>CEFR level eligibility (80% topics mastered per band)</h2>
            <div className="criteria-grid">
              {(progressData?.levels || []).map((lvl) => (
                <div key={lvl.band} className="surface-well">
                  <div className="ruled-row">
                    <strong>{lvl.band}</strong>
                    <span className="placement-stat">
                      {lvl.passed ? 'Passed' : lvl.eligible ? 'Eligible' : 'Locked'}
                    </span>
                  </div>
                  <p className="num">
                    {lvl.done} / {lvl.topics} topics
                  </p>
                  {lvl.eligible && !lvl.passed && (
                    <button
                      type="button"
                      className="btn btn--primary"
                      disabled={startingSession}
                      onClick={() => handleStartSession('level', lvl.band)}
                    >
                      <span>Start level test</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="surface-panel" aria-label="IELTS integrated applications">
            <h2>IELTS integrated applications (B1 and above)</h2>
            {(progressData?.ielts || []).length === 0 ? (
              <div className="surface-well">
                <p>
                  Reach B1 in the Grammar Placement Pilot or pass the B1 Level Test to open IELTS
                  grammar applications.
                </p>
              </div>
            ) : (
              <ul className="ruled-list">
                {progressData.ielts.map((item) => (
                  <li key={item.id} className="diff-row">
                    <strong>
                      {item.task} ({item.id})
                    </strong>
                    <p>{item.objective}</p>
                    <p>"{item.example}"</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="surface-panel" aria-label="Study roadmap">
            <h2>Study roadmap ({(progressData?.roadmap || []).length} remaining topics)</h2>
            <div className="pool-grid">
              {(progressData?.roadmap || []).slice(0, 24).map((tid) => (
                <button
                  key={tid}
                  type="button"
                  className="pool-btn is-available"
                  onClick={() => openTopic(tid)}
                >
                  {tid}: {topicMap.get(tid)?.title || tid}
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {viewMode === 'placement' && (
        <section className="surface-panel panel-reveal" aria-label="Grammar placement pilot">
          <h2>Grammar Placement Pilot</h2>
          <div className="v2-banner v2-banner--info">
            <span>
              Delivers 36 grammar items (6 per CEFR band A1 to C2). Separate from Linguafy's
              30-question CPV diagnostic and does not overwrite your general profile level.
            </span>
          </div>
          {progressData?.estimate && (
            <div className="surface-well">
              <p>
                Latest provisional grammar band:{' '}
                <strong>{progressData.estimate.provisional || 'Below A1'}</strong>
              </p>
              <p className="num">
                Band totals:{' '}
                {(progressData.estimate.totals || [])
                  .map((n, i) => `${['A1', 'A2', 'B1', 'B2', 'C1', 'C2'][i]}: ${n}/6`)
                  .join(', ')}
              </p>
            </div>
          )}
          <div className="page-header__actions">
            <button
              type="button"
              className="btn btn--primary"
              disabled={startingSession}
              onClick={() => handleStartSession('placement', '')}
            >
              <Compass size={15} aria-hidden="true" />
              <span>{startingSession ? 'Starting pilot...' : 'Start 36-item grammar pilot'}</span>
            </button>
          </div>
        </section>
      )}

      {viewMode === 'history' && (
        <section className="surface-panel panel-reveal" aria-label="Completed session history">
          <h2>Completed session history</h2>
          {historyRows.length === 0 ? (
            <div className="surface-well">
              <p>No completed Curriculum Studio sessions yet.</p>
            </div>
          ) : (
            <ul className="ruled-list">
              {historyRows.map((row) => (
                <li key={row.id} className="ruled-row">
                  <div>
                    <strong>{row.mode}</strong>
                    {row.target && <span> ({row.target})</span>}
                    <p>
                      {row.finished
                        ? new Date(Number(row.finished)).toLocaleString()
                        : 'Pending timestamp'}
                    </p>
                  </div>
                  <strong className="placement-stat num">
                    {row.result?.estimate
                      ? `Provisional: ${row.result.estimate.provisional || 'Below A1'}`
                      : `Score: ${row.result?.score ?? 0}${
                          row.result?.pass === true
                            ? ' (Passed)'
                            : row.result?.pass === false
                            ? ' (Practice)'
                            : ''
                        }`}
                  </strong>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {activeSession && (
        <GrammarLabSessionModal
          activeSession={activeSession}
          initialAnswers={sessionDraft.answers}
          initialConfidence={sessionDraft.confidence}
          initialFlags={sessionDraft.flags}
          onDraftChange={saveDraft}
          onSubmitSession={handleSubmitSession}
          onClose={() => setActiveSession(null)}
          onRestartRequested={() => {
            const { mode, target } = activeSession;
            setActiveSession(null);
            clearDraft();
            handleStartSession(mode, target);
          }}
        />
      )}
    </div>
  );
}
