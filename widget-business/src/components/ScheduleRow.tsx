import { useEffect, useId, useState } from "react";
import { Button } from "./Button";
import { Input } from "./Input";
import { Select } from "./Select2";
import { t } from "../lib/strings";
import { getLang } from "../lib/i18n";
import {
  createSchedule,
  deleteSchedule,
  fetchSchedules,
  setScheduleEnabled,
  ScanError,
  type Schedule,
  type SchedulerStatus,
} from "../api/scanClient";

/**
 * Scheduled scans, as one row of the run's settings.
 *
 * The server has had schedules since the third audit; until now they were
 * reachable only with curl. This is the screen: for the page just
 * scanned, the schedule that exists — next run, last score, pause, delete
 * — or a form to make one. Shown only for a saved scan, because a schedule
 * belongs to an account.
 *
 * What the server warns about is shown, never swallowed: a scheduler that
 * is off, or a notify address on a server without mail, would otherwise be
 * a schedule that looks alive and never does anything.
 */
/** A function, not a constant: t() reads the language when called, and a
 *  module-level list froze the labels in whatever language loaded first. */
const everyOptions = (): Array<{ value: string; label: string }> => [
  { value: "24", label: t("Every day") },
  { value: "168", label: t("Every week") },
  { value: "6", label: t("Every 6 hours") },
];

/** The frequency label ("Every day") sits mid-sentence after "Runs", so it
 *  is lowercased there. Not in German: nouns keep their capital, and
 *  lowercasing "Jeden Tag" gave "jeden tag". */
function midSentence(label: string): string {
  return getLang() === "de" ? label : label.toLowerCase();
}

function sameUrl(a: string, b: string): boolean {
  try {
    const x = new URL(a), y = new URL(b);
    x.hash = ""; y.hash = "";
    return x.toString().replace(/\/$/, "") === y.toString().replace(/\/$/, "");
  } catch {
    return a === b;
  }
}

export function ScheduleRow({ apiBase, url }: { apiBase: string; url: string }) {
  const id = useId();
  const [all, setAll] = useState<Schedule[] | null>(null);
  const [status, setStatus] = useState<SchedulerStatus | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [every, setEvery] = useState("24");
  const [email, setEmail] = useState("");

  async function load() {
    try {
      const r = await fetchSchedules(apiBase);
      setAll(r.schedules);
      setStatus(r.scheduler);
    } catch (err) {
      setError(err instanceof ScanError ? err.message : t("Couldn't load the schedules."));
    }
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiBase, url]);

  const mine = all?.find((s) => sameUrl(s.url, url)) ?? null;

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await createSchedule(apiBase, { url, everyHours: Number(every), notifyEmail: email.trim() || undefined });
      setWarnings(r.warnings ?? []);
      await load();
    } catch (err) {
      setError(err instanceof ScanError ? err.message : t("Couldn't create the schedule."));
    } finally {
      setBusy(false);
    }
  }
  // A failure is shown, never swallowed: the delete above failed silently
  // once and the row kept showing a schedule that was still there.
  async function toggle() {
    if (!mine) return;
    setBusy(true);
    setError(null);
    try {
      await setScheduleEnabled(apiBase, mine.id, !mine.enabled);
      await load();
    } catch (err) {
      setError(err instanceof ScanError ? err.message : t("Couldn't change the schedule."));
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!mine) return;
    setBusy(true);
    setError(null);
    try {
      await deleteSchedule(apiBase, mine.id);
      setWarnings([]);
      await load();
    } catch (err) {
      setError(err instanceof ScanError ? err.message : t("Couldn't delete the schedule."));
    } finally {
      setBusy(false);
    }
  }

  const when = (iso: string) => new Date(iso).toLocaleString(getLang() === "en" ? "en-GB" : getLang(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="a11y-settings-row">
      <span className="a11y-settings-label" id={`${id}-label`}>
        {t("Scheduled scans")}
      </span>
      {error && (
        <p className="a11y-settings-state" role="alert">
          {error}
        </p>
      )}
      {all === null && !error && <span className="a11y-settings-state">{t("Loading…")}</span>}
      {mine ? (
        <>
          <span className="a11y-settings-state">
            {mine.enabled ? `${t("Runs")} ${midSentence(everyOptions().find((o) => o.value === String(mine.everyHours))?.label ?? `${mine.everyHours} h`)}. ` : `${t("Paused.")} `}
            {mine.lastRunAt
              ? `${t("Last run")} ${when(mine.lastRunAt)}${mine.lastScore !== null ? `, ${t("score")} ${mine.lastScore}` : ""}. `
              : `${t("Not run yet.")} `}
            {mine.enabled ? `${t("Next run")} ${when(mine.nextRunAt)}.` : ""}
            {mine.lastError ? ` ${t("Last run failed:")} ${mine.lastError}` : ""}
            {mine.notifyEmail ? ` ${t("Emails")} ${mine.notifyEmail} ${t("if the score drops or a new finding appears.")}` : ""}
          </span>
          {status && !status.enabled && <span className="a11y-settings-state">{t("The scheduler is off on this server, so this schedule will not run.")}</span>}
          {status && mine.notifyEmail && !status.mail && <span className="a11y-settings-state">{t("Mail is not set up on this server. No email will be sent.")}</span>}
          <div className="a11y-manual-form-actions">
            <Button variant="secondary" size="sm" onClick={toggle} disabled={busy}>
              {mine.enabled ? t("Pause") : t("Resume")}
            </Button>
            <Button variant="ghost" size="sm" onClick={remove} disabled={busy}>
              {t("Delete the schedule")}
            </Button>
          </div>
        </>
      ) : all !== null ? (
        <form className="a11y-manual-form a11y-schedule-form" onSubmit={create} aria-labelledby={`${id}-label`}>
          <span className="a11y-settings-state">{t("Scan this page on a schedule. The latest score shows here. Add your email to hear when the score drops or a new finding appears.")}</span>
          <Select id={`${id}-every`} label={t("How often")} options={everyOptions()} value={every} onChange={(e) => setEvery(e.target.value)} />
          <Input
            id={`${id}-email`}
            label={t("Email me if the score drops or a new finding appears (optional)")}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            inputProps={{ autoComplete: "email" }}
          />
          {warnings.map((w) => (
            <span key={w} className="a11y-settings-state">{w}</span>
          ))}
          <div className="a11y-manual-form-actions">
            <Button variant="secondary" size="sm" type="submit" disabled={busy}>
              {busy ? t("Saving…") : t("Schedule it")}
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
