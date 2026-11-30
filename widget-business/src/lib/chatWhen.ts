import { getLang } from "./i18n";

/** A new date line goes over the reader's message when this much time has
 *  passed since the last stamped one, as a phone's messages app does. */
export const WHEN_GAP_MS = 15 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function capital(s: string, lang: string): string {
  return s ? s.charAt(0).toLocaleUpperCase(lang) + s.slice(1) : s;
}

/** The day and the time a message was sent, in the reader's language:
 *  Today, Yesterday, a weekday within the week, otherwise the date (with
 *  the year when it is not this one). Words come from Intl, so all four
 *  languages need no strings of their own. */
export function chatWhen(at: number, now: number = Date.now(), lang: string = getLang()): { day: string; time: string } {
  const days = Math.round((startOfDay(now) - startOfDay(at)) / DAY_MS);
  let day: string;
  if (days === 0 || days === 1) {
    day = capital(new Intl.RelativeTimeFormat(lang, { numeric: "auto" }).format(-days, "day"), lang);
  } else if (days > 1 && days < 7) {
    day = capital(new Intl.DateTimeFormat(lang, { weekday: "long" }).format(at), lang);
  } else {
    const sameYear = new Date(at).getFullYear() === new Date(now).getFullYear();
    day = new Intl.DateTimeFormat(lang, sameYear ? { day: "numeric", month: "long" } : { day: "numeric", month: "long", year: "numeric" }).format(at);
  }
  const time = new Intl.DateTimeFormat(lang, { hour: "numeric", minute: "2-digit" }).format(at);
  return { day, time };
}
