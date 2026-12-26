export const CEFR_METADATA = {
  A1: {
    title: 'Beginner (A1)',
    tagline: 'Foundational vocabulary and simple everyday phrases.',
  },
  A2: {
    title: 'Elementary (A2)',
    tagline: 'Basic phrases and direct everyday communication.',
  },
  B1: {
    title: 'Intermediate (B1)',
    tagline: 'Comfortable with everyday English and familiar topics.',
  },
  B2: {
    title: 'Upper Intermediate (B2)',
    tagline: 'Clear, confident communication in diverse contexts.',
  },
  C1: {
    title: 'Advanced (C1)',
    tagline: 'Fluent, flexible English for academic and professional work.',
  },
  C2: {
    title: 'Proficient (C2)',
    tagline: 'Precision with nuance, idioms, and complex grammar.',
  },
};

export const GRAMMAR_TOPICS = [
  { key: 'tenses_present', label: 'Present tenses', drillPillar: 'tenses' },
  { key: 'tenses_past', label: 'Past tenses', drillPillar: 'tenses' },
  { key: 'tenses_future', label: 'Future tenses', drillPillar: 'tenses' },
  { key: 'tenses_perfect', label: 'Perfect tenses', drillPillar: 'tenses' },
  { key: 'subject_verb_agreement', label: 'Subject-verb agreement', drillPillar: 'subject_verb_agreement' },
  { key: 'active_passive', label: 'Active and passive voice', drillPillar: 'all' },
  { key: 'conditionals', label: 'Conditionals', drillPillar: 'conditionals' },
  { key: 'modals', label: 'Modal verbs', drillPillar: 'all' },
  { key: 'articles', label: 'Articles', drillPillar: 'articles' },
  { key: 'prepositions', label: 'Prepositions', drillPillar: 'prepositions' },
  { key: 'relative_clauses', label: 'Relative clauses', drillPillar: 'all' },
  { key: 'comparatives_superlatives', label: 'Comparatives and superlatives', drillPillar: 'all' },
  { key: 'reported_speech', label: 'Reported speech', drillPillar: 'all' },
  { key: 'word_order', label: 'Word order', drillPillar: 'inversion' },
  { key: 'gerunds_infinitives', label: 'Gerunds and infinitives', drillPillar: 'all' },
];

export const GRAMMAR_PILLARS = [
  { id: 'all', label: 'All topics' },
  { id: 'subject_verb_agreement', label: 'Subject-verb agreement' },
  { id: 'subjunctive', label: 'Subjunctive' },
  { id: 'inversion', label: 'Inversion' },
  { id: 'tenses', label: 'Tenses' },
  { id: 'prepositions', label: 'Prepositions' },
  { id: 'articles', label: 'Articles' },
  { id: 'conditionals', label: 'Conditionals' },
];

export const STARTING_LEVELS = [
  { id: 'beginner', label: 'Beginner', detail: 'Starting A1 foundations' },
  { id: 'daily', label: 'Daily user', detail: 'Comfortable around B1' },
  { id: 'confident', label: 'Confident', detail: 'Working at B2' },
  { id: 'fluent', label: 'Fluent', detail: 'Refining C1 precision' },
];

export const LEVEL_TO_ESTIMATE = {
  A1: 'beginner',
  A2: 'beginner',
  B1: 'daily',
  B2: 'confident',
  C1: 'fluent',
  C2: 'fluent',
};

export function formatSeconds(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}
