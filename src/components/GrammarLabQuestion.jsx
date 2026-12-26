import React from 'react';
import { Check, ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';

export const FORMAT_META = {
  'QF-001': { label: 'Single Choice', shape: 'choice', hint: 'Select one option.' },
  'QF-002': { label: 'Multiple Choice', shape: 'choice_set', hint: 'Select all matching options.' },
  'QF-003': {
    label: 'Sentence Transformation',
    shape: 'choice',
    hint: 'Select the best transformation.',
  },
  'QF-004': {
    label: 'Matching Pairs',
    shape: 'pair_set',
    hint: 'Match every item on the left to a distinct item on the right.',
  },
  'QF-005': {
    label: 'Contextual Completion',
    shape: 'choice',
    hint: 'Select the option that fits the context.',
  },
  'QF-006': {
    label: 'Paragraph Correction',
    shape: 'replacement_map',
    hint: 'Choose the best replacement for each segment.',
  },
  'QF-007': {
    label: 'Sentence Comparison',
    shape: 'choice',
    hint: 'Select the sentence that meets the prompt.',
  },
  'QF-008': {
    label: 'Word Formation',
    shape: 'choice',
    hint: 'Select the correct word form.',
  },
  'QF-009': {
    label: 'Error Identification',
    shape: 'segment_set',
    hint: 'Select the segments containing an error.',
  },
  'QF-010': {
    label: 'Error Correction',
    shape: 'choice',
    hint: 'Select the corrected sentence.',
  },
  'QF-011': {
    label: 'Sentence Rearrangement',
    shape: 'token_order',
    hint: 'Arrange all tokens in the correct order.',
  },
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
    if (!Array.isArray(answer.pairs) || answer.pairs.length !== leftCount || leftCount === 0) {
      return false;
    }
    const lefts = new Set(answer.pairs.map((p) => p?.left_id).filter(Boolean));
    const rights = new Set(answer.pairs.map((p) => p?.right_id).filter(Boolean));
    return lefts.size === leftCount && rights.size === leftCount;
  }
  if (shape === 'replacement_map') {
    const segCount = (c.segments || []).length;
    if (
      !Array.isArray(answer.replacements) ||
      answer.replacements.length !== segCount ||
      segCount === 0
    ) {
      return false;
    }
    const segs = new Set(answer.replacements.map((r) => r?.segment_id).filter(Boolean));
    const allChosen = answer.replacements.every(
      (r) => typeof r?.option_id === 'string' && r.option_id.length > 0
    );
    return segs.size === segCount && allChosen;
  }
  if (shape === 'segment_set') {
    return Array.isArray(answer.segment_ids) && answer.segment_ids.length > 0;
  }
  if (shape === 'token_order') {
    const tokCount = (c.tokens || []).length;
    return (
      Array.isArray(answer.token_ids) &&
      answer.token_ids.length === tokCount &&
      new Set(answer.token_ids).size === tokCount
    );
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
      <div className="option-list" role="radiogroup" aria-label={item.prompt}>
        <p className="form-label">{meta.hint}</p>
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
              className={`option-tile${isSelected ? ' is-selected' : ''}`}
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
      <div className="option-list" role="group" aria-label={item.prompt}>
        <p className="form-label">{meta.hint}</p>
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
              className={`q-checkbox${checked ? ' is-checked' : ''}`}
            >
              <span>{opt.text}</span>
              <span className="q-checkbox__box" aria-hidden="true">
                <Check size={12} />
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
      <div className="auth-form" aria-label={item.prompt}>
        <p className="form-label">{meta.hint}</p>
        <ul className="q-pair-list">
          {(c.left_items || []).map((left, idx) => {
            const currentRight = pairMap.get(left.id) || '';
            const selectId = `pair-select-${item.id}-${idx}`;
            return (
              <li key={left.id} className="q-pair-row">
                <label htmlFor={selectId} className="q-pair-row__prompt">
                  <strong className="num">{idx + 1}.</strong> {left.text}
                </label>
                <div className="select-wrap">
                  <select
                    id={selectId}
                    data-testid={`pair-select-${idx}`}
                    disabled={disabled}
                    value={currentRight}
                    onChange={(e) => handlePairChange(left.id, e.target.value)}
                  >
                    <option value="">Select matching option...</option>
                    {(c.right_items || []).map((right) => {
                      const takenByOther = usedRightIds.has(right.id) && currentRight !== right.id;
                      return (
                        <option key={right.id} value={right.id}>
                          {right.text}
                          {takenByOther ? ' (currently paired)' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </li>
            );
          })}
        </ul>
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
      <div className="auth-form" aria-label={item.prompt}>
        <p className="form-label">{meta.hint}</p>
        <ul className="q-replacement-list">
          {(c.segments || []).map((seg, sIdx) => {
            const chosenId = repMap.get(seg.id) || '';
            return (
              <li key={seg.id} className="q-replacement-block">
                <span className="form-label num">Segment {sIdx + 1}</span>
                <p className="q-replacement-block__text">{seg.text}</p>
                <div
                  className="q-replacement-options"
                  role="radiogroup"
                  aria-label={`Replacement for segment ${sIdx + 1}`}
                >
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
                        className={`q-replacement-option${selected ? ' is-selected' : ''}`}
                      >
                        {opt.text}
                      </button>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>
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
      <div className="auth-form" role="group" aria-label={item.prompt}>
        <p className="form-label">{meta.hint}</p>
        <div className="q-segment-grid">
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
                className={`q-segment-chip${active ? ' is-selected q-segment-chip--error' : ''}`}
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
    onChange({ token_ids: [...orderedIds, id] });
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
    <div className="auth-form" aria-label={item.prompt}>
      <div className="ruled-row">
        <p className="form-label">{meta.hint}</p>
        {!disabled && orderedIds.length > 0 && (
          <button type="button" className="btn btn--ghost" onClick={() => onChange(null)}>
            <span>Clear order</span>
          </button>
        )}
      </div>

      <div className="auth-form">
        <span className="form-label num">
          Arranged sentence ({orderedIds.length} of {tokens.length} tokens)
        </span>
        <div className="q-token-arranged">
          {orderedIds.length === 0 ? (
            <span>Select tokens below in sequence to build your sentence.</span>
          ) : (
            orderedIds.map((id, idx) => {
              const tok = tokenMap.get(id);
              return (
                <div key={id} className="q-token-chip">
                  <button
                    type="button"
                    className="q-token-chip__move"
                    disabled={disabled || idx === 0}
                    aria-label={`Move ${tok?.text || 'token'} left`}
                    onClick={() => moveToken(idx, -1)}
                  >
                    <ChevronLeft size={14} aria-hidden="true" />
                  </button>
                  <span>{tok?.text}</span>
                  <button
                    type="button"
                    className="q-token-chip__move"
                    disabled={disabled || idx === orderedIds.length - 1}
                    aria-label={`Move ${tok?.text || 'token'} right`}
                    onClick={() => moveToken(idx, 1)}
                  >
                    <ChevronRight size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="q-token-chip__remove"
                    disabled={disabled}
                    aria-label={`Remove ${tok?.text || 'token'}`}
                    onClick={() => removeTokenAt(idx)}
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="auth-form">
        <span className="form-label">Available tokens</span>
        <div className="q-token-tray">
          {remainingTokens.map((tok, idx) => (
            <button
              key={tok.id}
              type="button"
              disabled={disabled}
              data-testid={`token-avail-${idx}`}
              onClick={() => addToken(tok.id)}
              className="q-token-chip"
            >
              <Plus size={14} aria-hidden="true" />
              <span>{tok.text}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
