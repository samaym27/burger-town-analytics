import { createHash, randomBytes, randomUUID } from "node:crypto";

const week = 7 * 86400;
const hash = (value) => createHash("sha256").update(value).digest("hex");
const sessionKey = (value) => "sessions/" + hash(value) + ".json";
const cookie = (key, value, age) =>
  `__Host-bt-${key}=${value}; Max-Age=${age}; Path=/; Secure; HttpOnly; SameSite=Lax`;
const token = () => randomBytes(32).toString("base64url");
function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
function readCookie(req, key) {
  const found = (req.headers.cookie || "").match(
    new RegExp("(?:^|; *)__Host-bt-" + key + "=([a-zA-Z0-9_-]{43})(?:;|$)"),
  );
  return found?.[1];
}
const allowed = new Set([
  "from",
  "to",
  "kind",
  "settlement",
  "category",
  "outlet",
]);
export function cleanQuery(raw) {
  if (typeof raw !== "string" || raw.length > 2200)
    fail(400, "Invalid filter selection.");
  const out = new URLSearchParams();
  for (const [key, value] of new URLSearchParams(raw))
    if (allowed.has(key) && value.length <= 100) out.append(key, value);
  return out.toString();
}
export function accountHandler({ storage, verify, clientId }) {
  return async function account(req, res) {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    try {
      if (req.method !== "GET" && req.method !== "POST")
        fail(405, "Unsupported method.");
      if (
        req.method === "POST" &&
        (req.headers.origin !== "https://" + req.headers.host ||
          !req.headers["content-type"]?.startsWith("application/json"))
      )
        fail(403, "Use the dashboard to make this change.");
      const body = req.method === "POST" ? req.body || {} : {};
      const current = readCookie(req, "session");
      if (body.action === "login") {
        if (!clientId) fail(503, "Google sign-in has not been configured.");
        const nonce = readCookie(req, "nonce");
        if (
          !nonce ||
          typeof body.credential !== "string" ||
          body.credential.length > 8000
        )
          fail(401, "Start Google sign-in again.");
        let claims;
        try {
          claims = await verify(body.credential, clientId);
        } catch {
          fail(401, "Google could not verify this sign-in.");
        }
        if (
          !claims?.sub ||
          claims.nonce !== nonce ||
          claims.email_verified !== true
        )
          fail(401, "Google could not verify this sign-in.");
        const id = token();
        await storage.write(
          sessionKey(id),
          {
            owner: hash("google:" + claims.sub),
            email: claims.email,
            expires: Date.now() + week * 1000,
          },
          { ttlDays: 8 },
        );
        res.setHeader("Set-Cookie", [
          cookie("session", id, week),
          cookie("nonce", "", 0),
        ]);
        return res.status(200).json({ ok: true });
      }
      if (body.action === "logout") {
        if (current) await storage.remove(sessionKey(current));
        res.setHeader("Set-Cookie", cookie("session", "", 0));
        return res.status(200).json({ ok: true });
      }
      const record = current
        ? (await storage.read(sessionKey(current)))?.data
        : null;
      if (!record || record.expires <= Date.now()) {
        if (req.method === "POST")
          fail(401, "Sign in to save views to your Google account.");
        let nonce = readCookie(req, "nonce") || token();
        const cookies = clientId ? [cookie("nonce", nonce, 600)] : [];
        if (current) cookies.push(cookie("session", "", 0));
        if (cookies.length) res.setHeader("Set-Cookie", cookies);
        return res
          .status(200)
          .json({
            user: null,
            clientId: clientId || null,
            nonce: clientId ? nonce : null,
          });
      }
      const path = "views/" + record.owner + ".json";
      const saved = await storage.read(path);
      const views = saved?.data || [];
      const revision = saved?.etag || "";
      if (req.method === "GET")
        return res.status(200).json({ user: record.email, views, revision });
      if (body.revision !== revision)
        fail(409, "These views changed in another tab. Refresh and try again.");
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (
        (body.action === "create" || body.action === "rename") &&
        (!name || name.length > 80)
      )
        fail(400, "Use a name between 1 and 80 characters.");
      if (body.action === "create") {
        if (views.length >= 100)
          fail(400, "You have 100 saved views. Remove one to add another.");
        views.push({ id: randomUUID(), name, query: cleanQuery(body.query) });
      } else {
        if (!["rename", "delete"].includes(body.action))
          fail(400, "Unknown action.");
        const index = views.findIndex((v) => v.id === body.id);
        if (index < 0) fail(404, "This view could not be found.");
        if (body.action === "rename") views[index].name = name;
        else views.splice(index, 1);
      }
      const next = await storage.write(
        path,
        views,
        revision ? { ifMatch: revision } : {},
      );
      return res
        .status(200)
        .json({ user: record.email, views, revision: next.etag });
    } catch (err) {
      const conflict =
        err?.name === "BlobPreconditionFailedError" ||
        /already exists/i.test(err?.message || "");
      const status = conflict
        ? 409
        : Number.isInteger(err.status) && err.status >= 400 && err.status < 500
          ? err.status
          : 503;
      return res
        .status(status)
        .json({
          error: conflict
            ? "Another change was saved first. Refresh and retry."
            : status === 503
              ? "Account storage is temporarily unavailable."
              : err.message,
        });
    }
  };
}
