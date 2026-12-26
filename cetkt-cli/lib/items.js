export const QUIZ_ITEMS = [
  // Conditionals
  { id: 'cond_1', skill: 'conditionals', difficulty: -1.1, question: 'If it rains tomorrow, we ___ at home.', options: ['will stay', 'would stayed', 'stayed', 'staying'], answer: 0 },
  { id: 'cond_2', skill: 'conditionals', difficulty: -0.3, question: 'If I ___ you, I would accept the offer immediately.', options: ['was', 'were', 'am', 'be'], answer: 1 },
  { id: 'cond_3', skill: 'conditionals', difficulty: 0.6, question: 'Had she known about the delay, she ___ earlier.', options: ['would leave', 'will have left', 'would have left', 'had left'], answer: 2 },
  { id: 'cond_4', skill: 'conditionals', difficulty: 1.3, question: 'Were the committee ___ the proposal, funding would begin in Q3.', options: ['approve', 'to approve', 'approved', 'approving'], answer: 1 },

  // Tenses
  { id: 'tens_1', skill: 'tenses', difficulty: -1.0, question: 'She ___ in London since 2019.', options: ['lives', 'has lived', 'is living', 'lived'], answer: 1 },
  { id: 'tens_2', skill: 'tenses', difficulty: -0.2, question: 'By the time we arrived, the train ___ already ___.', options: ['has / left', 'had / left', 'was / leaving', 'did / leave'], answer: 1 },
  { id: 'tens_3', skill: 'tenses', difficulty: 0.7, question: 'This time next year, they ___ the bridge for three years.', options: ['will build', 'will have been building', 'are building', 'built'], answer: 1 },
  { id: 'tens_4', skill: 'tenses', difficulty: 1.4, question: 'Scarcely ___ the report when the server crashed.', options: ['he had saved', 'had he saved', 'did he saved', 'he saved'], answer: 1 },

  // Articles
  { id: 'art_1', skill: 'articles', difficulty: -0.9, question: 'He is ___ honest engineer who works at ___ university.', options: ['a / an', 'an / a', 'an / an', 'the / an'], answer: 1 },
  { id: 'art_2', skill: 'articles', difficulty: 0.0, question: '___ Mount Everest is the highest peak in ___ Himalayas.', options: ['The / the', '— / the', 'A / —', 'The / —'], answer: 1 },
  { id: 'art_3', skill: 'articles', difficulty: 0.8, question: 'She plays ___ violin in ___ orchestra formed last spring.', options: ['the / an', '— / the', 'a / an', 'the / —'], answer: 0 },

  // Prepositions
  { id: 'prep_1', skill: 'prepositions', difficulty: -0.8, question: 'The meeting has been postponed ___ Friday.', options: ['until', 'since', 'during', 'at'], answer: 0 },
  { id: 'prep_2', skill: 'prepositions', difficulty: 0.1, question: 'She is adept ___ resolving complex disputes.', options: ['in', 'at', 'on', 'for'], answer: 1 },
  { id: 'prep_3', skill: 'prepositions', difficulty: 0.9, question: 'The outcome is contingent ___ regulatory approval.', options: ['of', 'to', 'upon', 'with'], answer: 2 },

  // Modals
  { id: 'mod_1', skill: 'modals', difficulty: -0.7, question: 'You ___ wear a seatbelt; it is the law.', options: ['might', 'must', 'could', 'would'], answer: 1 },
  { id: 'mod_2', skill: 'modals', difficulty: 0.2, question: 'He ___ have forgotten; I reminded him ten minutes ago.', options: ['mustn’t', 'can’t', 'shouldn’t', 'wouldn’t'], answer: 1 },
  { id: 'mod_3', skill: 'modals', difficulty: 1.1, question: 'You ___ have told me earlier—now it is too late to reschedule.', options: ['must', 'might', 'needn’t', 'would'], answer: 1 },

  // Passive Voice
  { id: 'pas_1', skill: 'passive_voice', difficulty: -0.6, question: 'The letter ___ yesterday morning.', options: ['was delivered', 'delivered', 'is delivered', 'has delivered'], answer: 0 },
  { id: 'pas_2', skill: 'passive_voice', difficulty: 0.4, question: 'The new policy ___ by the board right now.', options: ['is reviewing', 'is being reviewed', 'was reviewed', 'reviews'], answer: 1 },
  { id: 'pas_3', skill: 'passive_voice', difficulty: 1.2, question: 'He is said ___ three languages fluently.', options: ['to speak', 'speaking', 'spoken', 'to be spoken'], answer: 0 },
];

export const WRITING_PROMPTS = [
  {
    id: 'ielts_1',
    title: 'Remote Work & Urban Cities (IELTS Task 2)',
    prompt: 'Some people believe remote work will permanently reduce the need for large office districts in cities. To what extent do you agree or disagree?',
  },
  {
    id: 'ielts_2',
    title: 'AI in Education (IELTS Task 2)',
    prompt: 'Artificial intelligence tutors are increasingly used in schools. Discuss the advantages and disadvantages of relying on AI for personalized learning.',
  },
  {
    id: 'ielts_3',
    title: 'Quick Calibration Paragraph (30–80 words)',
    prompt: 'Write a short paragraph describing a technical challenge you solved recently and what you would have done differently if you had more time.',
  },
];
