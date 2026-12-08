import { del, get, put } from "@vercel/blob";
import { OAuth2Client } from "google-auth-library";
import { accountHandler } from "../accounts/service.mjs";
const google = new OAuth2Client();
const storage = {
  async read(key) {
    const obj = await get(key, { access: "private", useCache: false });
    return obj
      ? { data: await new Response(obj.stream).json(), etag: obj.blob.etag }
      : null;
  },
  write(key, data, options) {
    return put(key, JSON.stringify(data), {
      access: "private",
      contentType: "application/json",
      addRandomSuffix: false,
      ...options,
    });
  },
  remove(key) {
    return del(key);
  },
};
export default accountHandler({
  clientId: process.env.GOOGLE_CLIENT_ID,
  storage,
  async verify(idToken, audience) {
    return (await google.verifyIdToken({ idToken, audience })).getPayload();
  },
});
