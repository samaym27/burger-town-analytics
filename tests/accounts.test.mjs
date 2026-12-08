import { test } from "node:test";
import assert from "node:assert/strict";
import { accountHandler } from "../accounts/service.mjs";

function setup() {
  const files = new Map();
  const storage = {
    async read(k) {
      return structuredClone(files.get(k));
    },
    async write(k, data, { ifMatch }) {
      const existing = files.get(k);
      if (existing && existing.etag !== ifMatch)
        throw Object.assign(new Error("Stale"), {
          name: "BlobPreconditionFailedError",
        });
      const entry = {
        data: structuredClone(data),
        etag: String(Number(existing?.etag || 0) + 1),
      };
      files.set(k, entry);
      return entry;
    },
    async remove(k) {
      files.delete(k);
    },
  };
  const audience = "test.apps.googleusercontent.com";
  const app = accountHandler({
    storage,
    clientId: audience,
    async verify(credential, aud) {
      assert.equal(aud, audience);
      const [sub, nonce] = credential.split(":");
      if (sub === "invalid") throw Error("Invalid ID token");
      return { sub, nonce, email: sub + "@example.test", email_verified: true };
    },
  });
  const call = async (body, cookies = "", origin = "https://example.test") => {
    const res = {
      statusCode: 0,
      headers: {},
      setHeader(k, v) {
        this.headers[k] = v;
      },
      status(s) {
        this.statusCode = s;
        return this;
      },
      json(v) {
        this.data = v;
        return this;
      },
    };
    await app(
      {
        method: body ? "POST" : "GET",
        body,
        headers: {
          host: "example.test",
          origin,
          cookie: cookies,
          "content-type": "application/json",
        },
      },
      res,
    );
    return res;
  };
  async function signIn(sub) {
    const initial = await call();
    const nonce = initial.data.nonce;
    const res = await call(
      { action: "login", credential: sub + ":" + nonce },
      initial.headers["Set-Cookie"][0].split(";")[0],
    );
    assert.equal(res.statusCode, 200);
    assert.match(
      res.headers["Set-Cookie"][0],
      /Secure; HttpOnly; SameSite=Lax/,
    );
    return res.headers["Set-Cookie"][0].split(";")[0];
  }
  return { call, signIn };
}

test("rejects invalid Google credentials, mismatched nonces, guest writes and cross-origin writes", async () => {
  const { call } = setup();
  const initial = await call();
  const nonceCookie = initial.headers["Set-Cookie"][0].split(";")[0];
  assert.equal(
    (
      await call(
        { action: "login", credential: "invalid:" + initial.data.nonce },
        nonceCookie,
      )
    ).statusCode,
    401,
  );
  assert.equal(
    (await call({ action: "login", credential: "a:wrong" }, nonceCookie))
      .statusCode,
    401,
  );
  assert.equal((await call({ action: "create" })).statusCode, 401);
  assert.equal(
    (await call({ action: "create" }, "", "https://other.test")).statusCode,
    403,
  );
});
test("two devices signed into the same Google account share views; a different account sees its own list", async () => {
  const { call, signIn } = setup(),
    one = await signIn("first"),
    two = await signIn("second");
  const saved = await call(
    { action: "create", name: "Lunch", query: "kind=Delivery", revision: "" },
    one,
  );
  assert.equal(saved.statusCode, 200);
  const item = saved.data.views[0],
    rev = saved.data.revision;
  const anotherDevice = await signIn("first");
  assert.equal(
    (await call(undefined, anotherDevice)).data.views[0].id,
    item.id,
  );
  assert.deepEqual((await call(undefined, two)).data.views, []);
  assert.equal(
    (await call({ action: "delete", id: item.id, revision: "" }, two))
      .statusCode,
    404,
  );
  assert.equal(
    (
      await call(
        { action: "rename", id: item.id, name: "New", revision: "" },
        one,
      )
    ).statusCode,
    409,
  );
  const updated = await call(
    { action: "rename", id: item.id, name: "Evening", revision: rev },
    one,
  );
  assert.equal(updated.data.views[0].name, "Evening");
  assert.equal(
    (
      await call(
        { action: "delete", id: item.id, revision: updated.data.revision },
        anotherDevice,
      )
    ).data.views.length,
    0,
  );
  assert.equal((await call({ action: "logout" }, one)).statusCode, 200);
  assert.equal((await call(undefined, one)).data.user, null);
});
