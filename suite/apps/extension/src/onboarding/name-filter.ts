const LEET: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '8': 'b',
  '9': 'g',
  '@': 'a',
  $: 's',
  '!': 'i',
  '|': 'i',
  '+': 't',
  '(': 'c',
  '€': 'e',
  '£': 'l',
};

// Matched inside the squashed text ("f u-c_k" -> "fuck"), so long, unambiguous stems only.
const STEMS = [
  'fuck',
  'shit',
  'bitch',
  'cunt',
  'nigg',
  'fagg',
  'whore',
  'slut',
  'pussy',
  'penis',
  'vagina',
  'bastard',
  'asshole',
  'arsehole',
  'dickhead',
  'cocksuck',
  'blowjob',
  'handjob',
  'jackoff',
  'wanker',
  'twat',
  'retard',
  'spastic',
  'tranny',
  'chink',
  'kike',
  'gook',
  'nazi',
  'hitler',
  'rapist',
  'molest',
  'pedo',
  'porn',
  'horny',
  'boner',
  'dildo',
  'testicle',
  'bollock',
  'milf',
  'incest',
  'cumshot',
  'jizz',
  'kkk',
  'bukkake',
  'hentai',
  'motherf',
  'bullshit',
  'dumbass',
  'jackass',
  'smackass',
  'faggot',
  'nigga',
];

// Short words that also sit inside innocent names (Cassie, Dickson, Sexton), so whole words only.
const WORDS = [
  'ass',
  'arse',
  'cum',
  'dick',
  'cock',
  'sex',
  'fag',
  'tit',
  'tits',
  'dyke',
  'homo',
  'rape',
  'raped',
  'damn',
  'piss',
  'crap',
  'fu',
  'fck',
  'fuk',
  'sht',
  'btch',
  'wtf',
  'stfu',
  'kys',
  'nig',
  'thot',
  'balls',
  'poop',
  'lesbo',
  'pimp',
  'skank',
  'tard',
  'negro',
  'paki',
  'wop',
  'dago',
  'cracker',
  'honky',
  'nsfw',
];

// Each letter may repeat ("fuuuck"); stems also tolerate a stray vowel swap via the leet map.
const spread = (word: string) => [...word].map((letter) => `${letter}+`).join('');
const STEM_PATTERN = new RegExp(STEMS.map(spread).join('|'));
const WORD_PATTERN = new RegExp(`(?:^| )(?:${WORDS.map(spread).join('|')})(?: |$)`);

/** Lowercase, strip accents, undo leetspeak; letters only, single spaces. */
function normalize(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\p{M}\p{Cf}]/gu, '')
    .toLowerCase()
    .replace(/[0-9@$!|+(€£]/g, (char) => LEET[char] ?? char)
    .replace(/[^a-z]+/g, ' ')
    .trim();
}

/** `false` when the name contains profanity, slurs, or sexual/hateful terms, even disguised. */
export function isNameAllowed(value: string): boolean {
  const spaced = normalize(value);
  const squashed = spaced.replace(/ /g, '');
  return !(STEM_PATTERN.test(squashed) || WORD_PATTERN.test(spaced));
}

export const NAME_REJECTED_MESSAGE = 'Please choose a different name.';
