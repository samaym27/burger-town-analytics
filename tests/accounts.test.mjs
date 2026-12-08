import { test } from "node:test";
import assert from "node:assert/strict";
import api from "../accounts/worker.js";
test("guest and two distinct owners can only operate within their own account", async () => {
  const objects = new Map();
  const BUCKET = {
    put: async (k, data, o) => {
      objects.set(k, {
        customMetadata: o.customMetadata,
        etag: "v",
        json: async () => JSON.parse(data),
        key: k,
      });
      return true;
    },
    get: async (k) => objects.get(k),
    delete: async (k) => objects.delete(k),
    list: async ({ prefix }) => ({
      objects: [...objects.values()].filter((v) => v.key.startsWith(prefix)),
    }),
  };
  const call = (user, values, origin = "https://example.test") =>
    api.fetch(
      new Request("https://example.test/", {
        method: values ? "POST" : "GET",
        headers: {
          ...(user ? { "oai-authenticated-user-id": user } : {}),
          origin,
        },
        body: values ? new URLSearchParams(values) : undefined,
      }),
      { BUCKET },
    );
  assert.equal((await call("", { op: "create" })).status, 401);
  assert.equal(
    (
      await call(
        "one",
        { op: "create", name: "Lunch", query: "kind=Delivery" },
        "https://other.test",
      )
    ).status,
    403,
  );
  assert.equal(
    (await call("one", { op: "create", name: "Lunch", query: "kind=Delivery" }))
      .status,
    303,
  );
  const key = [...objects.keys()][0],
    id = key.split("/")[1];
  assert.match(await (await call("one")).text(), /Lunch/);
  assert.doesNotMatch(await (await call("two")).text(), /Lunch/);
  assert.equal((await call("two", { op: "delete", id })).status, 404);
  assert.equal(
    (await call("two", { op: "rename", id, name: "Other" })).status,
    404,
  );
  assert.equal(
    (await call("one", { op: "rename", id, name: "Dinner" })).status,
    303,
  );
  assert.match(await (await call("one")).text(), /Dinner/);
  assert.equal((await call("one", { op: "delete", id })).status, 303);
  assert.equal(objects.size, 0);
});
