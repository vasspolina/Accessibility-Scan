/**
 * Which of seven languages a passage is written in, or null when it is not
 * plain.
 *
 * What it reads is the short words every sentence is built with: articles,
 * prepositions, pronouns, forms of "to be". They are a third to a half of
 * running prose, they are few enough to list, and they do not turn up in
 * product names. What a passage is about never enters into it.
 *
 * It answers null far more readily than it answers. The one use of an answer
 * is a question put to a person ("the code says English, the words look
 * French"), and a question about a brand name, a street or a line of code
 * teaches the reader to skip the list. So:
 *   - fewer than eight words is null, whatever they are;
 *   - a passage of names is null: a function word written with a capital in
 *     the middle of a sentence (Los Angeles, Van Gogh) is part of a name, and
 *     outside German most other words written with capitals means a list of
 *     names or a title;
 *   - text in two languages is null: hardly any of its function words may
 *     be missing from the list of the language that fits best;
 *   - a neighbour that is not among the seven is null. Danish shares words
 *     with German, Catalan with Spanish, and placeholder Latin with French,
 *     so those are listed too, only to win and be answered with null.
 */

export type DetectedLanguage = "en" | "de" | "fr" | "es" | "it" | "nl" | "pt";

/** Under this a passage is a label, a name or a fragment. */
export const MIN_WORDS = 8;

const list = (words: string) => new Set(words.trim().split(/\s+/));

const WORDS: Record<DetectedLanguage, ReadonlySet<string>> = {
  en: list(`the and of to in is it that for was on are as with his her they be at this have from or had by but not
    what all were we when your can there an which their if will each about how up out them then she he many some so
    these would other into has more no its who been than our you my me do does did a i us only any where after before
    because between through over under while also could should am s t ll re ve don isn`),
  de: list(`der die das und ist in den von zu mit sich des auf für nicht ein eine einen einem einer eines im dem am an
    als auch es er sie wir ihr ich sind war waren wird werden wurde wurden hat haben bei aus nach um zum zur oder aber
    wie was wenn dass noch nur so über unter vor durch bis kann können uns unser unsere unseren unserer ihre ihren
    ihrem ihrer ihnen diese diesen dieser dieses diesem hier mehr sehr alle man vom beim ohne gegen zwischen weil du
    dein deine mich dich mir dir will wer wo also schon jetzt sein seine seinen keine kein keinen sowie damit s`),
  fr: list(`le la les l de des du d et en un une est que qu qui dans pour par sur pas plus ne n se s ce c cette ces au
    aux avec il elle ils elles nous vous je j on sont été être avoir a ont mais ou où comme si leur leurs son sa ses
    notre nos votre vos mon ma mes tout tous toute toutes sans sous entre chez très aussi après avant depuis lors y
    peut fait ainsi donc dont même m t était afin à lui sera pendant me te moi quand alors encore jusqu selon car toujours`),
  es: list(`el la los las de del y en un una unos unas que es se no por con para su sus al lo como más pero o este esta
    estos estas ese esa eso esto le les ha han hay fue son está están ser si sí sin sobre entre cuando muy también
    hasta desde donde todo todos toda todas nos nuestro nuestra nuestros nuestras tu tus mi mis me te yo él ella ellos
    usted ustedes porque qué cada otro otra otros puede pueden tiene tienen a e u era ya durante según todavía aún así nada siempre mismo misma años`),
  it: list(`il lo la i gli le l un uno una di a da in con su per tra fra e ed o che non è sono del dello della dei degli
    delle dell al allo alla ai agli alle all dal dalla dai dalle dall nel nello nella nei negli nelle nell sul sulla
    sui sulle sull si ci ne se come più ma anche questo questa questi queste quest quello quella suo sua suoi nostro
    nostra nostri nostre vostro vostra loro ha hanno essere stato stata era molto quando dove ogni tutto tutti tutte
    può possono perché d c n mi ti vi io noi voi lui lei senza dopo cui ancora sempre anni già fino`),
  nl: list(`de het een en van in is dat op te zijn met voor niet aan er om ook als maar bij uit door naar of dan nog
    wordt worden werd werden kan kunnen deze dit die hij zij ze we wij je jij u uw ik hun haar onze ons over tot heeft
    hebben had was waren zich geen meer wel zo al wat wie waar hoe tussen onder na per tegen zonder omdat toen veel
    moet moeten zal zullen jouw mijn alle alleen hier daar der den des ten ter s t`),
  pt: list(`o a os as um uma uns umas de do da dos das em no na nos nas e que é não para por com se mais como mas ao à
    aos às pelo pela pelos pelas seu sua seus suas ou ser são foi está estão tem têm há este esta estes estas esse
    essa isso isto ele ela eles elas nós nosso nossa nossos nossas você vocês eu me te lhe quando muito também até sem
    sobre entre já só onde todos todas todo toda cada pode podem porque depois desde sob num numa foram era nem ainda
    outro outra outros d sempre anos hoje`),
};

/** Languages this never names. One of them scoring as well as the best of
 *  the seven means the passage may be in it, and the answer is null. */
const NEIGHBOURS: ReadonlyArray<ReadonlySet<string>> = [
  // Danish and Norwegian
  list(`og i at det er en et den til på af av for med de der som ikke jeg vi du har var fra om kan skal vil eller men også
    blir bliver sig seg ble blev når efter etter ved over under mere mer din dit vores våre alle hvor hvad hva denne
    dette disse man`),
  // Swedish
  list(`och i att det som en på är av för med till den har de inte om ett men var jag vi du kan från eller så ska när där
    också vid din ditt våra vår efter över under utan alla denna detta dessa man`),
  // Catalan
  list(`el la els les l de del dels d i en un una que és per amb no es a al als o com més però són ha han hi ho seva seu
    nostra nostre també aquest aquesta aquests des fins sense quan on si se tots tot pel pels molt va ser entre cada
    s n`),
  // Galician
  list(`o a os as un unha de do da dos das en no na nos nas e que é non para por con se máis como ao aos á seu súa ou ser
    son foi está ten este esta nosa noso tamén ata sen sobre entre xa onde todos cada pode porque desde pola polo`),
  // Romanian
  list(`și în la de cu pe din este pentru care mai sau o un a al ale ai se nu ca că să sunt au fi fost prin după sa lui ei
    noi nostru cel cea cele dar iar acest această toate foarte le`),
  // Afrikaans
  list(`die en van het nie is n in vir wat met op te om aan dat hy sy ons hulle jou jy was word kan sal as ook maar deur by
    tot na uit hierdie daar nog so al sonder baie moet`),
  // Luxembourgish
  list(`den de an d ass vun fir mat op net sinn eng en déi dat ech mir dir hien si och wéi um beim vum zum bei no ze gëtt
    hunn huet awer oder keng keen`),
  // Polish, Czech and Croatian
  list(`i w na z do się nie to jest o że a po dla od jak ale oraz są lub przez tego co by czy ze jej jego tym za v se je s
    pro k si jsou nebo jako u da su ne koji što`),
  // Hungarian
  list(`a az és hogy nem is egy meg de van ez el ha csak még már vagy mint fel volt lesz ki be`),
  // Turkish
  list(`ve bir bu da de için ile o en çok daha ne var olarak gibi olan her ya ki mi`),
  // Indonesian and Malay
  list(`di dan yang ini itu untuk dengan dari pada ada tidak akan ke kami anda atau juga dalam oleh kita bisa`),
  // Latin, which on a web page is placeholder text
  list(`et in ut ad non est sed qui quis ex ea ab cum sit nec ac aut a de per si eu id esse sunt nisi dolor ipsum amet do te
    me tu lorem elit`),
];

/** Words of one list that are ordinary words, or parts of words, in another
 *  language. They count as function words and prove nothing alone. */
const PROVES_NOTHING = list("plus per son me non pour des");

const LANGUAGES = Object.keys(WORDS) as DetectedLanguage[];

/** Words found in one of the seven lists only. */
const ALONE = new Map<string, DetectedLanguage>();
{
  const owners = new Map<string, DetectedLanguage[]>();
  for (const language of LANGUAGES) for (const w of WORDS[language]) owners.set(w, [...(owners.get(w) ?? []), language]);
  for (const [w, of] of owners) if (of.length === 1 && !/^[a-z]$/.test(w) && !PROVES_NOTHING.has(w)) ALONE.set(w, of[0]);
}

interface Token {
  word: string;
  /** Written with a capital where a sentence does not start. */
  capital: boolean;
}

const SENTENCE_END = /[.!?:…]["'”’»)]*$/;
/** An address, a file, a version, a handle, a piece of code. */
const NOT_A_WORD = /[\d@#_/\\{}<>=$|~^*]|[\p{L}]\.[\p{L}]|\p{Ll}\p{Lu}/u;

function readWords(text: string): { tokens: Token[]; strange: number; pieces: number } {
  const pieces = text.split(/\s+/).filter((p) => /[\p{L}\d{}<>=]/u.test(p));
  const letters = text.replace(/[^\p{L}]/gu, "");
  const upper = letters.replace(/[^\p{Lu}]/gu, "").length;
  // A passage set in capitals says nothing about which words are names.
  const shouted = letters.length > 0 && upper / letters.length > 0.8;
  const tokens: Token[] = [];
  let strange = 0;
  pieces.forEach((piece, i) => {
    if (NOT_A_WORD.test(piece)) {
      strange += 1;
      return;
    }
    const starts = i === 0 || SENTENCE_END.test(pieces[i - 1]) || /^["'“„«‘(–-]/.test(piece);
    const words = piece.match(/[\p{L}\p{M}]+/gu) ?? [];
    words.forEach((w, at) => {
      tokens.push({ word: w.toLowerCase(), capital: !shouted && !(starts && at === 0) && /^\p{Lu}/u.test(w) });
    });
  });
  return { tokens, strange, pieces: pieces.length };
}

export function countWords(text: string): number {
  return (text.match(/[\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*/gu) ?? []).length;
}

export function detectLanguage(text: string): DetectedLanguage | null {
  if (countWords(text) < MIN_WORDS) return null;
  const { tokens, strange, pieces } = readWords(text);
  // A quarter of it is numbers, addresses or code: not a passage.
  if (tokens.length < MIN_WORDS || strange / pieces > 0.25) return null;

  const plain = tokens.filter((t) => !t.capital).map((t) => t.word);
  const hits = (words: ReadonlySet<string>) => plain.filter((w) => words.has(w)).length;

  const ranked = LANGUAGES.map((language) => ({ language, hits: hits(WORDS[language]) })).sort((a, b) => b.hits - a.hits);
  const best = ranked[0];
  const own = new Set(plain.filter((w) => ALONE.get(w) === best.language));
  const used = new Set(plain.filter((w) => WORDS[best.language].has(w)));

  // Nothing else fits as well.
  const rivals = [...ranked.slice(1).map((r) => r.hits), ...NEIGHBOURS.map(hits)];
  const closest = Math.max(...rivals);
  if (closest >= best.hits || (best.hits >= 20 && closest > best.hits * 0.9)) return null;

  // Enough of it is function words, and different ones. Two of them belong
  // to no other language here, or one does and the rest fit nothing else
  // nearly as well: Spanish shares most of its short words with a neighbour.
  if (best.hits / tokens.length < 0.25 || used.size < 3) return null;
  if (own.size < 2 && !(own.size === 1 && used.size >= 5 && best.hits >= closest * 1.4)) return null;

  // A second language in it. One word in five is let through, because "ten"
  // is a number in English and a preposition in Dutch.
  const foreign = plain.filter((w) => !WORDS[best.language].has(w) && LANGUAGES.some((l) => WORDS[l].has(w))).length;
  if (foreign > best.hits * 0.2) return null;

  // Names and titles. German writes every noun with a capital, so there the
  // test would throw out ordinary prose.
  if (best.language !== "de") {
    const content = tokens.filter((t) => !WORDS[best.language].has(t.word) || t.capital);
    if (content.length > 0 && content.filter((t) => t.capital).length / content.length > 0.5) return null;
  }
  return best.language;
}
