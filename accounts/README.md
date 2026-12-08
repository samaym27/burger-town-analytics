# Google sign-in and saved views

The Vercel dashboard handles sign-in on its own origin. Google Identity Services displays the account chooser. The server verifies the signed ID token, client audience, expiry and nonce before issuing an opaque session cookie. The cookie is HttpOnly, Secure and SameSite=Lax. Signing out revokes that session.

Each account's saved filters live in a private Vercel Blob store, keyed by a hash of the Google subject identifier. An email change does not change the namespace. Mutations authenticate the session, check the request origin and use a revision check to detect concurrent edits. Each session expires after seven days. Device-only views use local storage and are labelled separately.

## Configuration

1. Register a Google OAuth web application with the production URL as an authorised JavaScript origin. Only basic Google sign-in is used.
2. Set the public client ID as the Vercel production environment variable `GOOGLE_CLIENT_ID`. The ID-token flow requires no client secret.
3. Connect a private Vercel Blob store to the project. The server uses its provisioned `BLOB_READ_WRITE_TOKEN`. Redeploy after changing production configuration.
4. For a GitHub Pages mirror, open saved views on the Vercel origin so login, session cookies and the API share one origin.

Run `npm test` to verify login rejection, nonce binding, revocation, account isolation and access to the same saved views from two simulated sessions.
