import React, { useState, useEffect, useMemo } from 'react';
import GrammarLabQuestion, { FORMAT_META, isAnswerComplete } from './GrammarLabQuestion.jsx';
import { formatV2Error } from './grammarLabV2Client.js';

const RESERVED_MODES = new Set(['placement', 'level']);

const MODE_LABELS = {
  mini: 'Concept Quick Check',
  exercise: 'Sequential Practice Pool',
  mixer: 'Weak Spots Mixer',
  review: 'Spaced Review',
  placement: 'Grammar Placement Pilot (Draft)',
  level: 'CEFR Level Check (Draft)'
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
  onRestartRequested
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
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!result && onDraftChange) {
      onDraftChange({ session, answers, confidence, flags: [...flags] });
    }
  }, [session, answers, confidence, flags, result, onDraftChange]);

  const expired = nowMs >= expires;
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
      setSubmitError(`Complete all ${items.length} questions before submitting (${completedCount}/${items.length} completed).`);
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    try {
      const res = await onSubmitSession(session, answers, {
        confidence,
        flags: isReserved ? undefined : [...flags]
      });
      setResult(res);
    } catch (err) {
      setSubmitError(formatV2Error(err));
    } finally {
      setSubmitting(false);
    }
  };

  const itemById = useMemo(() => new Map(items.map((it) => [it.id, it])), [items]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-3xl bg-surface-card rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-200 flex flex-col gap-5 relative my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold uppercase">
              R30 Draft Pilot
            </span>
            <span className="font-headline-sm text-sm font-bold text-primary">
              {MODE_LABELS[mode] || mode}{target ? ` · ${target}` : ''}
            </span>
            {!result && (
              <span className={`px-2 py-0.5 rounded text-xs font-bold ${expired ? 'bg-rose-100 text-rose-800' : 'bg-slate-100 text-slate-700'}`}>
                {expired ? 'Expired' : `Expires in ${formatTimeRemaining(expires, nowMs)}`}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close session"
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center border-none cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {!result ? (
          <>
            {isReserved && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                <strong>Reserved {mode} mode:</strong> Server-side scoring only. Per-question feedback and review flags are disabled in this mode.
                {mode === 'placement' && ' Results remain in Grammar Lab pilot state and do not overwrite your general Linguafy level.'}
              </div>
            )}

            {/* Question Navigation Pills */}
            <div className="flex flex-wrap gap-1.5" aria-label="Question navigator">
              {items.map((it, i) => {
                const done = completionMap[i];
                const isCurrent = i === index;
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => setIndex(i)}
                    className={`w-8 h-8 rounded-lg text-xs font-bold border cursor-pointer transition-all ${
                      isCurrent
                        ? 'bg-primary text-white border-primary ring-2 ring-violet-300'
                        : done
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>

            {currentItem && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-bold text-slate-700">
                    Question {index + 1} of {items.length} · {FORMAT_META[currentItem.format]?.label || currentItem.format}
                  </span>
                  <span>{completedCount} / {items.length} answered</span>
                </div>

                {/* Confidence & Flag Row */}
                <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-700">Confidence:</span>
                    <button
                      type="button"
                      disabled={submitting || expired}
                      onClick={() => setItemConfidence(currentItem.id, 'sure')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                        confidence[currentItem.id] === 'sure'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      Sure
                    </button>
                    <button
                      type="button"
                      disabled={submitting || expired}
                      onClick={() => setItemConfidence(currentItem.id, 'not sure')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                        confidence[currentItem.id] === 'not sure'
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      Not sure
                    </button>
                  </div>

                  {!isReserved && (
                    <button
                      type="button"
                      disabled={submitting || expired}
                      onClick={() => toggleItemFlag(currentItem.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                        flags.has(currentItem.id)
                          ? 'bg-violet-100 text-violet-900 border-violet-300'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {flags.has(currentItem.id) ? '✓ Flagged for review' : '☆ Flag for review'}
                    </button>
                  )}
                </div>

                {/* Prompt */}
                <div className="p-5 rounded-2xl bg-surface-canvas border border-slate-200 shadow-inner">
                  <p className="font-headline-lg text-base sm:text-lg text-primary leading-relaxed">
                    {currentItem.prompt}
                  </p>
                </div>

                {/* Format-specific Input */}
                <GrammarLabQuestion
                  item={currentItem}
                  value={answers[currentItem.id]}
                  onChange={(val) => setItemAnswer(currentItem.id, val)}
                  disabled={submitting || expired}
                />
              </div>
            )}

            {submitError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
                {submitError}
              </div>
            )}

            {/* Footer Controls */}
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => setIndex((i) => Math.max(0, i - 1))}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold border-none cursor-pointer disabled:opacity-40"
                >
                  ← Previous
                </button>
                <button
                  type="button"
                  disabled={index >= items.length - 1}
                  onClick={() => setIndex((i) => Math.min(items.length - 1, i + 1))}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold border-none cursor-pointer disabled:opacity-40"
                >
                  Next →
                </button>
              </div>

              <div className="flex items-center gap-2">
                {expired && onRestartRequested && (
                  <button
                    type="button"
                    onClick={onRestartRequested}
                    className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold border-none cursor-pointer"
                  >
                    Start New Session
                  </button>
                )}
                <button
                  type="button"
                  disabled={submitting || expired || !allComplete}
                  onClick={handleSubmit}
                  className="px-6 py-2.5 rounded-xl bg-primary text-white text-xs font-bold border-none cursor-pointer disabled:opacity-40 hover:bg-primary/90"
                >
                  {submitting ? 'Submitting to server…' : `Submit All (${completedCount}/${items.length})`}
                </button>
              </div>
            </div>
          </>
        ) : (
          /* Post-Submission Authoritative Server Feedback */
          <div className="space-y-5">
            {mode === 'placement' && result.estimate ? (
              <div className="space-y-4">
                <div className="p-5 rounded-2xl bg-violet-50 border border-violet-200">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-headline-lg text-xl text-primary font-bold">
                      Grammar Placement Pilot Result
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
                      Uncalibrated Draft Pilot
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 mt-2">
                    Provisional Band: <strong>{result.estimate.provisional || 'Below A1'}</strong>
                    {result.estimate.next ? ` · Next Target Band: ${result.estimate.next}` : ''}
                    {result.estimate.recheck ? ' · Higher-band signal detected (recheck recommended)' : ''}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Grammar Lab pilot only. Your general Linguafy language level was not modified.
                  </p>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
                  {['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((band, idx) => (
                    <div key={band} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-xs font-bold text-slate-500">{band}</div>
                      <div className="text-lg font-bold text-primary">{result.estimate.totals?.[idx] ?? 0}/6</div>
                      <div className="text-[11px] font-semibold text-slate-600">{result.estimate.status?.[idx]}</div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="font-headline-lg text-xl font-bold text-primary">
                    {result.pass === true ? 'Session Passed' : result.pass === false ? 'Needs More Practice' : 'Session Submitted'}
                  </h3>
                  <p className="text-sm text-slate-600 mt-1">
                    Server score: <strong>{result.score} / {items.length}</strong>
                    {result.action ? ` · Next step: ${result.action.replaceAll('_', ' ')}` : ''}
                  </p>
                  {result.action === 'reexplain_and_suggest_prerequisite' && (
                    <p className="text-xs font-semibold text-amber-800 bg-amber-100 px-3 py-1.5 rounded-lg mt-2">
                      Repeated Quick Check miss: review the lesson cards and prerequisite topics before retrying.
                    </p>
                  )}
                </div>
                <span className={`px-3 py-1.5 rounded-xl text-sm font-bold ${
                  result.pass === true
                    ? 'bg-emerald-100 text-emerald-800'
                    : result.pass === false
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-violet-100 text-violet-800'
                }`}>
                  {Math.round((Number(result.score || 0) * 100) / Math.max(1, items.length))}%
                </span>
              </div>
            )}

            {Array.isArray(result.feedback) && result.feedback.length > 0 && (
              <div className="space-y-3">
                <h4 className="font-headline-sm text-sm font-bold text-slate-800">
                  Post-Submission Feedback
                </h4>
                {result.feedback.map((fb, i) => {
                  const orig = itemById.get(fb.id);
                  return (
                    <div
                      key={fb.id}
                      className={`p-4 rounded-2xl border text-sm space-y-1.5 ${
                        fb.correct
                          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                          : 'bg-rose-50/70 border-rose-200 text-rose-950'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold text-xs">
                        <span>Q{i + 1} · {fb.correct ? 'Correct' : 'Incorrect'}</span>
                        <span>{FORMAT_META[orig?.format]?.label || orig?.format}</span>
                      </div>
                      <p className="font-medium text-slate-800">{orig?.prompt}</p>
                      <p className="text-xs text-slate-700 leading-relaxed">{fb.explanation}</p>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded-xl bg-primary text-white text-xs font-bold border-none cursor-pointer hover:bg-primary/90"
              >
                Return to Grammar Lab
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
