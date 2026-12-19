import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import type { Account } from "../../shared/protocol.ts";

const COOKIE = "oops_session";
const SIGNED_IN_FOR_MS = 30 * 24 * 60 * 60 * 1000;
const GOOGLE_KEYS = new URL("https://www.googleapis.com/oauth2/v3/certs");

interface AuthOptions {
  /** Null turns sign-in off: everyone may enter, as before accounts existed. */
  clientId: string | null;
  adminEmails: string[];
  /** Signs the cookies. Without one, everyone signs in again after each restart. */
  secret: string | null;
  /** Google's public keys; tests pass their own. */
  googleKeys?: JWTVerifyGetKey;
}

/** Who a visitor is, proven by Google and then remembered in a signed cookie. */
export class Auth {
  readonly clientId: string | null;
  private readonly admins: Set<string>;
  private readonly secret: string | Buffer;
  private readonly googleKeys: JWTVerifyGetKey;

  constructor({ clientId, adminEmails, secret, googleKeys }: AuthOptions) {
    this.clientId = clientId;
    this.admins = new Set(adminEmails.map((email) => email.trim().toLowerCase()).filter(Boolean));
    this.secret = secret ?? randomBytes(32);
    this.googleKeys = googleKeys ?? createRemoteJWKSet(GOOGLE_KEYS);
  }

  get required() {
    return this.clientId !== null;
  }

  isAdmin(email: string): boolean {
    return this.admins.has(email.toLowerCase());
  }

  /** Checks a Google ID token. Null unless Google issued it, to this site, recently, for a confirmed address. */
  async verifyGoogle(credential: string): Promise<Account | null> {
    if (this.clientId === null) return null;
    try {
      const { payload } = await jwtVerify(credential, this.googleKeys, {
        audience: this.clientId,
        issuer: ["https://accounts.google.com", "accounts.google.com"],
        algorithms: ["RS256"],
        requiredClaims: ["exp", "sub", "email"],
      });
      if (payload.email_verified !== true || typeof payload.email !== "string") return null;
      return this.account(payload.email, payload.name);
    } catch (err) {
      console.warn(`Refused a Google sign-in: ${(err as Error).message}`);
      return null;
    }
  }

  /** A Set-Cookie value that signs this account in. */
  signIn({ email, name }: Account, secure: boolean): string {
    const payload = Buffer.from(JSON.stringify({ email, name, until: Date.now() + SIGNED_IN_FOR_MS })).toString("base64url");
    return cookie(`${payload}.${this.sign(payload)}`, SIGNED_IN_FOR_MS / 1000, secure);
  }

  signOut(secure: boolean): string {
    return cookie("", 0, secure);
  }

  /** The account in a Cookie header. Null when absent, altered or too old. */
  fromCookies(header: string | undefined): Account | null {
    if (!this.required) return null;
    const value = header?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
    const [payload, signature, ...rest] = value?.split(".") ?? [];
    if (!payload || !signature || rest.length) return null;
    const given = Buffer.from(signature);
    const expected = Buffer.from(this.sign(payload));
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    const { email, name, until } = JSON.parse(Buffer.from(payload, "base64url").toString()) as { email: string; name: string; until: number };
    return until > Date.now() ? this.account(email, name) : null;
  }

  /** Admin status is looked up every time, never stored in the cookie, so removing an admin takes effect. */
  private account(email: string, name: unknown): Account {
    const address = email.toLowerCase();
    return { email: address, name: typeof name === "string" ? name.trim().slice(0, 80) : "", isAdmin: this.isAdmin(address) };
  }

  /** Signs text that is not a cookie. The colon cannot occur in a cookie's payload, so neither passes for the other. */
  seal(text: string): string {
    return this.sign(`seal:${text}`);
  }

  private sign(payload: string): string {
    return createHmac("sha256", this.secret).update(payload).digest("base64url");
  }
}

// Scripts cannot read it, and other sites cannot make a browser send it with a request that changes something.
const cookie = (value: string, maxAge: number, secure: boolean) =>
  `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
