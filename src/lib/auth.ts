// Minimal single-password gate. There are no user accounts — one shared
// password (env APP_PASSWORD) protects the whole app, which is all a personal
// single-user wardrobe needs. Works in both the Edge middleware and Node routes
// because it only uses the Web Crypto API.
export const SESSION_COOKIE = "drobe_session";

/** Deterministic session token derived from the password. */
export async function sessionToken(password: string): Promise<string> {
  const data = new TextEncoder().encode(`drobe:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
