import crypto from "crypto";

export const COOKIE_NAME = "payroll_session";
export const SESSION_DURATION_SECONDS = 8 * 60 * 60;

export function createSessionToken() {
  return crypto.randomBytes(32).toString("hex");
}

export function hashSessionToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function getSessionToken(req) {
  const cookieHeader = req.headers.cookie || "";

  const cookies = Object.fromEntries(
    cookieHeader.split(";").map((cookie) => {
      const separatorIndex = cookie.indexOf("=");

      if (separatorIndex === -1) {
        return ["", ""];
      }

      const name = cookie.slice(0, separatorIndex).trim();
      const value = cookie.slice(separatorIndex + 1).trim();

      return [name, decodeURIComponent(value)];
    }),
  );

  return cookies[COOKIE_NAME] || null;
}

function getCookieOptions(req) {
  const isSecure = process.env.NODE_ENV === "production" || req.headers["x-forwarded-proto"] === "https";

  return ["HttpOnly", "Path=/", "SameSite=Lax", ...(isSecure ? ["Secure"] : [])];
}

export function setSessionCookie(req, res, token) {
  const cookie = [`${COOKIE_NAME}=${encodeURIComponent(token)}`, `Max-Age=${SESSION_DURATION_SECONDS}`, ...getCookieOptions(req)].join("; ");

  res.setHeader("Set-Cookie", cookie);
}

export function clearSessionCookie(req, res) {
  const cookie = [`${COOKIE_NAME}=`, "Max-Age=0", "Expires=Thu, 01 Jan 1970 00:00:00 GMT", ...getCookieOptions(req)].join("; ");

  res.setHeader("Set-Cookie", cookie);
}
