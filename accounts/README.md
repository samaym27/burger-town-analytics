# Saved views service

The dashboard opens this service as a top-level page. The hosted Sites gateway handles sign-in with ChatGPT and supplies the stable user identifier to the Worker. A signed-out visitor can return to the dashboard or sign in. The dashboard query string carries only public filter choices.

The server namespaces each preset under a SHA-256 digest of the authenticated identifier in a private R2 bucket. Names and filters are stored with the preset. Each create, rename and delete requires a same-origin POST. Reopening a preset returns the reviewer to the dashboard with its filters restored.

The deployable source is `worker.js`. For the Sites Worker ESM starter, copy it to `worker/index.js`, declare `"r2": "BUCKET"` in the Site’s hosting manifest, build and publish. The Worker accepts the named Vercel and GitHub Pages dashboards as return destinations. Update that list and the account URL in the React entrypoint when moving hosts. This Worker expects a trusted hosting gateway that sets identity headers. A different host must verify its own identity tokens before invoking the handler.

Run `npm test` from the repository root to exercise guest access, origin checks and the full preset lifecycle with two independent test identities. Test identities and storage are constructed in memory.
