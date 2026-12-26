import React from 'react';

export const FORMAT_META = {
  'QF-001': { label: 'Single Choice', shape: 'choice', hint: 'Select one option.' },
  'QF-002': { label: 'Multiple Choice', shape: 'choice_set', hint: 'Select all matching options.' },
  'QF-003': { label: 'Sentence Transformation', shape: 'choice', hint: 'Select the best transformation.' },
  'QF-004': { label: 'Matching Pairs', shape: 'pair_set', hint: 'Match every item on the left to a distinct item on the right.' },
  'QF-005': { label: 'Contextual Completion', shape: 'choice', hint: 'Select the option that fits the context.' },
  'QF-006': { label: 'Paragraph Correction', shape: 'replacement_map', hint: 'Choose the best replacement for each segment.' },
  'QF-007': { label: 'Sentence Comparison', shape: 'choice', hint: 'Select the sentence that meets the prompt.' },
  'QF-008': { label: 'Word Formation', shape: 'choice', hint: 'Select the correct word form.' },
  'QF-009': { label: 'Error Identification', shape: 'segment_set', hint: 'Select the segment(s) containing an error.' },
  'QF-010': { label: 'Error Correction', shape: 'choice', hint: 'Select the corrected sentence.' },
  'QF-011': { label: 'Sentence Rearrangement', shape: 'token_order', hint: 'Arrange all tokens in the correct order.' }
};

export function getShapeForItem(item) {
  if (!item) return 'choice';
  if (FORMAT_META[item.format]?.shape) return FORMAT_META[item.format].shape;
  const c = item.content || {};
  if (c.left_items && c.right_items) return 'pair_set';
  if (c.segments?.[0]?.options) return 'replacement_map';
  if (c.segments) return 'segment_set';
  if (c.tokens) return 'token_order';
  return 'choice';
}

export function isAnswerComplete(item, answer) {
  if (!item || !answer || typeof answer !== 'object') return false;
  const shape = getShapeForItem(item);
  const c = item.content || {};

  if (shape === 'choice') {
    return typeof answer.option_id === 'string' && answer.option_id.length > 0;
  }
  if (shape === 'choice_set') {
    return Array.isArray(answer.option_ids) && answer.option_ids.length > 0;
  }
  if (shape === 'pair_set') {
    const leftCount = (c.left_items || []).length;
    if (!Array.isArray(answer.pairs) || answer.pairs.length !== leftCount || leftCount === 0) return false;
    const lefts = new Set(answer.pairs.map((p) => p?.left_id).filter(Boolean));
    const rights = new Set(answer.pairs.map((p) => p?.right_id).filter(Boolean));
    return lefts.size === leftCount && rights.size === leftCount;
  }
  if (shape === 'replacement_map') {
    const segCount = (c.segments || []).length;
    if (!Array.isArray(answer.replacements) || answer.replacements.length !== segCount || segCount === 0) return false;
    const segs = new Set(answer.replacements.map((r) => r?.segment_id).filter(Boolean));
    const allChosen = answer.replacements.every((r) => typeof r?.option_id === 'string' && r.option_id.length > 0);
    return segs.size === segCount && allChosen;
  }
  if (shape === 'segment_set') {
    return Array.isArray(answer.segment_ids) && answer.segment_ids.length > 0;
  }
  if (shape === 'token_order') {
    const tokCount = (c.tokens || []).length;
    return Array.isArray(answer.token_ids) && answer.token_ids.length === tokCount && new Set(answer.token_ids).size === tokCount;
  }
  return false;
}

export default function GrammarLabQuestion({ item, value, onChange, disabled = false }) {
  if (!item) return null;
  const shape = getShapeForItem(item);
  const meta = FORMAT_META[item.format] || { label: item.format, hint: '' };
  const c = item.content || {};

  if (shape === 'choice') {
    const selectedId = value?.option_id || '';
    return (
      <div className="space-y-2.5" role="radiogroup" aria-label={item.prompt}>
        <p className="text-xs font-semibold text-slate-500">{meta.hint}</p>
        {(c.options || []).map((opt, idx) => {
          const isSelected = selectedId === opt.id;
          const letter = String.fromCharCode(65 + idx);
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              data-testid={`opt-${idx}`}
              onClick={() => onChange({ option_id: opt.id })}
              className={`w-full p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-all cursor-pointer disabled:cursor-default ${
                isSelected
                  ? 'bg-violet-50 border-2 border-violet-600 text-violet-950 shadow-sm'
                  : 'bg-surface-card hover:bg-slate-50 border-slate-200 text-slate-800'
              }`}
            >
              <span className="flex items-center gap-3">
                <span className={`w-6 h-6 rounded-md flex items-center justify-center font-label-code text-xs font-bold shrink-0 ${
                  isSelected ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-700'
                }`}>
                  {letter}
                </span>
                <span className="text-sm font-medium">{opt.text}</span>
              </span>
              {isSelected && <span className="material-symbols-outlined text-violet-600 text-[18px]">radio_button_checked</span>}
            </button>
          );
        })}
      </div>
    );
  }

  if (shape === 'choice_set') {
    const selectedIds = Array.isArray(value?.option_ids) ? value.option_ids : [];
    const toggle = (id) => {
      const next = selectedIds.includes(id)
        ? selectedIds.filter((x) => x !== id)
        : [...selectedIds, id];
      onChange(next.length ? { option_ids: next } : null);
    };
    return (
      <div className="space-y-2.5" role="group" aria-label={item.prompt}>
        <p className="text-xs font-semibold text-slate-500">{meta.hint}</p>
        {(c.options || []).map((opt, idx) => {
          const checked = selectedIds.includes(opt.id);
          return (
            <button
              key={opt.id}
              type="button"
              role="checkbox"
              aria-checked={checked}
              disabled={disabled}
              data-testid={`opt-${idx}`}
              onClick={() => toggle(opt.id)}
              className={`w-full p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-all cursor-pointer disabled:cursor-default ${
                checked
                  ? 'bg-violet-50 border-2 border-violet-600 text-violet-950 shadow-sm'
                  : 'bg-surface-card hover:bg-slate-50 border-slate-200 text-slate-800'
              }`}
            >
              <span className="flex items-center gap-3">
                <span className={`w-5 h-5 rounded flex items-center justify-center border text-xs font-bold shrink-0 ${
                  checked ? 'bg-violet-600 border-violet-600 text-white' : 'bg-white border-slate-300'
                }`}>
                  {checked ? '✓' : ''}
                </span>
                <span className="text-sm font-medium">{opt.text}</span>
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  if (shape === 'pair_set') {
    const pairs = Array.isArray(value?.pairs) ? value.pairs : [];
    const pairMap = new Map(pairs.map((p) => [p.left_id, p.right_id]));
    const usedRightIds = new Set(pairs.map((p) => p.right_id));

    const handlePairChange = (leftId, rightId) => {
      const nextPairs = pairs.filter((p) => p.left_id !== leftId && p.right_id !== rightId);
      if (rightId) nextPairs.push({ left_id: leftId, right_id: rightId });
      onChange(nextPairs.length ? { pairs: nextPairs } : null);
    };

    return (
      <div className="space-y-3" aria-label={item.prompt}>
        <p className="text-xs font-semibold text-slate-500">{meta.hint}</p>
        {(c.left_items || []).map((left, idx) => {
          const currentRight = pairMap.get(left.id) || '';
          return (
            <div key={left.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
              <div className="text-sm font-medium text-slate-800 flex-1">
                <span className="text-xs font-bold text-slate-400 mr-2">{idx + 1}.</span>
                {left.text}
              </div>
              <select
                aria-label={`Match for ${left.text}`}
                data-testid={`pair-select-${idx}`}
                disabled={disabled}
                value={currentRight}
                onChange={(e) => handlePairChange(left.id, e.target.value)}
                className="sm:w-72 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
              >
                <option value="">Select matching option...</option>
                {(c.right_items || []).map((right) => {
                  const takenByOther = usedRightIds.has(right.id) && currentRight !== right.id;
                  return (
                    <option key={right.id} value={right.id}>
                      {right.text}{takenByOther ? ' (currently paired)' : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          );
        })}
      </div>
    );
  }

  if (shape === 'replacement_map') {
    const replacements = Array.isArray(value?.replacements) ? value.replacements : [];
    const repMap = new Map(replacements.map((r) => [r.segment_id, r.option_id]));

    const setReplacement = (segmentId, optionId) => {
      const next = replacements.filter((r) => r.segment_id !== segmentId);
      if (optionId) next.push({ segment_id: segmentId, option_id: optionId });
      onChange(next.length ? { replacements: next } : null);
    };

    return (
      <div className="space-y-4" aria-label={item.prompt}>
        <p className="text-xs font-semibold text-slate-500">{meta.hint}</p>
        {(c.segments || []).map((seg, sIdx) => {
          const chosenId = repMap.get(seg.id) || '';
          return (
            <div key={seg.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/60 space-y-2.5">
              <div className="text-xs font-bold text-slate-500 uppercase">Segment {sIdx + 1}</div>
              <p className="text-sm font-medium text-slate-800 bg-white p-2.5 rounded-lg border border-slate-200">{seg.text}</p>
              <div className="space-y-1.5" role="radiogroup" aria-label={`Replacement for segment ${sIdx + 1}`}>
                {(seg.options || []).map((opt, oIdx) => {
                  const selected = chosenId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={disabled}
                      data-testid={`seg-${sIdx}-opt-${oIdx}`}
                      onClick={() => setReplacement(seg.id, opt.id)}
                      className={`w-full p-2.5 rounded-lg border text-left text-sm transition-all cursor-pointer disabled:cursor-default ${
                        selected
                          ? 'bg-violet-50 border-2 border-violet-600 text-violet-950 font-semibold'
                          : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      {opt.text}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  if (shape === 'segment_set') {
    const selectedIds = Array.isArray(value?.segment_ids) ? value.segment_ids : [];
    const toggleSegment = (segId) => {
      const next = selectedIds.includes(segId)
        ? selectedIds.filter((id) => id !== segId)
        : [...selectedIds, segId];
      onChange(next.length ? { segment_ids: next } : null);
    };
    return (
      <div className="space-y-3" role="group" aria-label={item.prompt}>
        <p className="text-xs font-semibold text-slate-500">{meta.hint}</p>
        <div className="flex flex-wrap gap-2 p-4 rounded-2xl bg-slate-50 border border-slate-200">
          {(c.segments || []).map((seg, idx) => {
            const active = selectedIds.includes(seg.id);
            return (
              <button
                key={seg.id}
                type="button"
                aria-pressed={active}
                disabled={disabled}
                data-testid={`segment-${idx}`}
                onClick={() => toggleSegment(seg.id)}
                className={`px-3 py-2 rounded-xl border text-sm font-medium transition-all cursor-pointer disabled:cursor-default ${
                  active
                    ? 'bg-rose-50 border-2 border-rose-500 text-rose-900 shadow-sm'
                    : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-800'
                }`}
              >
                {seg.text}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // token_order (QF-011)
  const tokens = c.tokens || [];
  const tokenMap = new Map(tokens.map((t) => [t.id, t]));
  const orderedIds = Array.isArray(value?.token_ids) ? value.token_ids : [];
  const remainingTokens = tokens.filter((t) => !orderedIds.includes(t.id));

  const addToken = (id) => {
    const next = [...orderedIds, id];
    onChange({ token_ids: next });
  };
  const removeTokenAt = (idx) => {
    const next = orderedIds.filter((_, i) => i !== idx);
    onChange(next.length ? { token_ids: next } : null);
  };
  const moveToken = (idx, dir) => {
    const swap = idx + dir;
    if (swap < 0 || swap >= orderedIds.length) return;
    const next = orderedIds.slice();
    [next[idx], next[swap]] = [next[swap], next[idx]];
    onChange({ token_ids: next });
  };

  return (
    <div className="space-y-4" aria-label={item.prompt}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-500">{meta.hint}</p>
        {!disabled && orderedIds.length > 0 && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="text-xs font-bold text-slate-600 hover:text-slate-900 bg-transparent border-none cursor-pointer"
          >
            Clear order
          </button>
        )}
      </div>

      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 min-h-[64px]">
        <span className="text-[11px] font-bold uppercase text-slate-400 block mb-2">
          Your arranged sentence ({orderedIds.length} / {tokens.length} tokens)
        </span>
        {orderedIds.length === 0 ? (
          <p className="text-xs text-slate-400 italic">Click tokens below in sequence to build your answer…</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {orderedIds.map((id, idx) => {
              const tok = tokenMap.get(id);
              return (
                <div key={id} className="inline-flex items-center gap-1 bg-violet-600 text-white rounded-lg px-2.5 py-1.5 text-sm font-medium shadow-sm">
                  <button
                    type="button"
                    disabled={disabled || idx === 0}
                    aria-label={`Move ${tok?.text} left`}
                    onClick={() => moveToken(idx, -1)}
                    className="text-violet-200 hover:text-white disabled:opacity-30 bg-transparent border-none cursor-pointer px-0.5 text-xs"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => removeTokenAt(idx)}
                    title="Click to remove token"
                    className="bg-transparent border-none text-white cursor-pointer px-0.5 text-sm font-medium"
                  >
                    {tok?.text}
                  </button>
                  <button
                    type="button"
                    disabled={disabled || idx === orderedIds.length - 1}
                    aria-label={`Move ${tok?.text} right`}
                    onClick={() => moveToken(idx, 1)}
                    className="text-violet-200 hover:text-white disabled:opacity-30 bg-transparent border-none cursor-pointer px-0.5 text-xs"
                  >
                    ›
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div>
        <span className="text-[11px] font-bold uppercase text-slate-400 block mb-2">Available tokens</span>
        <div className="flex flex-wrap gap-2">
          {remainingTokens.map((tok, idx) => (
            <button
              key={tok.id}
              type="button"
              disabled={disabled}
              data-testid={`token-avail-${idx}`}
              onClick={() => addToken(tok.id)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-violet-50 hover:border-violet-400 text-sm font-medium text-slate-800 cursor-pointer transition-all"
            >
              + {tok.text}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
