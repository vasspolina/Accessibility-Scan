import { describe, it, expect } from "vitest";
import { detectLanguage, countWords, type DetectedLanguage } from "../src/services/language/detectLanguage.js";
import { baseLanguage, languageQuestions } from "../src/services/language/languageQuestions.js";
import type { LanguageBlock } from "../src/services/language/collectLanguageBlocks.js";

// The detector's answers become questions put to a person. A wrong answer
// sends them to look at a brand name, so most of what is tested here is that
// it answers null.

const PROSE: Record<DetectedLanguage, string[]> = {
  en: [
    "The kettle is made of steel and it will last for more than ten years.",
    "You can return an item within thirty days if it has not been used.",
    "We started in a small workshop and we still repair every kettle that comes back to us.",
  ],
  de: [
    "Der Kessel ist aus Stahl und hält bei normalem Gebrauch mehr als zehn Jahre.",
    "Sie können die Ware innerhalb von dreißig Tagen zurückgeben, wenn sie nicht benutzt wurde.",
    "Wir haben in einer kleinen Werkstatt angefangen und reparieren noch heute jeden Kessel.",
  ],
  fr: [
    "La bouilloire est en acier et elle dure plus de dix ans avec un usage normal.",
    "Vous pouvez retourner un article dans les trente jours s'il n'a pas été utilisé.",
    "Nous avons commencé dans un petit atelier et nous réparons encore toutes les bouilloires.",
  ],
  es: [
    "La tetera es de acero y dura más de diez años con un uso normal en la cocina.",
    "Puede devolver un artículo en los treinta días siguientes si no se ha usado.",
    "Empezamos en un taller pequeño y todavía reparamos todas las teteras que nos llegan.",
  ],
  it: [
    "Il bollitore è di acciaio e dura più di dieci anni con un uso normale della cucina.",
    "Puoi restituire un articolo entro trenta giorni se non è stato ancora usato.",
    "Abbiamo iniziato in una piccola officina e ripariamo ancora tutti i bollitori che ci arrivano.",
  ],
  nl: [
    "De ketel is van staal en gaat bij normaal gebruik langer dan tien jaar mee.",
    "Je kunt een artikel binnen dertig dagen terugsturen als het nog niet is gebruikt.",
    "Wij zijn in een kleine werkplaats begonnen en repareren nog steeds elke ketel die bij ons terugkomt.",
  ],
  pt: [
    "A chaleira é de aço e dura mais de dez anos com um uso normal na cozinha.",
    "Você pode devolver um artigo em até trinta dias se ele não foi usado.",
    "Começamos em uma pequena oficina e ainda hoje consertamos todas as chaleiras que chegam.",
  ],
};

describe("detectLanguage", () => {
  for (const [language, passages] of Object.entries(PROSE)) {
    it.each(passages)(`${language}: %s`, (text) => {
      expect(detectLanguage(text)).toBe(language);
    });
  }

  it("reads a passage in capitals as it reads any other", () => {
    expect(detectLanguage(PROSE.de[0].toUpperCase())).toBe("de");
  });

  it.each([
    ["under eight words", "Der Kessel ist aus Stahl und gut."],
    ["nothing", ""],
    ["names of people", "Vincent van Gogh, Ludwig van Beethoven, Walter van der Meer, Jan de Vries, Anna de Boer"],
    ["names with capitals", "Los Angeles, La Paz, El Greco, Las Vegas, San Juan de los Reyes, Santa Cruz de la Sierra"],
    ["an address", "Kettle and Co, Rue de la Paix 12, 75002 Paris, France, Tel. +33 1 23 45 67 89"],
    ["a German address", "Kessel GmbH, Straße der Pariser Kommune 8, 10243 Berlin, Deutschland, info@kessel.example, www.kessel.example"],
    ["a title in capitals", "The Lord of the Rings: The Fellowship of the Ring by John Ronald Reuel Tolkien"],
    ["product names", "Bosch Siemens Philips Tefal KitchenAid Smeg WMF Russell Hobbs Breville Alessi"],
    ["code", "for (const x of list) { if (x.id === this.id) { return x.name; } } const y = map(list);"],
    ["a list of languages", "English Deutsch Français Español Italiano Nederlands Português Polski Svenska Dansk"],
    ["two languages by halves", "The kettle is made of steel and it lasts. Der Kessel ist aus Stahl und er hält lange."],
    ["a quotation inside a sentence", "He said that il ne faut pas vendre la peau de l'ours and then he left the room with his hat."],
    ["placeholder Latin", "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua."],
    ["Danish", "Kedlen er lavet af stål, og den holder i mere end ti år, hvis du passer på den."],
    ["Swedish", "Vattenkokaren är gjord av stål och den håller i mer än tio år om du tar hand om den."],
    ["Norwegian", "Kjelen er laget av stål, og den varer i mer enn ti år hvis du tar vare på den."],
    ["Catalan", "La tetera és d'acer i dura més de deu anys amb un ús normal a la cuina de casa."],
    ["Romanian", "Ceainicul este din oțel și ține mai mult de zece ani cu o folosire normală în bucătărie."],
    ["Polish", "Czajnik jest ze stali i przy normalnym używaniu wytrzyma ponad dziesięć lat w każdej kuchni."],
    ["Hungarian", "A vízforraló acélból van, és normál használat mellett több mint tíz évig is eltart."],
    ["Turkish", "Su ısıtıcısı çelikten yapılmıştır ve normal kullanımda on yıldan daha uzun süre dayanır, bu da çok iyi."],
    ["Afrikaans", "Die ketel is van staal gemaak en hy hou langer as tien jaar as jy dit nie laat val nie."],
    ["Greek", "Ο βραστήρας είναι από ατσάλι και κρατάει πάνω από δέκα χρόνια με κανονική χρήση."],
  ])("answers null for %s", (_name, text) => {
    expect(detectLanguage(text)).toBeNull();
  });

  it("counts words and not their parts", () => {
    expect(countWords("L'eau de l'atelier, e-readers and 12 kettles")).toBe(6);
  });
});

const block = (o: Partial<LanguageBlock> & { text: string }): LanguageBlock => ({
  selector: "main > p",
  words: countWords(o.text),
  lang: "en",
  fromPage: true,
  ...o,
});

describe("languageQuestions", () => {
  const english = PROSE.en.map((text, i) => block({ text, selector: `p:nth-of-type(${i + 1})` }));

  it("asks about a passage whose words are not in the language round it", () => {
    const q = languageQuestions([...english, block({ selector: "#quote", text: PROSE.fr[0] })]);
    expect(q.page).toBeUndefined();
    expect(q.parts).toEqual([{ selector: "#quote", text: PROSE.fr[0], declared: "en", attribute: "en", detected: "fr" }]);
  });

  it("says nothing about a passage marked with its own language", () => {
    expect(languageQuestions([...english, block({ selector: "#quote", text: PROSE.fr[0], lang: "fr", fromPage: false })]).parts).toEqual([]);
  });

  it("asks about a passage marked with the wrong one", () => {
    const q = languageQuestions([...english, block({ selector: "#quote", text: PROSE.es[0], lang: "fr-FR", fromPage: false })]);
    expect(q.parts).toMatchObject([{ selector: "#quote", declared: "fr", attribute: "fr-FR", detected: "es" }]);
  });

  it("asks once about a page marked with the wrong language, not once a paragraph", () => {
    const german = [...PROSE.de, ...PROSE.de].map((text) => block({ text }));
    const q = languageQuestions([...german, block({ selector: "#fr", text: PROSE.fr[0] })]);
    expect(q.page).toMatchObject({ declared: "en", detected: "de" });
    expect(q.page!.matching).toBeLessThan(q.page!.words);
    expect(q.parts.map((p) => p.selector)).toEqual(["#fr"]);
  });

  it("makes no claim about the whole page from a few words", () => {
    const q = languageQuestions([block({ selector: "#only", text: PROSE.de[0] })]);
    expect(q.page).toBeUndefined();
    expect(q.parts).toHaveLength(1);
  });

  it("makes no claim about a page written in two languages", () => {
    const q = languageQuestions([...english, ...english, ...PROSE.de.map((text) => block({ text }))]);
    expect(q.page).toBeUndefined();
  });

  it("leaves a missing or broken lang to the findings", () => {
    for (const lang of [null, "", "english", "und"]) {
      expect(baseLanguage(lang)).toBeNull();
      expect(languageQuestions(PROSE.de.map((text) => block({ text, lang })))).toEqual({ parts: [] });
    }
    expect(baseLanguage("EN_gb")).toBe("en");
  });

  it("does not question a language that reads like its neighbour", () => {
    expect(languageQuestions([block({ text: PROSE.es[0], lang: "ca" })]).parts).toEqual([]);
    expect(languageQuestions([block({ text: PROSE.de[0], lang: "gsw" })]).parts).toEqual([]);
    expect(languageQuestions([block({ text: PROSE.en[0], lang: "ca" })]).parts).toHaveLength(1);
  });
});
