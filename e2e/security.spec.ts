import { expect, test } from "@playwright/test";

const HOUSEHOLD = {
  place: { name: "New Delhi, Delhi, India", latitude: 28.61, longitude: 77.21, countryCode: "IN" },
  age: "adult",
  home: { windowsOpen: true, purifier: false },
  commute: null,
  exercise: { at: 390, minutes: 45 },
};

test.describe("security headers", () => {
  test("the page carries a nonce CSP and hardening headers", async ({ request }) => {
    const response = await request.get("/");
    expect(response.status()).toBe(200);
    const headers = response.headers();

    const csp = headers["content-security-policy"] ?? "";
    expect(csp).toMatch(/script-src [^;]*'nonce-[A-Za-z0-9+/=]+'/);
    expect(csp).toContain("'strict-dynamic'");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
    expect(headers["permissions-policy"]).toContain("geolocation=(self)");
    expect(headers["permissions-policy"]).toContain("camera=()");
  });

  test("each request gets a fresh nonce that matches the page's scripts", async ({ request }) => {
    const nonceOf = (csp: string): string => /'nonce-([^']+)'/.exec(csp)?.[1] ?? "";
    const first = await request.get("/");
    const second = await request.get("/");
    const firstNonce = nonceOf(first.headers()["content-security-policy"] ?? "");
    const secondNonce = nonceOf(second.headers()["content-security-policy"] ?? "");
    expect(firstNonce).not.toBe("");
    expect(firstNonce).not.toBe(secondNonce);
    expect(await first.text()).toContain(`nonce="${firstNonce}"`);
  });

  test("the browser runs the page with no CSP violations", async ({ page }) => {
    const violations: string[] = [];
    page.on("console", (message) => {
      if (/Content Security Policy/i.test(message.text())) violations.push(message.text());
    });
    await page.goto("/");
    await expect(page.getByRole("combobox", { name: "Where do you live?" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(violations).toEqual([]);
  });
});

test.describe("API hardening", () => {
  test("POST /api/plan rejects a cross-site Origin", async ({ request }) => {
    const response = await request.post("/api/plan", {
      data: HOUSEHOLD,
      headers: { Origin: "https://evil.example" },
    });
    expect(response.status()).toBe(403);
    expect((await response.json()).error.code).toBe("forbidden_origin");
  });

  test("POST /api/plan rejects a body that is not JSON", async ({ request }) => {
    const response = await request.post("/api/plan", {
      data: "place=Delhi",
      headers: { "Content-Type": "text/plain" },
    });
    expect(response.status()).toBe(415);
    expect((await response.json()).error.code).toBe("unsupported_media_type");
  });

  test("POST /api/plan rejects an invalid household with field errors", async ({ request }) => {
    const response = await request.post("/api/plan", {
      data: { ...HOUSEHOLD, age: "robot", place: { name: "", latitude: 200, longitude: 0 } },
    });
    expect(response.status()).toBe(422);
    const body = await response.json();
    expect(body.error.code).toBe("validation_failed");
    expect(Object.keys(body.error.fields)).toEqual(expect.arrayContaining(["age"]));
    expect(response.headers()["cache-control"]).toBe("no-store");
  });

  test("POST /api/plan accepts a valid household from the same origin", async ({
    request,
    baseURL,
  }) => {
    const response = await request.post("/api/plan", {
      data: HOUSEHOLD,
      headers: { Origin: baseURL ?? "" },
    });
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.hourly).toHaveLength(24);
    expect(["2026-11-28", "2026-11-29", "2026-11-30"]).toContain(body.date);
    expect(body.coaching.source).toBe("engine");
  });

  test("GET /api/air rejects out-of-range coordinates", async ({ request }) => {
    const response = await request.get("/api/air?lat=95&lon=10");
    expect(response.status()).toBe(422);
  });

  test("GET /api/places rejects a one-character query", async ({ request }) => {
    const response = await request.get("/api/places?q=d");
    expect(response.status()).toBe(422);
    expect((await response.json()).error.code).toBe("validation_failed");
  });

  test("GET /api/health reports ok without exposing keys", async ({ request }) => {
    const response = await request.get("/api/health");
    expect(response.status()).toBe(200);
    const text = await response.text();
    const body = JSON.parse(text);
    expect(body.status).toBe("ok");
    expect(Object.keys(body).sort()).toEqual(["ai", "status"]);
    expect(body.ai).toBe("offline");
    expect(text).not.toMatch(/key|secret|token|AIza/i);
  });
});
