// The hosting gateway establishes identity before requests reach this Worker.
const dashboards = {
  pages: "https://samaym27.github.io/burger-town-analytics/",
  vercel: "https://burger-town-analytics.vercel.app/",
};
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
function page(body, status = 200) {
  const style =
    "*{box-sizing:border-box}body{background:#f5f6f1;color:#20382f;font:16px/1.5 system-ui;margin:0}main{max-width:650px;margin:8vh auto;padding:30px;background:white;border:1px solid #dce2d9;border-radius:18px}h1{line-height:1.12;letter-spacing:-.055em;font-size:38px}p{color:#4b5c53}a{color:#245f46}form{margin:12px 0}label{display:grid;gap:5px}input,button,.cta{font:inherit;padding:10px;border-radius:7px;border:1px solid #aab9ae}button,.cta{background:#214536;color:white;cursor:pointer;text-decoration:none;display:inline-block}.row{border-top:1px solid #e2e6de;padding:14px 0}.row form{display:flex;gap:8px;flex-wrap:wrap}.row input{min-width:0;max-width:100%}.rename input{flex:1}small{font-weight:700;color:#5d7064}footer{margin-top:28px;display:flex;justify-content:space-between} @media(max-width:620px){main{margin:16px;padding:20px}h1{font-size:32px}}";
  return new Response(
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Saved views Â· Burger Town</title><style>' +
      style +
      "</style><main><small>BURGER TOWN</small><h1>Saved views</h1>" +
      body +
      "</main></html>",
    {
      status,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "private, no-store",
        "referrer-policy": "no-referrer",
        "x-content-type-options": "nosniff",
        "content-security-policy":
          "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      },
    },
  );
}
const keys = new Set([
  "from",
  "to",
  "outlet",
  "kind",
  "settlement",
  "category",
]);
function filterString(raw) {
  const q = new URLSearchParams();
  for (const [k, v] of new URLSearchParams(String(raw || "").slice(0, 2400)))
    if (keys.has(k) && v.length <= 90) q.append(k, v);
  return q.toString();
}
const hidden = (name, v) =>
  '<input type="hidden" name="' + name + '" value="' + esc(v) + '">';
async function ownerPrefix(user) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(user),
  );
  return (
    [...new Uint8Array(digest)]
      .map((n) => n.toString(16).padStart(2, "0"))
      .join("") + "/"
  );
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/") return page("Page unavailable.", 404);
    const user = request.headers.get("oai-authenticated-user-id");
    const q = filterString(url.searchParams.get("view"));
    const site = url.searchParams.get("site") === "vercel" ? "vercel" : "pages";
    const link = (query) => dashboards[site] + (query ? "?" + query : "");
    const returnTo = "/?" + new URLSearchParams({ site, view: q });
    if (!user) {
      if (request.method !== "GET") return page("Sign in to save a view.", 401);
      return page(
        '<p>Sign in to save the filters you use most and reopen them on another device.</p><a class="cta" target="_top" href="/signin-with-chatgpt?return_to=' +
          encodeURIComponent(returnTo) +
          '">Sign in with ChatGPT</a><footer><a href="' +
          esc(link(q)) +
          '">Return to dashboard</a></footer>',
      );
    }
    const prefix = await ownerPrefix(user);
    if (request.method === "POST") {
      if (request.headers.get("Origin") !== url.origin)
        return page("Request origin could not be verified.", 403);
      const form = await request.formData(),
        op = form.get("op"),
        id = String(form.get("id") || ""),
        name = String(form.get("name") || "").trim();
      if (op === "create") {
        if (!name || name.length > 80)
          return page("Use a name between 1 and 80 characters.", 400);
        const rec = { name, query: filterString(form.get("query")) };
        await env.BUCKET.put(
          prefix + crypto.randomUUID(),
          JSON.stringify(rec),
          { customMetadata: rec },
        );
      } else {
        if (!["rename", "delete"].includes(op) || !/^[-0-9a-f]{36}$/.test(id))
          return page("Invalid action.", 400);
        const key = prefix + id,
          record = await env.BUCKET.get(key);
        if (!record) return page("View could not be found.", 404);
        if (op === "delete") await env.BUCKET.delete(key);
        else {
          if (!name || name.length > 80)
            return page("Use a name between 1 and 80 characters.", 400);
          const rec = { ...(await record.json()), name };
          const updated = await env.BUCKET.put(key, JSON.stringify(rec), {
            customMetadata: rec,
            onlyIf: { etagMatches: record.etag },
          });
          if (!updated)
            return page(
              "The view changed in another tab. Refresh and try again.",
              409,
            );
        }
      }
      return new Response(null, {
        status: 303,
        headers: { location: returnTo, "cache-control": "no-store" },
      });
    }
    if (request.method !== "GET") return page("Unsupported method.", 405);
    const all = [];
    let cursor;
    do {
      let batch = await env.BUCKET.list({
        prefix,
        cursor,
        include: ["customMetadata"],
      });
      all.push(...batch.objects);
      cursor = batch.truncated ? batch.cursor : undefined;
    } while (cursor);
    const saved = all
      .sort((a, b) =>
        a.customMetadata.name.localeCompare(b.customMetadata.name),
      )
      .map((rec) => {
        const id = rec.key.slice(prefix.length),
          name = esc(rec.customMetadata.name),
          query = rec.customMetadata.query;
        return (
          '<article class="row"><a href="' +
          esc(link(query)) +
          '"><strong>' +
          name +
          '</strong></a><form class="rename" method="post">' +
          hidden("op", "rename") +
          hidden("id", id) +
          '<input aria-label="New name for ' +
          name +
          '" required maxlength="80" name="name" value="' +
          name +
          '"><button>Rename</button></form><form method="post">' +
          hidden("op", "delete") +
          hidden("id", id) +
          "<button>Delete</button></form></article>"
        );
      })
      .join("");
    return page(
      '<p>Save the current dashboard filters to your account.</p><form method="post">' +
        hidden("op", "create") +
        hidden("query", q) +
        '<label>View name<input required maxlength="80" name="name" placeholder="e.g. Weekend delivery sales"></label><p><button>Save current view</button></p></form><h2>Your views</h2>' +
        (saved || "<p>No saved views yet.</p>") +
        '<footer><a href="' +
        esc(link(q)) +
        '">Return to dashboard</a><a target="_top" href="/signout-with-chatgpt?return_to=' +
        encodeURIComponent(returnTo) +
        '">Sign out</a></footer>',
    );
  },
};
