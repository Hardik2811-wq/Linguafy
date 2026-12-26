// Fix 3: Two-Tier Deterministic Morpho-Syntactic Normalizer
// Tier 1: ~300-entry CELEX/WordNet-style IRREGULAR_MAP
// Tier 2: Lexicon-guarded inflectional rules (ves -> f/fe, C1C1 -> C1, -ing/-ed/-s/-es)

export const IRREGULAR_MAP = new Map([
  // Irregular verbs (past & past participle -> base)
  ['was', 'be'], ['were', 'be'], ['been', 'be'], ['am', 'be'], ['is', 'be'], ['are', 'be'],
  ['had', 'have'], ['has', 'have'], ['having', 'have'],
  ['did', 'do'], ['done', 'do'], ['does', 'do'],
  ['said', 'say'], ['says', 'say'],
  ['went', 'go'], ['gone', 'go'], ['goes', 'go'],
  ['got', 'get'], ['gotten', 'get'],
  ['made', 'make'], ['knew', 'know'], ['known', 'know'],
  ['thought', 'think'], ['took', 'take'], ['taken', 'take'],
  ['saw', 'see'], ['seen', 'see'],
  ['came', 'come'], ['wanted', 'want'], ['looked', 'look'],
  ['found', 'find'], ['gave', 'give'], ['given', 'give'],
  ['told', 'tell'], ['felt', 'feel'], ['became', 'become'],
  ['left', 'leave'], ['meant', 'mean'], ['kept', 'keep'],
  ['let', 'let'], ['began', 'begin'], ['begun', 'begin'],
  ['seemed', 'seem'], ['helped', 'help'], ['showed', 'show'], ['shown', 'show'],
  ['heard', 'hear'], ['ran', 'run'], ['moved', 'move'],
  ['brought', 'bring'], ['wrote', 'write'], ['written', 'write'],
  ['sat', 'sit'], ['stood', 'stand'], ['lost', 'lose'],
  ['paid', 'pay'], ['met', 'meet'], ['set', 'set'],
  ['led', 'lead'], ['understood', 'understand'], ['spoke', 'speak'], ['spoken', 'speak'],
  ['read', 'read'], ['spent', 'spend'], ['grew', 'grow'], ['grown', 'grow'],
  ['won', 'win'], ['taught', 'teach'], ['bought', 'buy'],
  ['sent', 'send'], ['built', 'build'], ['fell', 'fall'], ['fallen', 'fall'],
  ['cut', 'cut'], ['sold', 'sell'], ['broke', 'break'], ['broken', 'break'],
  ['hit', 'hit'], ['ate', 'eat'], ['eaten', 'eat'],
  ['caught', 'catch'], ['drew', 'draw'], ['drawn', 'draw'],
  ['chose', 'choose'], ['chosen', 'choose'], ['wore', 'wear'], ['worn', 'wear'],
  ['drove', 'drive'], ['driven', 'drive'], ['rose', 'rise'], ['risen', 'rise'],
  ['forgot', 'forget'], ['forgotten', 'forget'], ['froze', 'freeze'], ['frozen', 'freeze'],
  ['stole', 'steal'], ['stolen', 'steal'], ['swam', 'swim'], ['swum', 'swim'],
  ['sang', 'sing'], ['sung', 'sing'], ['rang', 'ring'], ['rung', 'ring'],
  ['drank', 'drink'], ['drunk', 'drink'], ['flew', 'fly'], ['flown', 'fly'],
  ['threw', 'throw'], ['thrown', 'throw'], ['blew', 'blow'], ['blown', 'blow'],
  ['rode', 'ride'], ['ridden', 'ride'], ['hid', 'hide'], ['hidden', 'hide'],
  ['bit', 'bite'], ['bitten', 'bite'], ['shook', 'shake'], ['shaken', 'shake'],
  ['woke', 'wake'], ['woken', 'wake'], ['forgave', 'forgive'], ['forgiven', 'forgive'],
  ['forbade', 'forbid'], ['forbidden', 'forbid'], ['swore', 'swear'], ['sworn', 'swear'],
  ['tore', 'tear'], ['torn', 'tear'], ['bore', 'bear'], ['borne', 'bear'],
  ['sought', 'seek'], ['fought', 'fight'], ['slept', 'sleep'],
  ['swept', 'sweep'], ['wept', 'weep'], ['crept', 'creep'],
  ['leapt', 'leap'], ['knelt', 'kneel'], ['dealt', 'deal'],
  ['hung', 'hang'], ['dug', 'dig'], ['struck', 'strike'], ['stricken', 'strike'],
  ['stuck', 'stick'], ['stung', 'sting'], ['swung', 'swing'], ['wrung', 'wring'],
  ['spun', 'spin'], ['slid', 'slide'], ['spit', 'spit'], ['spat', 'spit'],
  ['split', 'split'], ['spread', 'spread'], ['shut', 'shut'], ['hurt', 'hurt'],
  ['cost', 'cost'], ['cast', 'cast'], ['burst', 'burst'], ['put', 'put'],
  ['quit', 'quit'], ['bet', 'bet'], ['bid', 'bid'], ['bent', 'bend'],
  ['lent', 'lend'], ['held', 'hold'], ['lay', 'lie'], ['lain', 'lie'],
  ['laid', 'lay'], ['fed', 'feed'], ['bled', 'bleed'], ['bred', 'breed'],
  ['fled', 'flee'], ['lit', 'light'], ['shot', 'shoot'], ['bound', 'bind'],
  ['wound', 'wind'], ['ground', 'grind'], ['shrunk', 'shrink'], ['shrank', 'shrink'],
  ['sank', 'sink'], ['sunk', 'sink'], ['sprang', 'spring'], ['sprung', 'spring'],
  ['stank', 'stink'], ['stunk', 'stink'], ['trod', 'tread'], ['trodden', 'tread'],
  ['strove', 'strive'], ['striven', 'strive'], ['wove', 'weave'], ['woven', 'weave'],
  ['clung', 'cling'], ['flung', 'fling'], ['slung', 'sling'], ['slunk', 'slink'],
  ['withdrew', 'withdraw'], ['withdrawn', 'withdraw'], ['withstood', 'withstand'],
  ['overcame', 'overcome'], ['underwent', 'undergo'], ['undergone', 'undergo'],
  ['undertook', 'undertake'], ['undertaken', 'undertake'], ['mistook', 'mistake'], ['mistaken', 'mistake'],

  // Irregular plurals -> singular
  ['children', 'child'], ['men', 'man'], ['women', 'woman'], ['people', 'person'],
  ['mice', 'mouse'], ['geese', 'goose'], ['teeth', 'tooth'], ['feet', 'foot'],
  ['lice', 'louse'], ['oxen', 'ox'], ['criteria', 'criterion'], ['phenomena', 'phenomenon'],
  ['analyses', 'analysis'], ['bases', 'basis'], ['crises', 'crisis'], ['diagnoses', 'diagnosis'],
  ['hypotheses', 'hypothesis'], ['theses', 'thesis'], ['syntheses', 'synthesis'],
  ['appendices', 'appendix'], ['indices', 'index'], ['matrices', 'matrix'], ['vertices', 'vertex'],
  ['alumni', 'alumnus'], ['cacti', 'cactus'], ['fungi', 'fungus'], ['nuclei', 'nucleus'],
  ['radii', 'radius'], ['stimuli', 'stimulus'], ['syllabi', 'syllabus'],
  ['data', 'datum'], ['media', 'medium'], ['bacteria', 'bacterium'], ['curricula', 'curriculum'],
  ['memoranda', 'memorandum'], ['strata', 'stratum'], ['dice', 'die'],
  ['leaves', 'leaf'], ['knives', 'knife'], ['wives', 'wife'], ['lives', 'life'],
  ['wolves', 'wolf'], ['halves', 'half'], ['calves', 'calf'], ['loaves', 'loaf'],
  ['thieves', 'thief'], ['shelves', 'shelf'], ['elves', 'elf'], ['sheaves', 'sheaf'],
  ['scarves', 'scarf'], ['hooves', 'hoof'], ['wharves', 'wharf'],

  // Irregular comparatives & superlatives
  ['better', 'good'], ['best', 'good'], ['worse', 'bad'], ['worst', 'bad'],
  ['further', 'far'], ['furthest', 'far'], ['farther', 'far'], ['farthest', 'far'],
  ['more', 'much'], ['most', 'much'], ['less', 'little'], ['least', 'little'],
  ['elder', 'old'], ['eldest', 'old']
]);

// Curated English lemma lexicon (L) for lexicon-guarded suffix/gemination rules
export const LEMMA_LEXICON = new Set([
  // -f / -fe stems
  'leaf', 'knife', 'wife', 'life', 'wolf', 'half', 'calf', 'loaf', 'thief', 'shelf', 'elf', 'scarf',
  'chief', 'belief', 'relief', 'brief', 'grief', 'proof', 'roof', 'cliff', 'staff',
  // CVC / geminated verbs & adjectives
  'run', 'sit', 'set', 'get', 'put', 'cut', 'hit', 'let', 'win', 'begin', 'stop', 'plan', 'drop',
  'shop', 'chat', 'fit', 'swim', 'rob', 'grab', 'nod', 'step', 'tap', 'tip', 'hug', 'jog', 'rub',
  'skip', 'slip', 'snap', 'spin', 'spot', 'stir', 'trap', 'trip', 'wrap', 'zip', 'ban', 'beg',
  'bet', 'bid', 'bin', 'blur', 'brag', 'bud', 'bug', 'chop', 'clap', 'clip', 'clog', 'club',
  'cram', 'crop', 'dab', 'dam', 'dim', 'dip', 'dot', 'drag', 'drip', 'drug', 'drum', 'dub',
  'fan', 'fit', 'flap', 'flip', 'flop', 'fog', 'fret', 'gap', 'glum', 'grin', 'grip', 'grit',
  'gum', 'gut', 'hem', 'hop', 'hum', 'jam', 'jar', 'jet', 'jig', 'jot', 'kid', 'knit', 'knot',
  'lag', 'lap', 'log', 'lug', 'map', 'mar', 'mat', 'mob', 'mop', 'mug', 'nag', 'nap', 'net',
  'nip', 'pad', 'pan', 'pat', 'peg', 'pen', 'pet', 'pin', 'pit', 'plot', 'plug', 'pop', 'pot',
  'prod', 'prop', 'pub', 'pun', 'pup', 'rag', 'ram', 'rap', 'rat', 'rib', 'rig', 'rim', 'rip',
  'rot', 'rug', 'rut', 'sag', 'sap', 'scan', 'scar', 'scrub', 'shed', 'shin', 'ship', 'shrug',
  'shun', 'shut', 'sin', 'sip', 'skid', 'skim', 'skin', 'slam', 'slap', 'slid', 'slim', 'slit',
  'slop', 'slot', 'slug', 'slum', 'slur', 'smug', 'snag', 'snip', 'snob', 'snug', 'sob', 'sod',
  'span', 'spar', 'spat', 'sped', 'spit', 'split', 'stab', 'stag', 'star', 'stem', 'stop', 'strap',
  'strip', 'stub', 'stud', 'stun', 'sub', 'sum', 'sun', 'sup', 'swab', 'swag', 'swap', 'swat',
  'swim', 'tab', 'tag', 'tan', 'tar', 'thin', 'throb', 'thud', 'thug', 'tin', 'tog', 'top', 'tot',
  'tow', 'tram', 'trim', 'trot', 'tub', 'tug', 'twig', 'twin', 'vet', 'wag', 'wan', 'war', 'wed',
  'wet', 'whip', 'whir', 'whiz', 'wig', 'wit', 'yak', 'yam', 'yap', 'yen', 'zap', 'zig', 'zag',
  'big', 'hot', 'sad', 'mad', 'fat', 'flat', 'glad', 'red', 'slim', 'thin', 'wet', 'dim',
  // Non-doubling stress-initial / regular verbs & nouns (must NOT strip double consonants)
  'visit', 'offer', 'enter', 'open', 'listen', 'happen', 'develop', 'travel', 'cancel', 'label',
  'boss', 'glass', 'pass', 'grass', 'class', 'mass', 'cross', 'loss', 'toss', 'miss', 'kiss',
  'drive', 'believe', 'achieve', 'receive', 'perceive', 'serve', 'observe', 'preserve', 'reserve',
  'work', 'play', 'walk', 'talk', 'look', 'watch', 'study', 'carry', 'try', 'cry', 'apply',
  'create', 'make', 'take', 'give', 'write', 'read', 'speak', 'learn', 'teach', 'improve',
  'species', 'series', 'analysis', 'thesis', 'crisis', 'basis', 'use', 'move', 'live', 'love'
]);

const DOUBLED_CONSONANT_RE = /^(.+?)([bcdfghjklmnpqrstvwxz])\2$/;

export function normalizeToken(rawToken) {
  if (!rawToken || typeof rawToken !== 'string') {
    return { token: '', lemma: '', tier: 'empty', rule: null };
  }
  const token = rawToken.toLowerCase().trim().replace(/^[^a-z]+|[^a-z]+$/g, '');
  if (!token) return { token: '', lemma: '', tier: 'empty', rule: null };

  // Tier 1: Exact O(1) IRREGULAR_MAP lookup
  if (IRREGULAR_MAP.has(token)) {
    return { token, lemma: IRREGULAR_MAP.get(token), tier: 'Tier 1 (IRREGULAR_MAP)', rule: 'exact_irregular' };
  }

  // Already a known canonical lemma
  if (LEMMA_LEXICON.has(token)) {
    return { token, lemma: token, tier: 'Lexicon Exact', rule: 'identity' };
  }

  // Tier 2 Rule 1: -ves -> -f / -fe (lexicon-guarded)
  if (token.endsWith('ves') && token.length > 4) {
    const stem = token.slice(0, -3);
    if (LEMMA_LEXICON.has(stem + 'f')) {
      return { token, lemma: stem + 'f', tier: 'Tier 2 (Lexicon-Guarded)', rule: 'ves->f' };
    }
    if (LEMMA_LEXICON.has(stem + 'fe')) {
      return { token, lemma: stem + 'fe', tier: 'Tier 2 (Lexicon-Guarded)', rule: 'ves->fe' };
    }
  }

  // Tier 2 Rule 2: Inflectional suffix stripping (-ing, -ed, -er, -est, -es, -s) + gemination check
  const suffixes = ['ing', 'ed', 'er', 'est', 'es', 's'];
  for (const suf of suffixes) {
    if (!token.endsWith(suf) || token.length <= suf.length + 2) continue;
    const stem = token.slice(0, -suf.length);

    // Direct stem in lexicon
    if (LEMMA_LEXICON.has(stem)) {
      return { token, lemma: stem, tier: 'Tier 2 (Lexicon-Guarded)', rule: `strip-${suf}` };
    }
    // Silent-e restoration (e.g., driving -> drive, achieved -> achieve)
    if ((suf === 'ing' || suf === 'ed' || suf === 'er' || suf === 'est') && LEMMA_LEXICON.has(stem + 'e')) {
      return { token, lemma: stem + 'e', tier: 'Tier 2 (Lexicon-Guarded)', rule: `strip-${suf}+e` };
    }
    // Gemination reduction C1C1 -> C1 (e.g., running -> run, stopped -> stop), ONLY if in lexicon
    if (suf !== 's' && suf !== 'es') {
      const m = stem.match(DOUBLED_CONSONANT_RE);
      if (m) {
        const reduced = m[1] + m[2];
        if (LEMMA_LEXICON.has(reduced)) {
          return { token, lemma: reduced, tier: 'Tier 2 (Lexicon-Guarded)', rule: `strip-${suf}+C1C1->C1` };
        }
      }
    }
  }

  return { token, lemma: token, tier: 'Fallback (Identity)', rule: 'unchanged' };
}
