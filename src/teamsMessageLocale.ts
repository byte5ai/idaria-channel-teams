/**
 * The language a person wrote a Teams message in, for the texts the channel
 * itself says before the agent answers (the pace acknowledgement).
 *
 * Teams' `activity.locale` is the language of the person's Teams client, not
 * of what they wrote: a German message from an English client came with
 * `en-US`, and the acknowledgement was English while the answer was German.
 * The agent answers in the language of the message (idaria ADR-0220), so the
 * acknowledgement follows the message too and uses the client locale only
 * when the message shows no language ("?", a name, a link).
 *
 * The rule mirrors the kernel's `detectAnswerLocale` (idaria ADR-0331,
 * `harness-agent-runtime/src/answerLanguage.ts`): frequent function words of
 * each language, counted outside code, links and markup; deterministic, no
 * model call (ADR-0021). It lives here because a plugin takes runtime values
 * only from the channel SDK, not from the agent runtime package.
 */

/** Fewer function words than this is a name, a number or a table, not prose. */
const MIN_FUNCTION_WORDS = 3;
/** Enough when the text shows no word of the other language. */
const MIN_SOLE_LANGUAGE_WORDS = 2;
/** One language must clearly lead; a mixed text keeps the client locale. */
const DOMINANCE_RATIO = 2;

// Words that are frequent in one language and do not occur as words in the
// other (no "in", "an", "was", "will", "so", "also", "man", "am").
const GERMAN_FUNCTION_WORDS: ReadonlySet<string> = new Set([
  'der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer',
  'und', 'oder', 'aber', 'nicht', 'ist', 'sind', 'wird', 'werden', 'wurde', 'wurden',
  'ich', 'du', 'sie', 'wir', 'ihr', 'ihnen', 'dich', 'mich', 'mir', 'dir', 'uns',
  'mit', 'für', 'auf', 'von', 'zu', 'zum', 'zur', 'im', 'auch', 'noch', 'nur',
  'wie', 'wenn', 'dass', 'kann', 'können', 'gibt', 'hier', 'bitte', 'diese', 'dieser',
  'dieses', 'sich', 'bei', 'nach', 'aus', 'über', 'keine', 'kein', 'habe', 'haben',
]);

const ENGLISH_FUNCTION_WORDS: ReadonlySet<string> = new Set([
  'the', 'a', 'and', 'or', 'but', 'not', 'is', 'are', 'were', 'be', 'been',
  'i', 'you', 'we', 'they', 'he', 'she', 'it', 'your', 'our', 'their', 'my',
  'with', 'for', 'on', 'of', 'to', 'at', 'from', 'by', 'this', 'that', 'these', 'those',
  'there', 'here', 'what', 'which', 'when', 'if', 'can', 'could', 'would', 'should',
  'have', 'has', 'had', 'do', 'does', 'did', 'please', 'about', 'any', 'no', 'yes',
]);

/** `de` or `en` when the message clearly shows one of them, else `undefined`. */
export function teamsMessageLocale(text: string | undefined): 'de' | 'en' | undefined {
  if (!text) return undefined;
  const prose = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`\n]*`/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    // Teams mentions (`<at>Mira</at>`) and other markup: the tag and a
    // mentioned name say nothing about the language.
    .replace(/<at>[^<]*<\/at>/gi, ' ')
    .replace(/<[^>\n]+>/g, ' ')
    .toLowerCase();
  const words = prose.match(/[a-zäöüß]+/g) ?? [];
  let de = 0;
  let en = 0;
  // A lone "a" or "I" is as often a label ("Raum A") as an English word.
  let enWords = 0;
  for (const word of words) {
    if (GERMAN_FUNCTION_WORDS.has(word)) de += 1;
    else if (ENGLISH_FUNCTION_WORDS.has(word)) {
      en += 1;
      if (word.length > 1) enWords += 1;
    }
  }
  if (de === 0 && enWords >= MIN_SOLE_LANGUAGE_WORDS) return 'en';
  if (en === 0 && de >= MIN_SOLE_LANGUAGE_WORDS) return 'de';
  if (de + en < MIN_FUNCTION_WORDS) return undefined;
  if (en >= de * DOMINANCE_RATIO) return 'en';
  if (de >= en * DOMINANCE_RATIO) return 'de';
  return undefined;
}
