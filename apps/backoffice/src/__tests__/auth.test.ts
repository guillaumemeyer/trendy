import { describe, expect, test } from "bun:test";
import {
  clearSessionCookie,
  getSession,
  parseCookies,
  sessionCookie,
  verifySessionToken,
} from "../auth.js";

/** Build a fake PB-style JWT (unverified signature, readable payload). */
function makeToken(email: string, role: string, exp: number): string {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = btoa(JSON.stringify({ email, role, exp, iat: Math.floor(Date.now() / 1000) }));
  return `${header}.${payload}.signature`;
}

describe("session cookies", () => {
  test("parseCookies extracts cookie pairs", () => {
    const req = new Request("http://localhost/", {
      headers: { cookie: "a=1; b=hello%20world; c=" },
    });
    const cookies = parseCookies(req);
    expect(cookies.get("a")).toBe("1");
    expect(cookies.get("b")).toBe("hello world");
    expect(cookies.get("c")).toBe("");
  });

  test("sessionCookie sets httpOnly + SameSite=Lax + path", () => {
    const header = sessionCookie("tok123");
    expect(header).toContain("trendy_session=tok123");
    expect(header).toContain("HttpOnly");
    expect(header).toContain("SameSite=Lax");
    expect(header).toContain("Path=/");
  });

  test("clearSessionCookie expires the cookie", () => {
    expect(clearSessionCookie()).toContain("Max-Age=0");
  });
});

describe("verifySessionToken", () => {
  test("accepts an unexpired token", () => {
    const token = makeToken(
      "admin@trendy.example.com",
      "super_user",
      Math.floor(Date.now() / 1000) + 3600,
    );
    const session = verifySessionToken(token);
    expect(session?.email).toBe("admin@trendy.example.com");
    expect(session?.role).toBe("super_user");
  });

  test("rejects an expired token", () => {
    const token = makeToken(
      "admin@trendy.example.com",
      "super_user",
      Math.floor(Date.now() / 1000) - 10,
    );
    expect(verifySessionToken(token)).toBeNull();
  });

  test("rejects malformed tokens", () => {
    expect(verifySessionToken("")).toBeNull();
    expect(verifySessionToken("not-a-jwt")).toBeNull();
    expect(verifySessionToken("a.b")).toBeNull();
    expect(verifySessionToken("a.b.c")).toBeNull(); // payload not valid JSON
  });

  test("getSession reads the cookie from a request", () => {
    const token = makeToken(
      "admin@trendy.example.com",
      "super_user",
      Math.floor(Date.now() / 1000) + 3600,
    );
    const req = new Request("http://localhost/", {
      headers: { cookie: sessionCookie(token).split(";")[0]! },
    });
    expect(getSession(req)?.email).toBe("admin@trendy.example.com");
  });

  test("getSession returns null without a cookie", () => {
    expect(getSession(new Request("http://localhost/"))).toBeNull();
  });
});
