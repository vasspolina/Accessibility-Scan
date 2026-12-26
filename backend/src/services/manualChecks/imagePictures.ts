/**
 * Which images on a page are the same picture, and which different pictures
 * carry the same description.
 *
 * A state team's own site passed an automated scan while a logo and an
 * illustration carried the same two-sentence description. No rule can see
 * that: each image has a description, and each description is a good one for
 * one of the two. So the review of descriptions says where it happens.
 *
 * One picture served in several sizes shares its description correctly, and
 * those copies differ in their address. The size is taken out of an address
 * before two are compared. A bare number that may be a width or may be a
 * product ("/1200/main.jpg", "kettle-640.jpg") leaves the two undecided:
 * they stay two rows, and nothing is said about them.
 */

interface Described {
  alt: string | null;
  src: string;
}

const SIZE_WORDS = "thumb|thumbnail|small|medium|large|xsmall|xlarge|xs|sm|md|lg|xl|xxl|mobile|tablet|desktop|phone|retina|hero|full|scaled|original|landscape|portrait";
const SIZE_TOKEN = new RegExp(
  "(?:^|[-_@.,])(?:" +
    `\\d{2,4}x\\d{0,4}|x\\d{2,4}|\\d{2,4}(?:w|h|px)|[wh]_?\\d{2,4}|\\d(?:\\.\\d)?x|${SIZE_WORDS}` +
    ")(?=$|[-_@.,])",
  "gi"
);
/** A folder that is nothing but instructions to an image service:
 *  "width=400,quality=80", "w_400,h_300,c_fill", "resize:fit:400:300". */
const RESIZER = /^(?:(?:[a-z]{1,12}=[^,]+|(?:w|h|c|q|f|g|ar|dpr|fl|e)_[\w.:-]+|(?:resize|rs|fit|size|width|height|quality|q|w|h):[\w.:-]+)(?:,|$))+$/i;

/** A bare number that may be a width in pixels, and may be anything else. */
function mayBeWidth(digits: string): boolean {
  const n = Number(digits);
  return n >= 100 && n <= 4096 && (n % 10 === 0 || n % 8 === 0 || n === 375 || n === 414 || n === 1366);
}

function address(src: string): string {
  // An image service that takes the picture's address as a parameter.
  const inner = /[?&](?:url|src|image)=([^&#]+)/i.exec(src);
  if (inner) {
    try {
      return decodeURIComponent(inner[1]);
    } catch {
      return inner[1];
    }
  }
  return src;
}

/** The address without its size, its query and its file type. */
function pictureKey(src: string): string {
  if (/^data:/i.test(src)) return src;
  const path = address(src.trim())
    .split(/[?#]/)[0]
    .replace(/^(?:https?:)?\/\/[^/]+/i, "")
    .replace(/\.(?:jpe?g|png|webp|avif|gif|svg)$/i, "");
  return path
    .split("/")
    .filter((part, i, all) => part && (i === all.length - 1 || !RESIZER.test(part)))
    .map((part) => {
      let before = part;
      let after = part.replace(SIZE_TOKEN, "");
      while (after !== before) {
        before = after;
        after = after.replace(SIZE_TOKEN, "");
      }
      return after;
    })
    .filter(Boolean)
    .join("/")
    .toLowerCase();
}

/** The same with every number that may be a width taken out: two addresses
 *  that still differ are two pictures. */
function looseKey(src: string): string {
  const key = pictureKey(src);
  return key.startsWith("data:") ? key : key.replace(/(^|[-_/])(\d{3,4})(?=$|[-_/])/g, (whole, sep, digits) => (mayBeWidth(digits) ? sep : whole));
}

const sameWords = (alt: string | null) => (alt ?? "").replace(/\s+/g, " ").trim().replace(/[.!\s]+$/, "").toLowerCase();

/** The first image of each picture with a given description. */
export function groupByPicture<T extends Described>(images: readonly T[]): T[] {
  const seen = new Set<string>();
  return images.filter((img) => {
    const key = `${pictureKey(img.src)}\n${sameWords(img.alt)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** For each image whose description, of three words or more, is also on a
 *  different picture: that description, and how many other pictures have it. */
export function sharedDescriptions<T extends Described>(images: readonly T[]): Map<T, { key: string; others: number }> {
  const byWords = new Map<string, T[]>();
  for (const img of images) {
    const words = sameWords(img.alt);
    if (words.split(" ").length < 3) continue;
    byWords.set(words, [...(byWords.get(words) ?? []), img]);
  }
  const out = new Map<T, { key: string; others: number }>();
  for (const [key, group] of byWords) {
    for (const img of group) {
      const mine = looseKey(img.src);
      const others = new Set(group.map((other) => looseKey(other.src)).filter((k) => k !== mine)).size;
      if (others > 0) out.set(img, { key, others });
    }
  }
  return out;
}
