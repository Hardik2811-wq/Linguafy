import React, { useRef, useState, useEffect, useMemo, useCallback } from 'react';
import {
  grammarLabV2Client,
  formatV2Error
} from './grammarLabV2Client.js';
import GrammarLabSessionModal from './GrammarLabSessionModal.jsx';

function describeAnswerObject(content, obj) {
  if (!obj || typeof obj !== 'object' || !content) return '';
  if (obj.option_id && Array.isArray(content.options)) {
    return content.options.find((o) => o.id === obj.option_id)?.text || obj.option_id;
  }
  if (Array.isArray(obj.option_ids) && Array.isArray(content.options)) {
    const byId = new Map(content.options.map((o) => [o.id, o.text]));
    return obj.option_ids.map((id) => byId.get(id) || id).join(' | ');
  }
  if (Array.isArray(obj.pairs) && content.left_items && content.right_items) {
    const leftMap = new Map(content.left_items.map((x) => [x.id, x.text]));
    const rightMap = new Map(content.right_items.map((x) => [x.id, x.text]));
    return obj.pairs.map((p) => `${leftMap.get(p.left_id) || p.left_id} → ${rightMap.get(p.right_id) || p.right_id}`).join('; ');
  }
  if (Array.isArray(obj.replacements) && Array.isArray(content.segments)) {
    const segMap = new Map(content.segments.map((s) => [s.id, s]));
    return obj.replacements.map((r) => {
      const seg = segMap.get(r.segment_id);
      const opt = seg?.options?.find((o) => o.id === r.option_id);
      return opt?.text || r.option_id;
    }).join(' | ');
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

export default function GrammarLabV2({ notify, user, setView }) {
  const [viewMode, setViewMode] = useState('dashboard'); // dashboard | topic-dashboard | mixer | progress | review | cards | placement | history
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [catalogData, setCatalogData] = useState(null);
  const [progressData, setProgressData] = useState(null);
  const [historyRows, setHistoryRows] = useState([]);
  const [mistakeCards, setMistakeCards] = useState([]);
  const [cardsOffset, setCardsOffset] = useState(0);
  const [flaggedRows, setFlaggedRows] = useState([]);

  const [familyFilter, setFamilyFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showUnassessed, setShowUnassessed] = useState(false);

  // Topic studio state
  const [activeTopicId, setActiveTopicId] = useState('T028');
  const [lessonCards, setLessonCards] = useState([]);
  const [lessonLoading, setLessonLoading] = useState(false);
  const [lessonAckedTopics, setLessonAckedTopics] = useState(() => new Set());
  const [activeCardIdx, setActiveCardIdx] = useState(0);

  // Active session & conflict handling
  const [activeSession, setActiveSession] = useState(null);
  const [sessionConflict, setSessionConflict] = useState(null); // { requested: {mode, target}, existing: sessionPayload }
  const [startingSession, setStartingSession] = useState(false);
  const [sessionDraft, setSessionDraft] = useState({ answers: {}, confidence: {}, flags: [] });

  const draftKey = useMemo(() => getDraftStorageKey(user?.id), [user?.id]);

  const loadDraftForSession = useCallback((sessionId) => {
    try {
      const raw = sessionStorage.getItem(draftKey);
      if (!raw) return { answers: {}, confidence: {}, flags: [] };
      const parsed = JSON.parse(raw);
      if (parsed?.session === sessionId) {
        return {
          answers: parsed.answers || {},
          confidence: parsed.confidence || {},
          flags: Array.isArray(parsed.flags) ? parsed.flags : []
        };
      }
    } catch {}
    return { answers: {}, confidence: {}, flags: [] };
  }, [draftKey]);

  const saveDraft = useCallback((draft) => {
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(draft));
    } catch {}
  }, [draftKey]);

  const clearDraft = useCallback(() => {
    try {
      sessionStorage.removeItem(draftKey);
    } catch {}
  }, [draftKey]);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [cat, prog, hist, cards, flags] = await Promise.all([
        grammarLabV2Client.catalog(),
        grammarLabV2Client.progress(),
        grammarLabV2Client.history(),
        grammarLabV2Client.cards(cardsOffset),
        grammarLabV2Client.flagged()
      ]);
      setCatalogData(cat);
      setProgressData(prog);
      setLessonAckedTopics(new Set(prog.acknowledged || []));
      setHistoryRows(Array.isArray(hist) ? hist : []);
      setMistakeCards(Array.isArray(cards) ? cards : []);
      setFlaggedRows(Array.isArray(flags) ? flags : []);
      if (cat?.topics?.length) {
        const firstActive = cat.topics.find((t) => t.active);
        setActiveTopicId((prev) => (cat.topics.some((t) => t.id === prev && t.active) ? prev : (firstActive?.id || prev)));
      }
    } catch (err) {
      setLoadError(formatV2Error(err));
    } finally {
      setLoading(false);
    }
  }, [cardsOffset]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const lessonRequest = useRef(0);
  const loadLesson = useCallback(async (topicId) => {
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
      notify?.(formatV2Error(err));
    } finally {
      if (request === lessonRequest.current) setLessonLoading(false);
    }
  }, [notify]);

  const topicMap = useMemo(() => {
    const m = new Map();
    for (const t of catalogData?.topics || []) m.set(t.id, t);
    return m;
  }, [catalogData]);

  const progressTopicMap = useMemo(() => {
    const m = new Map();
    for (const t of progressData?.topics || []) m.set(t.id, t);
    return m;
  }, [progressData]);

  const openTopic = useCallback((topicId) => {
    const meta = topicMap.get(topicId);
    if (meta && !meta.active) {
      notify?.(`${meta.title} (${meta.id}) is an unassessed ${meta.disposition} resource.`);
      return;
    }
    setActiveTopicId(topicId);
    setViewMode('topic-dashboard');
    loadLesson(topicId);
    window.scrollTo?.({ top: 0, behavior: 'smooth' });
  }, [topicMap, loadLesson, notify]);

  const handleAckLesson = async (topicId) => {
    try {
      await grammarLabV2Client.ack(topicId);
      setLessonAckedTopics((prev) => new Set(prev).add(topicId));
      notify?.('Lesson acknowledged. Quick Check unlocked.');
    } catch (err) {
      notify?.(formatV2Error(err));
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
          existing: res
        });
        return;
      }
      setSessionDraft(loadDraftForSession(res.session));
      setActiveSession(res);
      setProgressData(prev => ({ ...prev, pending: { mode, target, expires: res.expires } }));
    } catch (err) {
      notify?.(formatV2Error(err));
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
      notify?.('Removed review flag.');
    } catch (err) {
      notify?.(formatV2Error(err));
    }
  };

  const handleLoadCardsPage = async (nextOffset) => {
    const safeOffset = Math.max(0, nextOffset);
    setCardsOffset(safeOffset);
    try {
      const rows = await grammarLabV2Client.cards(safeOffset);
      setMistakeCards(Array.isArray(rows) ? rows : []);
    } catch (err) {
      notify?.(formatV2Error(err));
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
    () => ['ALL', ...new Set(activeTopics.map((t) => t.family))].sort((a, b) => (a === 'ALL' ? -1 : a.localeCompare(b))),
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

  const navItems = [
    { id: 'dashboard', icon: 'grid_view', label: 'Topics Dashboard' },
    { id: 'mixer', icon: 'shuffle', label: 'Weak Spots Mixer' },
    { id: 'review', icon: 'update', label: 'Spaced Review & Flags' },
    { id: 'cards', icon: 'style', label: 'Mistake Cards' },
    { id: 'progress', icon: 'trending_up', label: 'Progress & Levels' },
    { id: 'placement', icon: 'quiz', label: 'Grammar Placement Pilot' },
    { id: 'history', icon: 'history', label: 'Session History' }
  ];

  const totalAnswered = progressData?.activity?.questions ?? 0;
  const totalSessions = progressData?.activity?.sessions ?? 0;
  const dueReviews = progressData?.review || [];
  const masteredSkills = Object.values(progressData?.skills || {}).filter((s) => s.mastered).length;
  const totalSkills = Object.keys(progressData?.skills || {}).length;

  return (
    <div className="w-full min-h-screen font-body-md text-on-surface antialiased bg-surface">
      <div className="flex w-full min-h-screen">
        {/* LEFT SIDEBAR */}
        <aside className="fixed left-0 top-0 h-screen w-72 bg-surface-container-lowest shadow-[0_1px_8px_rgba(0,0,0,0.04)] z-40 flex flex-col justify-between overflow-y-auto">
          <div className="flex flex-col">
            <div className="px-space-lg pt-space-lg pb-space-md flex items-center gap-space-sm">
              <div className="w-9 h-9 rounded-xl bg-level-c2-subtle flex items-center justify-center text-level-c2 shadow-sm">
                <span className="material-symbols-outlined text-[22px]">mark_chat_unread</span>
              </div>
              <div className="flex flex-col">
                <span className="font-headline-sm text-headline-sm tracking-tight text-primary font-bold">Linguafy</span>
                <span className="font-label-pill text-label-pill uppercase text-amber-700 font-bold tracking-wider">
                  Grammar Lab · R30 Pilot
                </span>
              </div>
            </div>

            <nav className="flex flex-col px-space-md mt-space-sm gap-space-xs">
              {navItems.map((item) => {
                const active = viewMode === item.id || (viewMode === 'topic-dashboard' && item.id === 'dashboard');
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setViewMode(item.id)}
                    className={`flex items-center gap-space-sm px-space-md py-space-sm rounded-lg transition-all text-left w-full border-none cursor-pointer ${
                      active
                        ? 'bg-level-c2-subtle text-level-c2 font-semibold'
                        : 'bg-transparent text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
                    <span className="font-body-md text-body-md">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex flex-col p-space-md gap-space-sm">
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-950 space-y-1">
              <div className="font-bold uppercase tracking-wider text-[10px] text-amber-800">Draft Staging Status</div>
              <p className="leading-snug">
                Baseline: <strong>{catalogData?.status?.baseline || 'R30'}</strong> · Unapproved pilot bank.
              </p>
              <p className="text-[11px] text-amber-800">
                Runtime: {catalogData?.status?.runtimeMode || 'connecting…'}
              </p>
            </div>

            <div className="bg-surface-card rounded-xl p-space-sm shadow-sm border border-slate-100">
              <div className="flex items-center gap-space-sm">
                <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-on-primary text-[18px]">person</span>
                </div>
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="font-body-md text-body-sm font-bold text-on-surface truncate">
                    {user?.name || 'Learner'}
                  </span>
                  <span className="font-body-sm text-[11px] text-secondary truncate">
                    General level: {user?.level || '—'} · Pilot: {progressData?.estimate?.provisional || 'Unplaced'}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => (setView ? setView('overview') : notify?.('Returned to Overview'))}
              className="flex items-center justify-between px-space-md py-space-sm rounded-lg text-secondary hover:bg-surface-container-high hover:text-on-surface transition-all w-full text-left border-none bg-transparent cursor-pointer"
            >
              <span className="font-body-sm text-body-sm font-medium">Linguafy Home</span>
              <span className="material-symbols-outlined text-[16px]">open_in_new</span>
            </button>
          </div>
        </aside>

        {/* MAIN AREA */}
        <div className="pl-72 w-full min-h-screen bg-surface">
          <main className="w-full min-h-screen p-6 md:p-8 space-y-6">
            {/* Draft / Pilot Banner */}
            <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-amber-200 text-amber-950 font-bold uppercase">Private R30 Draft Pilot</span>
                <span>Server-authoritative grading across 11 formats. Answer keys stay on the server.</span>
              </div>
              <button
                type="button"
                onClick={refreshAll}
                disabled={loading}
                className="px-3 py-1 rounded-lg bg-white border border-amber-300 text-amber-950 font-semibold cursor-pointer"
              >
                {loading ? 'Syncing…' : 'Refresh Server State'}
              </button>
            </div>

            {!activeSession && !sessionConflict && progressData?.pending?.expires > Date.now() && (
              <button type="button" className="rounded-xl bg-primary text-white px-4 py-2" disabled={startingSession}
                onClick={() => handleStartSession(progressData.pending.mode, progressData.pending.target)}>
                Resume {progressData.pending.mode} session
              </button>
            )}
            {/* Active Session Conflict Banner */}
            {sessionConflict && (
              <div className="rounded-2xl bg-violet-50 border-2 border-violet-300 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-violet-950">Unexpired Active Session Detected</h3>
                  <p className="text-xs text-violet-900">
                    You requested <strong>{sessionConflict.requested.mode}</strong>
                    {sessionConflict.requested.target ? ` (${sessionConflict.requested.target})` : ''}, but you already have an open{' '}
                    <strong>{sessionConflict.existing.mode}</strong>
                    {sessionConflict.existing.target ? ` (${sessionConflict.existing.target})` : ''} session. Submit or wait for expiry before starting another.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSessionConflict(null)}
                    className="px-3 py-2 rounded-xl bg-white border border-violet-200 text-xs font-bold text-violet-900 cursor-pointer"
                  >
                    Dismiss
                  </button>
                  <button
                    type="button"
                    onClick={resumeConflictingSession}
                    className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold border-none cursor-pointer"
                  >
                    Resume Active Session
                  </button>
                </div>
              </div>
            )}

            {loadError ? (
              <div className="rounded-2xl bg-rose-50 border border-rose-200 p-6 space-y-3 text-rose-900">
                <h2 className="font-bold text-lg">Grammar Lab v2 Unavailable</h2>
                <p className="text-sm">{loadError}</p>
                <button
                  type="button"
                  onClick={refreshAll}
                  className="px-4 py-2 rounded-xl bg-rose-700 text-white text-xs font-bold border-none cursor-pointer"
                >
                  Retry Connection
                </button>
              </div>
            ) : loading && !catalogData ? (
              <div className="rounded-2xl bg-white p-8 border border-slate-200 text-sm text-slate-600">
                Loading R30 server catalog &amp; learner snapshot…
              </div>
            ) : (
              <>
                {/* DASHBOARD VIEW */}
                {viewMode === 'dashboard' && (
                  <div className="space-y-7">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div>
                        <h1 className="font-headline-md text-headline-md text-on-surface">
                          Grammar Lab Studio · {user?.name || 'Learner'}
                        </h1>
                        <p className="font-body-md text-body-md text-secondary mt-0.5">
                          {catalogData?.counts?.activeTopics || 0} assessed topics across 17 grammar families · {catalogData?.counts?.unassessedTopics || 0} unassessed resources kept separate.
                        </p>
                      </div>
                    </div>

                    {/* Top 4 Server-Derived Stat Cards */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      <div className="bg-surface-card rounded-2xl p-4 shadow-sm">
                        <span className="font-body-sm text-secondary font-medium">Server Answers</span>
                        <p className="font-headline-md text-2xl font-bold text-on-surface mt-1">{totalAnswered}</p>
                        <span className="text-[11px] text-secondary">{totalSessions} completed sessions</span>
                      </div>
                      <div className="bg-surface-card rounded-2xl p-4 shadow-sm">
                        <span className="font-body-sm text-secondary font-medium">Mastered Skills</span>
                        <p className="font-headline-md text-2xl font-bold text-on-surface mt-1">{masteredSkills}</p>
                        <span className="text-[11px] text-secondary">{totalSkills} attempted skill scopes</span>
                      </div>
                      <div className="bg-surface-card rounded-2xl p-4 shadow-sm">
                        <span className="font-body-sm text-secondary font-medium">Due Spaced Reviews</span>
                        <p className="font-headline-md text-2xl font-bold text-on-surface mt-1">{dueReviews.length}</p>
                        <span className="text-[11px] text-secondary">3-day unseen review gate</span>
                      </div>
                      <div className="bg-surface-card rounded-2xl p-4 shadow-sm">
                        <span className="font-body-sm text-secondary font-medium">Grammar Pilot Band</span>
                        <p className="font-headline-md text-2xl font-bold text-on-surface mt-1">
                          {progressData?.estimate?.provisional || 'Unplaced'}
                        </p>
                        <span className="text-[11px] text-secondary">Independent of CPV level</span>
                      </div>
                    </div>

                    {/* Recommended Weak Topics */}
                    <section className="space-y-3">
                      <h2 className="font-headline-sm text-headline-sm text-on-surface font-bold">
                        Recommended Next Topics
                      </h2>
                      {(progressData?.recommendations || []).length ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
                          {progressData.recommendations.map((rec) => {
                            const meta = topicMap.get(rec.id);
                            return (
                              <div
                                key={rec.id}
                                onClick={() => openTopic(rec.id)}
                                className="bg-surface-card rounded-2xl p-4 shadow-sm hover:shadow-md transition-all cursor-pointer border border-slate-100 flex flex-col justify-between"
                              >
                                <div className="space-y-2">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-violet-700">{rec.id}</span>
                                    <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[11px] font-bold">
                                      {rec.errors} misses
                                    </span>
                                  </div>
                                  <h3 className="font-bold text-sm text-on-surface">{rec.title}</h3>
                                  <p className="text-xs text-secondary">{meta?.family}</p>
                                </div>
                                <div className="mt-3 pt-2 border-t border-slate-100 text-xs font-semibold text-primary">
                                  Open Studio →
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="bg-surface-card rounded-2xl p-4 text-xs text-secondary border border-slate-100">
                          No weak-topic recommendations yet. Pick any topic below or take the Grammar Placement Pilot.
                        </div>
                      )}
                    </section>

                    {/* Active Topics Filter & Grid */}
                    <section className="space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h2 className="font-headline-sm text-headline-sm text-on-surface font-bold">
                            Assessed Grammar Topics ({filteredActiveTopics.length})
                          </h2>
                          <p className="text-xs text-secondary">
                            Stable R30 topic IDs with server-gated Mini Checks and sequential practice pools.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="search"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search topic or ID (e.g. T028)…"
                            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs w-56"
                          />
                          <select
                            value={familyFilter}
                            onChange={(e) => setFamilyFilter(e.target.value)}
                            aria-label="Filter by grammar family"
                            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                          >
                            {families.map((fam) => (
                              <option key={fam} value={fam}>{fam === 'ALL' ? 'All 17 Families' : fam}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                        {filteredActiveTopics.map((topic) => {
                          const prog = progressTopicMap.get(topic.id);
                          return (
                            <div
                              key={topic.id}
                              onClick={() => openTopic(topic.id)}
                              className="bg-surface-card rounded-2xl p-4 shadow-sm hover:shadow-md transition-all flex flex-col justify-between cursor-pointer border border-slate-100"
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2 mb-2">
                                  <span className="text-xs font-label-code font-bold text-slate-500">{topic.id}</span>
                                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                    prog?.mastered
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : prog?.mini
                                        ? 'bg-violet-100 text-violet-800'
                                        : 'bg-slate-100 text-slate-600'
                                  }`}>
                                    {prog?.mastered ? 'Mastered' : prog?.mini ? 'Unlocked' : 'Lesson First'}
                                  </span>
                                </div>
                                <h3 className="font-headline-sm text-sm font-bold text-on-surface">{topic.title}</h3>
                                <p className="text-xs text-secondary mt-1">{topic.family} · {topic.pools.length} pools</p>
                              </div>
                              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-secondary">
                                <span>
                                  Pools: <strong>{prog?.passed ?? 0}/{topic.pools.length}</strong>
                                </span>
                                <span className="font-semibold text-level-b2">Open →</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>

                    {/* Unassessed Resources Separation */}
                    <section className="bg-surface-card rounded-2xl p-5 border border-slate-200 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h2 className="font-headline-sm text-base font-bold text-on-surface">
                            Unassessed Resources &amp; Aliases ({unassessedTopics.length})
                          </h2>
                          <p className="text-xs text-secondary">
                            Explicitly separated from assessed progression (`active: false`). Open any linked assessed topic instead.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowUnassessed((v) => !v)}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 border-none cursor-pointer"
                        >
                          {showUnassessed ? 'Hide List' : 'Show Unassessed Resources'}
                        </button>
                      </div>
                      {showUnassessed && (
                        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
                          {unassessedTopics.map((u) => (
                            <div key={u.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-slate-700">{u.id} · {u.title}</span>
                                <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold uppercase">
                                  {u.disposition}
                                </span>
                              </div>
                              {u.reason && <p className="text-slate-600">{u.reason}</p>}
                              {u.linkedTopics?.length > 0 && (
                                <div className="flex flex-wrap gap-1 pt-1">
                                  <span className="text-slate-500">Linked:</span>
                                  {u.linkedTopics.map((tid) => {
                                    const target = topicMap.get(tid);
                                    return target?.active ? (
                                      <button
                                        key={tid}
                                        type="button"
                                        onClick={() => openTopic(tid)}
                                        className="px-2 py-0.5 rounded bg-violet-100 text-violet-900 font-bold border-none cursor-pointer"
                                      >
                                        {tid} ({target.title})
                                      </button>
                                    ) : (
                                      <span key={tid} className="px-2 py-0.5 rounded bg-slate-200 text-slate-600">{tid}</span>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                )}

                {/* DEDICATED TOPIC STUDIO */}
                {viewMode === 'topic-dashboard' && activeTopicMeta && (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-card p-4 rounded-2xl border border-slate-200">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setViewMode('dashboard')}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 border-none cursor-pointer"
                        >
                          ← All Topics
                        </button>
                        <div>
                          <span className="text-xs font-bold text-slate-500">{activeTopicMeta.id} · {activeTopicMeta.family}</span>
                          <h1 className="font-headline-md text-xl font-bold text-primary">{activeTopicMeta.title}</h1>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="px-3 py-1 rounded-full bg-slate-100 font-bold text-slate-700">
                          Pools passed: {activeTopicProgress?.passed ?? 0} / {activeTopicMeta.pools.length}
                        </span>
                        <span className={`px-3 py-1 rounded-full font-bold ${
                          activeTopicProgress?.mini ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {activeTopicProgress?.mini ? 'Mini Check Passed' : 'Mini Check Required'}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                      {/* LEFT: SERVER CONCEPT LESSON CARDS */}
                      <div className="lg:col-span-7 bg-surface-card rounded-3xl p-6 shadow-sm border border-slate-200 space-y-4">
                        <div className="flex items-center justify-between">
                          <h2 className="font-headline-sm text-base font-bold text-primary">
                            Concept Lesson ({lessonCards.length} stages)
                          </h2>
                          {lessonCards.length > 0 && (
                            <span className="px-2.5 py-0.5 rounded bg-violet-100 text-violet-900 text-xs font-bold">
                              {currentLessonCard?.skill} · {currentLessonCard?.band}
                            </span>
                          )}
                        </div>

                        {lessonLoading ? (
                          <p className="text-sm text-slate-500 py-8">Loading server lesson cards…</p>
                        ) : lessonCards.length === 0 ? (
                          <p className="text-sm text-slate-500 py-4">No lesson stage cards returned for this topic.</p>
                        ) : (
                          <>
                            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                              <div className="text-xs font-bold text-slate-500">
                                Card {activeCardIdx + 1} of {lessonCards.length}
                              </div>
                              <p className="text-sm sm:text-base text-slate-800 leading-relaxed whitespace-pre-line">
                                {currentLessonCard?.card}
                              </p>
                              {currentLessonCard?.supplement && (
                                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
                                  <strong>Note:</strong> {currentLessonCard.supplement}
                                </div>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={activeCardIdx === 0}
                                  onClick={() => setActiveCardIdx((i) => Math.max(0, i - 1))}
                                  className="px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-bold text-slate-700 border-none cursor-pointer disabled:opacity-40"
                                >
                                  ← Prev
                                </button>
                                <button
                                  type="button"
                                  disabled={activeCardIdx >= lessonCards.length - 1}
                                  onClick={() => setActiveCardIdx((i) => Math.min(lessonCards.length - 1, i + 1))}
                                  className="px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-bold text-slate-700 border-none cursor-pointer disabled:opacity-40"
                                >
                                  Next →
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleAckLesson(activeTopicId)}
                                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold border-none cursor-pointer"
                              >
                                {lessonAckedTopics.has(activeTopicId) || activeTopicProgress?.mini
                                  ? '✓ Lesson Acknowledged'
                                  : 'Mark Lesson Understood'}
                              </button>
                            </div>
                          </>
                        )}
                      </div>

                      {/* RIGHT: QUICK CHECK & SEQUENTIAL POOLS */}
                      <div className="lg:col-span-5 space-y-4">
                        <div className="bg-surface-card rounded-3xl p-6 shadow-sm border border-slate-200 space-y-3">
                          <h3 className="font-headline-sm text-base font-bold text-primary">
                            1. Concept Quick Check (5 items)
                          </h3>
                          <p className="text-xs text-secondary">
                            Requires lesson acknowledgement first. Passing (≥ 2/5) unlocks sequential exercise pools.
                          </p>
                          <button
                            type="button"
                            disabled={startingSession}
                            onClick={() => handleStartSession('mini', activeTopicId)}
                            className="w-full py-2.5 px-4 rounded-xl bg-primary text-white text-xs font-bold border-none cursor-pointer hover:bg-primary/90 disabled:opacity-40"
                          >
                            {startingSession ? 'Starting…' : activeTopicProgress?.mini ? 'Retake Quick Check' : 'Start Quick Check'}
                          </button>
                        </div>

                        <div className="bg-surface-card rounded-3xl p-6 shadow-sm border border-slate-200 space-y-3">
                          <h3 className="font-headline-sm text-base font-bold text-primary">
                            2. Sequential Exercise Pools ({activeTopicMeta.pools.length})
                          </h3>
                          <p className="text-xs text-secondary">
                            Each pool delivers 10 items. Passing (≥ 7/10) unlocks the next pool in sequence.
                          </p>
                          <div className="space-y-2">
                            {activeTopicMeta.pools.map((pool, idx) => {
                              const nextPool = activeTopicProgress?.next;
                              const isUnlocked = activeTopicProgress?.mini && (
                                !pool.prev ||
                                idx < (activeTopicProgress?.passed || 0) ||
                                nextPool === pool.id
                              );
                              const isPassed = idx < (activeTopicProgress?.passed || 0);
                              return (
                                <div key={pool.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2 bg-slate-50/70">
                                  <div>
                                    <div className="text-xs font-bold text-slate-800">{pool.id}</div>
                                    <div className="text-[11px] text-slate-500">
                                      {isPassed ? 'Passed' : isUnlocked ? 'Unlocked' : pool.prev ? `Requires ${pool.prev}` : 'Requires Quick Check'}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={startingSession}
                                    onClick={() => handleStartSession('exercise', pool.id)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border-none cursor-pointer ${
                                      isUnlocked
                                        ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                                        : 'bg-slate-200 text-slate-600'
                                    }`}
                                  >
                                    {isPassed ? 'Practice Again' : isUnlocked ? 'Start Pool' : 'Locked'}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {activeTopicMeta.prereqs?.length > 0 && (
                          <div className="bg-surface-card rounded-2xl p-4 border border-slate-200 space-y-2 text-xs">
                            <div className="font-bold text-slate-700">Advisory Prerequisite Topics</div>
                            <div className="flex flex-wrap gap-1.5">
                              {activeTopicMeta.prereqs.map((pid) => (
                                <button
                                  key={pid}
                                  type="button"
                                  onClick={() => openTopic(pid)}
                                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold border-none cursor-pointer"
                                >
                                  {pid} · {topicMap.get(pid)?.title || pid}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* WEAK SPOTS MIXER */}
                {viewMode === 'mixer' && (
                  <div className="space-y-5 max-w-4xl">
                    <h1 className="font-headline-md text-2xl font-bold text-primary">Weak Spots Mixer</h1>
                    <div className="bg-surface-card rounded-2xl p-6 border border-slate-200 space-y-4">
                      <p className="text-sm text-slate-600">
                        Builds a 10-item mixed session across up to 3 weak topics from your server history (prioritizing unseen items in unlocked pools).
                      </p>
                      {(progressData?.recommendations || []).length ? (
                        <ul className="list-disc pl-5 text-sm space-y-1 text-slate-700">
                          {progressData.recommendations.slice(0, 3).map((r) => (
                            <li key={r.id}><strong>{r.id} · {r.title}</strong> ({r.errors} misses)</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-amber-800 bg-amber-50 p-3 rounded-xl border border-amber-200">
                          Complete a Quick Check or Exercise pool with at least one error before starting a Weak Spots Mixer.
                        </p>
                      )}
                      <button
                        type="button"
                        disabled={startingSession}
                        onClick={() => handleStartSession('mixer', '')}
                        className="px-5 py-2.5 rounded-xl bg-primary text-white text-xs font-bold border-none cursor-pointer"
                      >
                        {startingSession ? 'Starting Mixer…' : 'Start 10-Item Mixer'}
                      </button>
                    </div>
                  </div>
                )}

                {/* SPACED REVIEW & FLAGS */}
                {viewMode === 'review' && (
                  <div className="space-y-6 max-w-5xl">
                    <h1 className="font-headline-md text-2xl font-bold text-primary">Spaced Review &amp; Flagged Questions</h1>

                    <section className="bg-surface-card rounded-2xl p-6 border border-slate-200 space-y-3">
                      <h2 className="font-headline-sm text-base font-bold">Due Skill Reviews ({dueReviews.length})</h2>
                      <p className="text-xs text-secondary">
                        A skill becomes review-due 3 days after qualifying exercise accuracy (≥ 80% over 10 attempts across ≥ 2 distinct days). Uses an unseen equivalent item only.
                      </p>
                      {dueReviews.length === 0 ? (
                        <p className="text-xs text-slate-500">No spaced reviews are currently due.</p>
                      ) : (
                        <div className="grid sm:grid-cols-2 gap-3">
                          {dueReviews.map((scopeKey) => (
                            <div key={scopeKey} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-800">{scopeKey}</span>
                              <button
                                type="button"
                                disabled={startingSession}
                                onClick={() => handleStartSession('review', scopeKey)}
                                className="px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-bold border-none cursor-pointer"
                              >
                                Start Review
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    <section className="bg-surface-card rounded-2xl p-6 border border-slate-200 space-y-3">
                      <h2 className="font-headline-sm text-base font-bold">User Review Flags ({flaggedRows.length})</h2>
                      {flaggedRows.length === 0 ? (
                        <p className="text-xs text-slate-500">No flagged items. You can flag questions during non-reserved practice sessions.</p>
                      ) : (
                        <div className="space-y-2.5">
                          {flaggedRows.map((row) => (
                            <div key={row.rid} className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-start justify-between gap-4">
                              <div className="space-y-1">
                                <span className="text-[11px] font-bold text-violet-700">{row.format} · {row.rid}</span>
                                <p className="text-sm text-slate-800">{row.prompt}</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleUnflag(row.rid)}
                                className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer shrink-0"
                              >
                                Unflag
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                )}

                {/* MISTAKE CARDS */}
                {viewMode === 'cards' && (
                  <div className="space-y-5 max-w-5xl">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h1 className="font-headline-md text-2xl font-bold text-primary">Mistake Cards</h1>
                        <p className="text-xs text-secondary">
                          Generated strictly from submitted incorrect answers in practice, mini-check, mixer, and review modes.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={cardsOffset === 0}
                          onClick={() => handleLoadCardsPage(cardsOffset - 50)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-bold disabled:opacity-40 cursor-pointer"
                        >
                          ← Prev 50
                        </button>
                        <button
                          type="button"
                          disabled={mistakeCards.length < 50}
                          onClick={() => handleLoadCardsPage(cardsOffset + 50)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-bold disabled:opacity-40 cursor-pointer"
                        >
                          Next 50 →
                        </button>
                      </div>
                    </div>

                    {mistakeCards.length === 0 ? (
                      <div className="bg-surface-card rounded-2xl p-6 border border-slate-200 text-sm text-slate-500">
                        No mistake cards recorded yet.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {mistakeCards.map((card) => (
                          <article key={card.rid} className="bg-surface-card rounded-2xl p-5 border border-slate-200 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-primary">
                                {card.topic} · {card.skill} · {card.band} · {card.format}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold">
                                {card.misses} miss{card.misses === 1 ? '' : 'es'}
                              </span>
                            </div>
                            <p className="text-sm font-medium text-slate-900">{card.prompt}</p>
                            <div className="grid sm:grid-cols-2 gap-2 text-xs">
                              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900">
                                <strong>Your answer:</strong> {describeAnswerObject(card.content, card.answer)}
                              </div>

                            </div>
                            <p className="text-xs text-slate-600">{card.explanation}</p>
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* PROGRESS & LEVELS */}
                {viewMode === 'progress' && (
                  <div className="space-y-6 max-w-5xl">
                    <h1 className="font-headline-md text-2xl font-bold text-primary">Progress, Roadmap &amp; CEFR Level Checks</h1>

                    <section className="bg-surface-card rounded-2xl p-6 border border-slate-200 space-y-3">
                      <h2 className="font-headline-sm text-base font-bold">CEFR Level Eligibility (80% topics mastered per band)</h2>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                        {(progressData?.levels || []).map((lvl) => (
                          <div key={lvl.band} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-primary">{lvl.band}</span>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                                lvl.passed ? 'bg-emerald-100 text-emerald-800' : lvl.eligible ? 'bg-violet-100 text-violet-800' : 'bg-slate-200 text-slate-600'
                              }`}>
                                {lvl.passed ? 'Passed' : lvl.eligible ? 'Eligible' : 'Locked'}
                              </span>
                            </div>
                            <div className="text-xs text-slate-600">{lvl.done} / {lvl.topics} topics</div>
                            {lvl.eligible && !lvl.passed && (
                              <button
                                type="button"
                                disabled={startingSession}
                                onClick={() => handleStartSession('level', lvl.band)}
                                className="w-full py-1.5 rounded-lg bg-primary text-white text-xs font-bold border-none cursor-pointer"
                              >
                                Start Level Test
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </section>

                    <section className="bg-surface-card rounded-2xl p-6 border border-slate-200 space-y-3">
                      <h2 className="font-headline-sm text-base font-bold">IELTS Integrated Applications (Unlocked at Grammar B1+)</h2>
                      {(progressData?.ielts || []).length === 0 ? (
                        <p className="text-xs text-slate-500">Reach B1 in the Grammar Placement Pilot or pass the B1 Level Test to unlock IELTS grammar applications.</p>
                      ) : (
                        <div className="grid sm:grid-cols-2 gap-3">
                          {progressData.ielts.map((item) => (
                            <div key={item.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                              <div className="font-bold text-primary">{item.task} · {item.id}</div>
                              <p className="text-slate-700">{item.objective}</p>
                              <p className="italic text-slate-500">"{item.example}"</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    <section className="bg-surface-card rounded-2xl p-6 border border-slate-200 space-y-3">
                      <h2 className="font-headline-sm text-base font-bold">Study Roadmap ({(progressData?.roadmap || []).length} remaining topics)</h2>
                      <div className="flex flex-wrap gap-1.5">
                        {(progressData?.roadmap || []).slice(0, 24).map((tid) => (
                          <button
                            key={tid}
                            type="button"
                            onClick={() => openTopic(tid)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-violet-100 text-xs font-semibold text-slate-800 border-none cursor-pointer"
                          >
                            {tid} · {topicMap.get(tid)?.title || tid}
                          </button>
                        ))}
                      </div>
                    </section>
                  </div>
                )}

                {/* GRAMMAR PLACEMENT PILOT */}
                {viewMode === 'placement' && (
                  <div className="space-y-5 max-w-4xl">
                    <h1 className="font-headline-md text-2xl font-bold text-primary">Grammar Placement Pilot (Private Draft)</h1>
                    <div className="bg-surface-card rounded-2xl p-6 border border-slate-200 space-y-4">
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
                        <strong>Isolated Grammar Pilot:</strong> Delivers 36 grammar items (6 per CEFR band A1–C2). Your previous grammar results guide question order. This is separate from Linguafy's 30-question CPV Entry Level Test and does not alter your general profile level.
                      </div>
                      {progressData?.estimate && (
                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm space-y-1">
                          <div>Latest Provisional Grammar Band: <strong>{progressData.estimate.provisional || 'Below A1'}</strong></div>
                          <div className="text-xs text-slate-600">
                            Band scores: {(progressData.estimate.totals || []).map((n, i) => `${['A1','A2','B1','B2','C1','C2'][i]}: ${n}/6`).join(' · ')}
                          </div>
                        </div>
                      )}
                      <button
                        type="button"
                        disabled={startingSession}
                        onClick={() => handleStartSession('placement', '')}
                        className="px-5 py-2.5 rounded-xl bg-primary text-white text-xs font-bold border-none cursor-pointer"
                      >
                        {startingSession ? 'Starting Pilot…' : 'Start 36-Item Grammar Placement Pilot'}
                      </button>
                    </div>
                  </div>
                )}

                {/* SESSION HISTORY */}
                {viewMode === 'history' && (
                  <div className="space-y-4 max-w-5xl">
                    <h1 className="font-headline-md text-2xl font-bold text-primary">Completed Session History</h1>
                    {historyRows.length === 0 ? (
                      <div className="bg-surface-card rounded-2xl p-6 border border-slate-200 text-sm text-slate-500">
                        No completed sessions yet.
                      </div>
                    ) : (
                      <div className="bg-surface-card rounded-2xl border border-slate-200 divide-y divide-slate-100">
                        {historyRows.map((row) => (
                          <div key={row.id} className="p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div>
                              <span className="font-bold text-primary uppercase">{row.mode}</span>
                              {row.target && <span className="text-slate-600 ml-2">Target: {row.target}</span>}
                              <div className="text-slate-400 mt-0.5">
                                {row.finished ? new Date(Number(row.finished)).toLocaleString() : '—'}
                              </div>
                            </div>
                            <div className="font-bold text-slate-800">
                              {row.result?.estimate
                                ? `Provisional: ${row.result.estimate.provisional || 'Below A1'}`
                                : `Score: ${row.result?.score ?? '—'}${row.result?.pass === true ? ' (Passed)' : row.result?.pass === false ? ' (Practice)' : ''}`}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </main>
        </div>
      </div>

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
