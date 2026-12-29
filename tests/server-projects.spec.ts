import { expect, test } from "@playwright/test";

const api = "http://127.0.0.1:5297/api/projects";

test.beforeEach(async ({ page }) => {
  // A build pointing at any other server must never send test writes there.
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith("http://127.0.0.1:3217/") || url.startsWith("http://127.0.0.1:5297/api/"))
      return route.continue();
    return route.abort();
  });
  const login = await page.request.post("http://127.0.0.1:5297/api/account/login", {
    headers: { "X-SoundVault": "1" }, data: { name: "owner", password: "Test-only!Audio42" }
  });
  expect(login.ok()).toBeTruthy();
  await page.goto("/");
  await page.locator("nav").getByText("Game Projects").click();
});

test("API projects survive browser reload and stay separate from local projects", async ({
  page,
}) => {
  const server = page.getByRole("region", { name: "Server projects" });
  await expect(server.getByText("No server projects yet.")).toBeVisible();
  const input = server.getByLabel("Server project name");
  const create = server.getByText("Create server project");
  await input.fill("Horror Prototype");
  await create.click();
  await expect(server.getByRole("listitem")).toContainText("Horror Prototype");
  await input.fill("horror prototype");
  await create.click();
  await expect(server.getByRole("alert")).toContainText("already exists");
  await server.getByText("Rename").click();
  await input.fill("Test world");
  await server.getByText("Save server name").click();
  await expect(server.getByRole("listitem")).toContainText("Test world");
  await page.reload();
  await page.locator("nav").getByText("Game Projects").click();
  await expect(server.getByRole("listitem")).toContainText("Test world");
  await server.getByText("Delete").click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(server.getByText("No server projects yet.")).toBeVisible();
  expect(await (await page.request.get(api)).json()).toEqual([]);
  await expect(page.getByRole("heading", { name: "Horror Prototype" })).toBeVisible();
  await page.locator("nav").getByText("Audio Library").click();
  await expect(page.locator("tbody tr")).toHaveCount(3);
});

test("the library still works during API downtime and refresh recovers", async ({ page }) => {
  const server = page.getByRole("region", { name: "Server projects" });
  const refresh = server.getByRole("button", { name: "Refresh" });
  await expect(refresh).toBeEnabled();
  await page.route(api, (route) => route.abort());
  await refresh.click();
  await expect(server.getByRole("alert")).toContainText("Cannot reach");
  await expect(page.getByRole("heading", { name: "Horror Prototype" })).toBeVisible();
  await page.unroute(api);
  await refresh.click();
  await expect(server.getByText("No server projects yet.")).toBeVisible();
});

test("unexpected API responses leave browser projects usable", async ({ page }) => {
  const server = page.getByRole("region", { name: "Server projects" });
  await page.route(api, (route) => route.fulfill({ json: [{ name: null }] }));
  await server.getByRole("button", { name: "Refresh" }).click();
  await expect(server.getByRole("alert")).toContainText("Unexpected project data");
  await page.getByPlaceholder("Enter project name...").fill("Browser only");
  await page.getByText("+ Create Project", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "Browser only" })).toBeVisible();
});
