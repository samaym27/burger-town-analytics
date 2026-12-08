import { expect, test } from "@playwright/test";

test("an expired sign-in can be retried without reloading the page", async ({ page }) => {
  let challenge = 0;
  let signedIn = false;
  await page.route("**/api/account", async (route) => {
    if (route.request().method() === "POST") {
      signedIn = route.request().postDataJSON().credential === "challenge-2";
      return route.fulfill({
        status: signedIn ? 200 : 401,
        json: signedIn ? { ok: true } : { error: "Start Google sign-in again." },
      });
    }
    return route.fulfill({
      json: signedIn
        ? { user: "reviewer@example.test", views: [], revision: "" }
        : { user: null, clientId: "test-client", nonce: "challenge-" + ++challenge },
    });
  });
  await page.route("https://accounts.google.com/gsi/client", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `
        let options;
        window.google = { accounts: { id: {
          initialize(config) { options = config; },
          renderButton(holder) {
            const button = document.createElement("button");
            button.textContent = "Sign in with Google";
            const { nonce, callback } = options;
            button.dataset.challenge = nonce;
            button.onclick = () => callback({ credential: nonce });
            holder.append(button);
          }
        } } };
      `,
    }),
  );
  await page.goto("./?account=1");
  const signIn = page.getByRole("button", { name: "Sign in with Google" });
  await signIn.click();
  await expect(page.getByRole("alert")).toHaveText("Start Google sign-in again.");
  await expect(signIn).toHaveAttribute("data-challenge", "challenge-2");
  await signIn.click();
  await expect(page.getByRole("heading", { name: "Your account views" })).toBeVisible();
  await expect(page.getByText("reviewer@example.test")).toBeVisible();
});
