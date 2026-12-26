import { describe, it, expect } from "vitest";
import { assertSignedIn, openSession, parseCookies, readSignIn, safeMessage, type Look, type PageSight } from "../src/cliSignIn.js";
import { AuthError, type AuthConfig } from "../src/services/auth/authenticate.js";

/**
 * Signing the command in. Two promises are pinned: a secret is never in a
 * message, and a run that was meant to be signed in never scans signed out
 * without saying so.
 */

const FORM = { loginUrl: "https://shop.test/login" };
const ACCOUNT = { A11Y_USERNAME: "tester@shop.test", A11Y_PASSWORD: "hunter2-secret" };
const problem = (r: ReturnType<typeof readSignIn>) => ("error" in r ? r.error : null);

describe("readSignIn", () => {
  it("is nothing at all when nothing was given", () => {
    expect(readSignIn({}, {})).toEqual({});
  });

  it("reads an account from the environment and the form's address from the option", () => {
    expect(readSignIn({ ...FORM, submitSelector: "#go" }, ACCOUNT)).toEqual({
      signIn: {
        auth: { kind: "form", loginUrl: FORM.loginUrl, username: "tester@shop.test", password: "hunter2-secret", submitSelector: "#go" },
        loginUrl: FORM.loginUrl,
      },
    });
  });

  it("reads a session's cookies, with the form's address beside them when it is given", () => {
    expect(readSignIn({}, { A11Y_COOKIES: "sid=abc==; theme=dark" })).toEqual({
      signIn: { auth: { kind: "cookies", cookies: [{ name: "sid", value: "abc==" }, { name: "theme", value: "dark" }] } },
    });
    expect(readSignIn(FORM, { A11Y_COOKIES: "sid=abc" })).toMatchObject({ signIn: { loginUrl: FORM.loginUrl } });
  });

  it("refuses every half of a sign-in, so none of them scans signed out", () => {
    // A secret that is not set reaches a CI job as an empty string.
    expect(problem(readSignIn({}, { A11Y_COOKIES: "" }))).toContain("set and empty");
    expect(problem(readSignIn(FORM, {}))).toContain("A11Y_USERNAME and A11Y_PASSWORD");
    expect(problem(readSignIn(FORM, { A11Y_USERNAME: "me", A11Y_PASSWORD: "" }))).toContain("A11Y_PASSWORD");
    expect(problem(readSignIn({}, ACCOUNT))).toContain("--login-url");
    expect(problem(readSignIn({}, { A11Y_USERNAME: "", A11Y_PASSWORD: "" }))).toContain("--login-url");
    expect(problem(readSignIn({ submitSelector: "#go" }, {}))).toContain("--login-url");
    expect(problem(readSignIn({}, { ...ACCOUNT, A11Y_COOKIES: "sid=abc" }))).toContain("one sign-in");
    expect(problem(readSignIn({ passwordSelector: "#p" }, { A11Y_COOKIES: "sid=abc" }))).toContain("form sign-in");
    expect(problem(readSignIn({ loginUrl: "file:///etc/passwd" }, ACCOUNT))).toContain("http or https");
    expect(problem(readSignIn({ loginUrl: "login" }, ACCOUNT))).toContain("http or https");
  });

  it("quotes no part of a secret it could not read", () => {
    for (const cookies of ["s3cr3t-token", '[{"name":"sid","value":"s3cr3t-token"', '[{"value":"s3cr3t-token"}]', "=s3cr3t-token", "[]", ";"]) {
      const message = problem(readSignIn({}, { A11Y_COOKIES: cookies }));
      expect(message).toContain("name=value");
      expect(message).not.toContain("s3cr3t");
    }
  });
});

describe("parseCookies", () => {
  it("takes a Cookie header copied whole", () => {
    expect(parseCookies("Cookie: a=1; b=x=y;")).toEqual([{ name: "a", value: "1" }, { name: "b", value: "x=y" }]);
  });

  it("takes the list a browser extension exports, and keeps the domain", () => {
    expect(parseCookies('[{"name":"sid","value":"1","domain":".shop.test","path":"/","httpOnly":true}]')).toEqual([
      { name: "sid", value: "1", domain: ".shop.test", path: "/" },
    ]);
  });
});

describe("safeMessage", () => {
  it("takes the password, the account and the cookies out of a browser's error", () => {
    const form = readSignIn(FORM, ACCOUNT) as { signIn: Parameters<typeof safeMessage>[1] };
    expect(safeMessage(new Error('fill("hunter2-secret") for tester@shop.test'), form.signIn)).toBe('fill("[redacted]") for [redacted]');
    const cookies = readSignIn({}, { A11Y_COOKIES: "sid=long-session-id" }) as typeof form;
    expect(safeMessage("bad cookie long-session-id", cookies.signIn)).toBe("bad cookie [redacted]");
    expect(safeMessage("plain")).toBe("plain");
  });
});

describe("openSession", () => {
  it("says what works on localhost, where a form sign-in does not", async () => {
    const auth = { kind: "form" as const, loginUrl: "http://localhost:3000/login", username: "u", password: "hunter2-secret" };
    const failed = await openSession({ auth, loginUrl: auth.loginUrl }, "http://localhost:3000/account").catch((e) => e);
    expect(failed).toBeInstanceOf(AuthError);
    expect(failed.message).toContain("A11Y_COOKIES");
    expect(failed.message).not.toContain("hunter2");
  });

  it("hands cookies on as they are, for localhost as well", async () => {
    const auth = { kind: "cookies" as const, cookies: [{ name: "sid", value: "1" }] };
    expect(await openSession({ auth }, "http://localhost:3000/account")).toEqual(auth);
  });
});

describe("assertSignedIn", () => {
  const session: AuthConfig = { kind: "cookies", cookies: [{ name: "sid", value: "1" }] };
  const page = (landedUrl: string, passwordFields = 0, title = "Orders"): PageSight => ({ landedUrl, passwordFields, title });
  /** A browser that shows one thing with the session and another without. */
  const browser = (signedIn: PageSight, signedOut?: PageSight) => {
    const asked: string[] = [];
    const look: Look = async (_url, auth) => {
      asked.push(auth ? "with" : "without");
      if (!auth && !signedOut) throw new Error("not expected to look without the session");
      return auth ? signedIn : (signedOut as PageSight);
    };
    return { look, asked };
  };
  const ORDERS = "https://shop.test/orders";

  it("lets a page through that opened at its own address", async () => {
    const b = browser(page("https://shop.test/orders/?tab=all"));
    await expect(assertSignedIn(ORDERS, session, undefined, b.look)).resolves.toBeUndefined();
    expect(b.asked).toEqual(["with"]);
  });

  it("refuses a page that went to a sign-in form", async () => {
    for (const landed of [
      page("https://shop.test/welcome", 1),
      // An address first and the password on the next page.
      page("https://shop.test/login?next=/orders"),
      page("https://shop.test/users/sign_in"),
      page("https://login.shop.test/start"),
    ]) {
      await expect(assertSignedIn(ORDERS, session, undefined, browser(landed).look)).rejects.toThrow(/sent the scanner to a sign-in form/);
    }
  });

  it("knows the form by the address it was given, whatever that address is", async () => {
    const b = browser(page("https://shop.test/hello"));
    await expect(assertSignedIn(ORDERS, session, "https://shop.test/hello", b.look)).rejects.toBeInstanceOf(AuthError);
    await expect(assertSignedIn(ORDERS, session, undefined, b.look)).resolves.toBeUndefined();
  });

  it("lets an ordinary redirect through", async () => {
    const b = browser(page("https://www.shop.test/en/orders"));
    await expect(assertSignedIn(ORDERS, session, undefined, b.look)).resolves.toBeUndefined();
  });

  it("refuses a page that shows the same password form with the session as without", async () => {
    const form = page(ORDERS, 1, "Log in");
    const b = browser(form, page(`${ORDERS}?state=123`, 1, "Log in"));
    await expect(assertSignedIn(ORDERS, session, undefined, b.look)).rejects.toThrow(/same password form/);
    expect(b.asked).toEqual(["with", "without"]);
  });

  it("lets a signed-in page with a password field of its own through", async () => {
    const change = page("https://shop.test/account", 1, "Change your password");
    const asGuest = page("https://shop.test/account", 1, "Log in");
    await expect(assertSignedIn("https://shop.test/account", session, undefined, browser(change, asGuest).look)).resolves.toBeUndefined();
  });

  it("does not question the sign-in form when it is the page asked for", async () => {
    const b = browser(page("https://shop.test/login", 1));
    await expect(assertSignedIn("https://shop.test/login", session, "https://shop.test/login", b.look)).resolves.toBeUndefined();
    expect(b.asked).toEqual([]);
  });
});
