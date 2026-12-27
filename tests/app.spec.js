const { test, expect } = require("@playwright/test");

async function startMatch(page, options = {}) {
  await page.goto("/index.html");
  if (options.player1) {
    await page.getByLabel("Player 1").fill(options.player1);
  }
  if (options.player2) {
    await page.getByLabel("Player 2").fill(options.player2);
  }
  if (options.startScore) {
    await page.locator("#startScoreSelect").selectOption(String(options.startScore));
  }
  if (typeof options.starter === "number") {
    await page.locator(`#starterButtons button[data-player-index=\"${options.starter}\"]`).click();
  }
  await page.locator("#startMatchBtn").click();
  await expect(page).toHaveURL(/\/scorer\.html/);
}

function stateWith(overrides) {
  return {
    startScore: 501,
    players: ["Player 1", "Player 2"],
    scores: [501, 501],
    wins: [0, 0],
    currentPlayer: 0,
    legStarter: 0,
    mugsAwayStarter: null,
    history: [],
    over: false,
    lastWinner: null,
    ...overrides,
  };
}

test("setup starts match with selected starter", async ({ page }) => {
  await startMatch(page, { player1: "Sam", player2: "Fred", starter: 1, startScore: 301 });

  await expect(page.locator(".player-card.active .player-name")).toContainText("Fred");
  await expect(page.locator(".player-card").first()).toContainText("Sam");
  await expect(page.locator(".player-card").nth(1)).toContainText("Fred");
});

test("total mode submit and undo restores prior state", async ({ page }) => {
  await startMatch(page);

  await page.locator("#totalKeypad button[data-key='4']").click();
  await page.locator("#totalKeypad button[data-key='5']").click();
  await expect(page.locator("#turnValue")).toHaveText("45");

  await page.locator("#submitTurnBtn").click();
  await expect(page.locator(".player-card").first().locator(".player-score")).toHaveText("456");
  await expect(page.locator(".player-card.active .player-name")).toContainText("Player 2");

  await page.locator("#undoBtn").click();
  await expect(page.locator(".player-card").first().locator(".player-score")).toHaveText("501");
  await expect(page.locator(".player-card.active .player-name")).toContainText("Player 1");
});

test("dart mode undo removes one in-progress dart", async ({ page }) => {
  await startMatch(page);

  await page.locator(".mode[data-mode='dart']").click();
  await page.locator("#segmentGrid button[data-segment='20']").click();

  await expect(page.locator("#turnValue")).toHaveText("20");
  await expect(page.locator("#turnMetaText")).toContainText("S20");
  await expect(page.locator("#undoBtn")).toHaveText("Undo Dart");

  await page.locator("#undoBtn").click();
  await expect(page.locator("#turnValue")).toHaveText("0");
  await expect(page.locator("#turnMetaText")).toContainText("Tap up to 3 dart segments");
  await expect(page.locator("#undoBtn")).toHaveText("Undo");
});

test("mode switch shows only one entry panel", async ({ page }) => {
  await startMatch(page);

  await expect(page.locator("#totalEntryPanel")).toBeVisible();
  await expect(page.locator("#dartEntryPanel")).toBeHidden();

  await page.locator(".mode[data-mode='dart']").click();
  await expect(page.locator("#dartEntryPanel")).toBeVisible();
  await expect(page.locator("#totalEntryPanel")).toBeHidden();

  await page.locator(".mode[data-mode='total']").click();
  await expect(page.locator("#totalEntryPanel")).toBeVisible();
  await expect(page.locator("#dartEntryPanel")).toBeHidden();
});

test("checkout hint stays hidden above checkout range", async ({ page }) => {
  await startMatch(page);
  await expect(page.locator("#checkoutRoutesList")).toBeHidden();
});

test("checkout guidance provides one concrete route when available", async ({ page }) => {
  await page.addInitScript((seed) => {
    localStorage.setItem("dartsMatchState", JSON.stringify(seed));
  }, stateWith({ startScore: 501, scores: [158, 158], currentPlayer: 0 }));

  await page.goto("/scorer.html");

  const routeTexts = await page.locator("#checkoutRoutesList li strong").allTextContents();
  const concreteRoutes = routeTexts.filter((text) => text.trim() !== "--");

  expect(concreteRoutes.length).toBe(1);
  expect(concreteRoutes[0]).toContain("T20");
});

test("exact total finish wins leg without extra confirmation", async ({ page }) => {
  await page.addInitScript((seed) => {
    localStorage.setItem("dartsMatchState", JSON.stringify(seed));
  }, stateWith({ startScore: 40, scores: [40, 40] }));

  await page.goto("/scorer.html");
  await page.locator("#totalKeypad button[data-key='4']").click();
  await page.locator("#totalKeypad button[data-key='0']").click();
  await page.locator("#submitTurnBtn").click();

  await expect(page.locator("#feedbackText")).toContainText("wins the leg");
  await expect(page.locator(".player-card").first().locator(".player-score")).toHaveText("0");
  await expect(page.locator(".player-card").first()).toContainText("Legs won: 1");
  await expect(page.locator("#nextLegBtn")).toBeVisible();
});

test("winner increments legs and next leg starts with loser", async ({ page }) => {
  await page.addInitScript((seed) => {
    localStorage.setItem("dartsMatchState", JSON.stringify(seed));
  }, stateWith({ startScore: 501, scores: [32, 40], currentPlayer: 0, legStarter: 0 }));

  await page.goto("/scorer.html");
  await page.locator(".mode[data-mode='dart']").click();
  await page.locator("#multiplierButtons button[data-mult='2']").click();
  await page.locator("#segmentGrid button[data-segment='16']").click();
  await page.locator("#submitTurnBtn").click();

  await expect(page.locator("#feedbackText")).toContainText("wins the leg");
  await expect(page.locator(".player-card").first()).toContainText("Legs won: 1");
  await expect(page.locator("#nextLegBtn")).toBeVisible();

  await page.locator("#nextLegBtn").click();
  await expect(page.locator(".player-card.active .player-name")).toContainText("Player 2");
  await expect(page.locator(".player-card").first().locator(".player-score")).toHaveText("501");
  await expect(page.locator(".player-card").nth(1).locator(".player-score")).toHaveText("501");
});

test("setup alone prepares offline scoring and resume", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.locator("#offlineStatus")).toHaveText("Ready for offline play");
  await context.setOffline(true);
  await page.close();
  const offline = await context.newPage();
  await offline.goto("/index.html");
  await offline.locator("#startMatchBtn").click();
  await offline.locator('[data-key="6"]').click();
  await offline.locator('[data-key="0"]').click();
  await offline.locator("#submitTurnBtn").click();
  await expect(offline.locator(".player-score").first()).toHaveText("441");
  await offline.goto("/");
  await offline.locator("#resumeMatchBtn").click();
  await expect(offline.locator(".player-score").first()).toHaveText("441");
  await expect(offline.locator("#lastResult")).toContainText("60");
  await offline.locator("#history-title").click();
  await expect(offline.locator("#historyList")).toContainText("501 → 441");
  await offline.locator("#history-title").click();
  await offline.locator("#undoBtn").click();
  await expect(offline.locator("#lastResult")).toHaveText("");
  await expect(offline.locator(".player-score").first()).toHaveText("501");
  await offline.goto("/game.html");
  await expect(offline).toHaveURL(/\/scorer\.html$/);
  await expect(offline.locator(".player-score").first()).toHaveText("501");
});

test.describe("phone controls", () => {
  test.use({ hasTouch: true, isMobile: true });

  for (const [width, height] of [[320, 568], [360, 640], [390, 844], [430, 932]]) {
    test(`both keypads fit at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await startMatch(page, { player1: "Alexandria Longnam", player2: "WWWWWWWWWWWWWWWWWW" });
      for (const mode of ["total", "dart"]) {
        await page.locator(`[data-mode="${mode}"]`).tap();
        const issues = await page.evaluate(() => {
          const problems = [];
          for (const element of document.querySelectorAll(".entry button, .player-score, summary")) {
            const { x, y, width, height } = element.getBoundingClientRect();
            if (!width) continue;
            if (x < 0 || y < 0 || x + width > innerWidth || y + height > innerHeight ||
                (element.matches("button") && (width < 48 || height < 48)) ||
                !element.contains(document.elementFromPoint(x + width / 2, y + height / 2))) {
              problems.push([element.textContent.trim(), x, y, width, height]);
            }
          }
          return problems;
        });
        expect(issues).toEqual([]);
        const layout = () => page.evaluate(() => ({
          overflow: document.body.scrollHeight - document.body.clientHeight,
          keys: Array.from(document.querySelectorAll(".entry button"), (button) => {
            const { x, y, width, height } = button.getBoundingClientRect();
            return [x, y, width, height];
          }),
        }));
        const initial = await layout();
        expect(initial.overflow).toBe(0);
        await page.locator("#history-title").tap();
        await expect(page.locator("#historyList")).toBeVisible();
        expect(await layout()).toEqual(initial);
        await page.locator("#history-title").tap();
        await expect(page.locator("#historyList")).toBeHidden();
        expect(await layout()).toEqual(initial);
      }
    });
  }

  test("history previews the last turn and absorbs outside taps", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await startMatch(page, { player1: "WWWWWWWWWWWWWWWWWW", starter: 0 });
    const key = page.locator('[data-key="6"]');
    const before = await key.boundingBox();
    await key.tap();
    await page.locator("#submitTurnBtn").tap();
    await expect(page.locator("#lastResult")).toContainText("6");
    expect(await key.boundingBox()).toEqual(before);
    await page.locator("#history-title").tap();
    await expect(page.locator("#historyList")).toContainText("501 → 495");
    expect(await key.boundingBox()).toEqual(before);
    await page.touchscreen.tap(before.x + 10, before.y + 10);
    await expect(page.locator("#historyList")).toBeHidden();
    await expect(page.locator("#turnValue")).toHaveText("0");
    await page.locator("#undoBtn").tap();
    await expect(page.locator(".history-preview")).toHaveText("");
    expect(await key.boundingBox()).toEqual(before);
  });

  test("corner taps register once and checkout and feedback leave keys in place", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await startMatch(page, { startScore: 301 });
    const key = page.locator('[data-key="1"]');
    const box = await key.boundingBox();
    await key.tap({ position: { x: 5, y: 5 } });
    await key.tap({ position: { x: box.width - 5, y: box.height - 5 } });
    await expect(page.locator("#turnValue")).toHaveText("11");
    await page.locator('[data-key="clear"]').tap();
    await key.tap();
    await page.locator('[data-key="8"]').tap();
    await page.locator('[data-key="0"]').tap();
    await expect(page.locator("#checkoutRoutesList")).toBeVisible();
    expect(await key.boundingBox()).toEqual(box);
    await key.tap();
    await expect(page.locator("#feedbackText")).toContainText("180");
    expect(await key.boundingBox()).toEqual(box);
    await page.locator('[data-mode="dart"]').tap();
    await page.locator('[data-mult="3"]').tap({ position: { x: 5, y: 5 } });
    await page.locator('[data-segment="20"]').tap({ position: { x: 5, y: 5 } });
    await expect(page.locator("#turnValue")).toHaveText("60");
  });
});

test("a bust on one keeps the score and rotates the player", async ({ page }) => {
  await page.addInitScript((seed) => {
    localStorage.setItem("dartsMatchState", JSON.stringify(seed));
  }, stateWith({ scores: [21, 40] }));
  await page.goto("/scorer.html");
  await page.locator('[data-key="2"]').click();
  await page.locator('[data-key="0"]').click();
  await expect(page.locator("#turnRemainingText")).toHaveText("Bust");
  await page.locator("#submitTurnBtn").click();
  await expect(page.locator("#feedbackText")).toContainText("Bust");
  await expect(page.locator(".player-score").first()).toHaveText("21");
  await expect(page.locator(".player-card.active .player-name")).toHaveText("Player 2");
});
