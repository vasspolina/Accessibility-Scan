/**
 * Signing the command in, so it can scan a page behind a login.
 *
 * Two ways, the same two the hosted scanner takes (services/auth/
 * authenticate.ts): the cookies of a session somebody already opened, or an
 * account and the address of its sign-in form.
 *
 * The secrets come from the environment and from nowhere else. A flag is
 * kept in shell history, shown to every user of the machine by `ps`, and
 * printed by a CI log that echoes its commands. Only what is not secret (the
 * form's address, the selectors of its fields) is an option.
 *
 * Nothing here prints a secret, and no message quotes what was in the
 * variables: a parser's own error message quotes its input.
 */
import { authSchema } from "./routes/authSchema.js";
import { assertSafeUrl, UnsafeUrlError } from "./middleware/ssrfGuard.js";
import { authenticate, AuthError, redact, type AuthConfig, type CookieAuth, type FormAuth } from "./services/auth/authenticate.js";
import { captureSession } from "./services/auth/session.js";
import { withPage } from "./services/render/browserPool.js";

export interface SignIn {
  auth: CookieAuth | FormAuth;
  /** The sign-in form's address. Always there for a form sign-in; with
   *  cookies it is how a page that bounces back to the form is recognised. */
  loginUrl?: string;
}

export interface SignInOptions {
  loginUrl?: string;
  usernameSelector?: string;
  passwordSelector?: string;
  submitSelector?: string;
}

const COOKIES_FORM =
  'A11Y_COOKIES must be written "name=value; name2=value2", or as a JSON list of {"name","value","domain","path"}.';

/** A Cookie header's text, or a JSON list, as cookies. Null when neither. */
export function parseCookies(text: string): CookieAuth["cookies"] | null {
  const raw = text.trim();
  let listed: unknown;
  if (raw.startsWith("[")) {
    try {
      listed = JSON.parse(raw);
    } catch {
      return null;
    }
  } else {
    const pairs = raw
      .replace(/^cookie:/i, "")
      .split(";")
      .map((pair) => pair.trim())
      .filter(Boolean);
    if (pairs.some((pair) => pair.indexOf("=") < 1)) return null;
    listed = pairs.map((pair) => {
      // At the first "=": a value may hold more of them (base64 ends in one).
      const at = pair.indexOf("=");
      return { name: pair.slice(0, at).trim(), value: pair.slice(at + 1).trim() };
    });
  }
  const checked = authSchema.safeParse({ kind: "cookies", cookies: listed });
  return checked.success && checked.data.kind === "cookies" ? checked.data.cookies : null;
}

/**
 * The sign-in a run was given, from its options and its environment.
 *
 * Every half-given sign-in is an error and never a run that quietly scans
 * signed out. That is how it goes wrong in a pipeline: a secret that is not
 * set reaches the job as an empty string, the login page is what gets
 * scanned, and the build is green.
 */
export function readSignIn(options: SignInOptions, env: NodeJS.ProcessEnv): { signIn?: SignIn } | { error: string } {
  const { loginUrl, usernameSelector, passwordSelector, submitSelector } = options;
  const selectors = [usernameSelector, passwordSelector, submitSelector].some((s) => s !== undefined);
  const cookies = env.A11Y_COOKIES;
  const username = env.A11Y_USERNAME;
  const password = env.A11Y_PASSWORD;

  if (loginUrl !== undefined) {
    let parsed: URL | null = null;
    try {
      parsed = new URL(loginUrl);
    } catch {
      // Refused below.
    }
    if (!parsed || !/^https?:$/.test(parsed.protocol)) {
      return { error: "--login-url takes the http or https address of the sign-in form." };
    }
  }

  if (cookies !== undefined) {
    if (!cookies.trim()) {
      return { error: "A11Y_COOKIES is set and empty, so the run would scan signed out. Fill it, or unset it to scan signed out." };
    }
    if (username || password) {
      return { error: "Give one sign-in: A11Y_COOKIES, or A11Y_USERNAME and A11Y_PASSWORD." };
    }
    if (selectors) {
      return { error: "--username-selector, --password-selector and --submit-selector are for a form sign-in, and A11Y_COOKIES is set." };
    }
    const parsed = parseCookies(cookies);
    if (!parsed) return { error: COOKIES_FORM };
    return { signIn: { auth: { kind: "cookies", cookies: parsed }, ...(loginUrl ? { loginUrl } : {}) } };
  }

  if (loginUrl === undefined) {
    if (username !== undefined || password !== undefined) {
      return { error: "A11Y_USERNAME and A11Y_PASSWORD need --login-url <url>, the address of the sign-in form." };
    }
    if (selectors) {
      return { error: "--username-selector, --password-selector and --submit-selector need --login-url <url>." };
    }
    return {};
  }
  if (!username || !password) {
    return {
      error: "--login-url needs an account in A11Y_USERNAME and A11Y_PASSWORD, or a session in A11Y_COOKIES. They are read from the environment only.",
    };
  }
  return {
    signIn: {
      auth: {
        kind: "form",
        loginUrl,
        username,
        password,
        ...(usernameSelector ? { usernameSelector } : {}),
        ...(passwordSelector ? { passwordSelector } : {}),
        ...(submitSelector ? { submitSelector } : {}),
      },
      loginUrl,
    },
  };
}

/** Everything in a sign-in that must not appear in a message. */
export function secretsOf(signIn: SignIn): string[] {
  return signIn.auth.kind === "cookies"
    ? signIn.auth.cookies.map((c) => c.value)
    : [signIn.auth.password, signIn.auth.username];
}

/** An error's message with the sign-in taken out of it. A browser's error
 *  quotes what it was given, a cookie or a password included. */
export function safeMessage(err: unknown, signIn?: SignIn): string {
  const message = err instanceof Error ? err.message : String(err);
  return signIn ? redact(message, secretsOf(signIn)) : message;
}

/**
 * The session every page of the run is scanned with. The form is filled
 * once, whatever the number of pages: see services/auth/session.ts.
 */
export async function openSession(signIn: SignIn, firstPage: string): Promise<AuthConfig> {
  if (signIn.auth.kind === "form") {
    // authenticate() holds the form's address to the hosted scanner's guard,
    // which refuses localhost and private addresses. Asked here first so the
    // person is told that, and what does work there.
    try {
      await assertSafeUrl(signIn.auth.loginUrl);
    } catch (err) {
      if (!(err instanceof UnsafeUrlError)) throw err;
      throw new AuthError(
        `The sign-in form's address was refused. ${err.message} A form sign-in works on public addresses only. On localhost or a private address, sign in with a browser and give its cookies in A11Y_COOKIES.`
      );
    }
  }
  return captureSession(signIn.auth, firstPage);
}

/** What a page showed when it was opened. */
export interface PageSight {
  landedUrl: string;
  title: string;
  /** Password fields a visitor can see. */
  passwordFields: number;
}

export type Look = (url: string, session?: AuthConfig) => Promise<PageSight>;

// A page load and a short wait, for a script that sends a signed-out visitor
// to the form after the page has loaded. The waits are the render's own.
const LOOK_BUDGET_MS = 50_000;

const lookInBrowser: Look = (url, session) =>
  withPage(
    async (page) => {
      if (session) await authenticate(page, session, url);
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 40_000 });
      await page.waitForLoadState("networkidle", { timeout: 3_000 }).catch(() => {});
      return {
        landedUrl: page.url(),
        title: await page.title(),
        passwordFields: await page.locator('input[type="password"]:visible').count(),
      };
    },
    LOOK_BUDGET_MS,
    session?.kind === "session" ? session.state : undefined
  );

const LOGIN_PATH = /\/(log[-_]?in|sign[-_]?in|sso|oauth2?|auth|anmelden|anmeldung|connexion|iniciar[-_]sesion)(\/|\.|$)/i;
const LOGIN_HOST = /^(login|signin|auth|sso|idp?|accounts?)\./i;

const pathOf = (url: URL) => url.pathname.replace(/\/+$/, "") || "/";
/** One address, whatever its query string: a form's often carries the page
 *  to go back to, or a value made for that visit. */
const samePage = (a: URL, b: URL) => a.hostname === b.hostname && pathOf(a) === pathOf(b);

/**
 * Refuses a page that the sign-in did not open.
 *
 * A session that expired, or an account that may not see the page, does not
 * fail by itself. The site answers with its sign-in form and status 200, the
 * form is scanned, and it often scores well. So each page is opened once
 * with the session before it is scanned, and a sign-in form in its place is
 * a failed scan.
 *
 * Moved to another address that is the form's, or that shows a password
 * field: signed out. A password field at the page's own address can be the
 * sign-in form shown in place, or the page itself (change your password),
 * so the page is opened again with no session. The same title and the same
 * fields both times means the session changed nothing.
 */
export async function assertSignedIn(
  url: string,
  session: AuthConfig,
  loginUrl?: string,
  look: Look = lookInBrowser
): Promise<void> {
  const asked = new URL(url);
  const form = loginUrl ? new URL(loginUrl) : null;
  // The form itself, named by the person who runs the scan.
  if (form && samePage(asked, form)) return;

  const seen = await look(url, session);
  const landed = new URL(seen.landedUrl);
  if (!samePage(landed, asked)) {
    const onForm =
      seen.passwordFields > 0 ||
      (form !== null && samePage(landed, form)) ||
      (LOGIN_PATH.test(landed.pathname) && !LOGIN_PATH.test(asked.pathname)) ||
      (LOGIN_HOST.test(landed.hostname) && landed.hostname !== asked.hostname);
    if (onForm) {
      throw new AuthError(
        "The page sent the scanner to a sign-in form, so it was not scanned. The session may have expired, or the account may not have access to this page."
      );
    }
    return;
  }
  if (seen.passwordFields === 0) return;
  const without = await look(url);
  if (
    without.passwordFields === seen.passwordFields &&
    without.title === seen.title &&
    samePage(new URL(without.landedUrl), landed)
  ) {
    throw new AuthError(
      "The page shows the same password form with the sign-in as without it, so it was not scanned as a signed-in page. The session may have expired. If this form is the page you want, scan it in a run with no sign-in."
    );
  }
}
