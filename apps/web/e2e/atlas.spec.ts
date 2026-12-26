import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { expect, type Page, test } from "@playwright/test";

/** A clean browser opens on the first-visit welcome (#64); enter the atlas from it. */
const enterButton = (page: Page) =>
	page.getByRole("button", { name: "Open the atlas" });

async function enterAtlas(page: Page) {
	await enterButton(page).click();
}

async function resetEverything(page: Page) {
	await page.getByRole("button", { name: "Reset all", exact: true }).click();
	await page.getByRole("button", { name: "Reset everything" }).click();
}

async function openCleanAtlas(page: Page) {
	await page.goto("/");
	await page.evaluate(() => localStorage.clear());
	await page.reload();
	await enterAtlas(page);
	await expect(
		page.getByRole("heading", { name: "World sovereign states" }),
	).toBeVisible();
	await expect(page.getByTestId("atlas-map")).toBeVisible();
}

async function selectPreset(page: Page, name: "World" | "Brazil" | "Spain") {
	await page.getByLabel("Map preset").selectOption({ label: name });
	const heading =
		name === "World"
			? "World sovereign states"
			: name === "Brazil"
				? "Brazilian federative units"
				: "Spanish provinces and autonomous cities";
	await expect(page.getByRole("heading", { name: heading })).toBeVisible();
}

async function openStyleAndData(page: Page) {
	await page.getByText("Style & data", { exact: true }).click();
}

test.beforeEach(async ({ page }) => {
	await openCleanAtlas(page);
});

test("selects a world entity directly on the SVG map", async ({ page }) => {
	await page.locator('[data-entity-id="world-ml"]').click();
	await expect(page.getByRole("checkbox", { name: /^Mali/ })).toHaveAttribute(
		"aria-checked",
		"true",
	);
	await expect(page.getByRole("progressbar")).toHaveAttribute("value", "1");
});

test("selects through keyboard search and retains progress after reload", async ({
	page,
}) => {
	const search = page.getByRole("searchbox");
	await search.fill("sao tome");
	await search.press("Enter");
	await expect(
		page.getByRole("checkbox", { name: /^São Tomé and Príncipe/ }),
	).toHaveAttribute("aria-checked", "true");
	await page.reload();
	await expect(
		page.getByRole("checkbox", { name: /^São Tomé and Príncipe/ }),
	).toHaveAttribute("aria-checked", "true");
});

test("navigates the region list by keyboard and exits it with one Tab", async ({
	page,
}) => {
	const search = page.getByRole("searchbox");
	// A region toggle is the only button that carries `data-selected`.
	const focusedRegion = page.locator("button[data-selected]:focus");

	await search.click();
	await page.keyboard.press("ArrowDown");
	await expect(focusedRegion).toHaveCount(1);

	// Walk far enough down that the active row starts outside the scroll viewport.
	for (let step = 0; step < 25; step += 1)
		await page.keyboard.press("ArrowDown");
	await expect(focusedRegion).toHaveCount(1);
	await expect(focusedRegion).toBeInViewport();

	// Enter activates the row that actually has focus, not the first search result.
	const activeName = (await focusedRegion.innerText()).split("\n")[0];
	await page.keyboard.press("Enter");
	await expect(page.getByRole("progressbar")).toHaveAttribute("value", "1");
	await expect(
		page.getByRole("checkbox", { name: new RegExp(`^${activeName}`) }),
	).toHaveAttribute("aria-checked", "true");

	// One Tab leaves the whole result set instead of walking the remaining regions.
	await page.keyboard.press("Tab");
	await expect(focusedRegion).toHaveCount(0);

	await page.keyboard.press("Shift+Tab");
	await page.keyboard.press("Escape");
	await expect(search).toBeFocused();
	await expect(search).toHaveValue("");
});

test("keeps each preset progress isolated when switching", async ({ page }) => {
	await page.getByRole("checkbox", { name: /^Spain/ }).click();
	await selectPreset(page, "Brazil");
	await page.getByRole("searchbox").fill("SP");
	await page.getByRole("searchbox").press("Enter");
	await expect(page.getByRole("progressbar")).toHaveAttribute("value", "1");
	await selectPreset(page, "World");
	await expect(page.getByRole("checkbox", { name: /^Spain/ })).toHaveAttribute(
		"aria-checked",
		"true",
	);
	await expect(page.getByRole("progressbar")).toHaveAttribute("value", "1");
});

test("changes world projection without losing selection and resets zoom", async ({
	page,
}) => {
	await page.getByRole("checkbox", { name: /^Portugal/ }).click();
	await page.getByRole("button", { name: "Zoom in" }).click();
	await page.getByLabel("Projection").selectOption("robinson");
	await expect(
		page.getByRole("checkbox", { name: /^Portugal/ }),
	).toHaveAttribute("aria-checked", "true");
	await expect(
		page.locator('svg g[transform="translate(0,0) scale(1)"]').first(),
	).toBeVisible();
});

test("selects a Spanish community and exposes mixed state after one province is removed", async ({
	page,
}) => {
	await selectPreset(page, "Spain");
	await page.getByText("Select groups", { exact: true }).click();
	const andalusia = page.getByRole("checkbox", {
		name: /Andalusia, 0 of 8 selected/,
	});
	await andalusia.check();
	await expect(page.getByRole("progressbar")).toHaveAttribute("value", "8");
	await page.getByRole("checkbox", { name: /^Cádiz/ }).click();
	await expect(page.getByRole("progressbar")).toHaveAttribute("value", "7");
	const mixedAndalusia = page.getByRole("checkbox", {
		name: /Andalusia, 7 of 8 selected/,
	});
	await expect
		.poll(() =>
			mixedAndalusia.evaluate((input: HTMLInputElement) => input.indeterminate),
		)
		.toBe(true);
	await expect(page.getByText("Canary Islands · inset")).toBeVisible();
	await expect(page.getByText("Ceuta · inset")).toBeVisible();
	await expect(page.getByText("Melilla · inset")).toBeVisible();
});

test("exports, previews, and reimports progress atomically", async ({
	page,
}) => {
	await page.locator('[data-entity-id="world-ca"]').click();
	await openStyleAndData(page);
	const downloadPromise = page.waitForEvent("download");
	await page.getByRole("button", { name: "Export" }).click();
	const download = await downloadPromise;
	const exportPath = await download.path();
	if (!exportPath)
		throw new Error("Downloaded export did not have a local path");
	const payload = JSON.parse(await readFile(exportPath, "utf8"));
	expect(payload.schemaVersion).toBe(4);
	expect(payload).not.toHaveProperty("applicationVersion");

	await page.getByRole("button", { name: "Reset preset" }).click();
	await page
		.getByRole("dialog")
		.getByRole("button", { name: "Reset World" })
		.click();
	await expect(page.getByRole("progressbar")).toHaveAttribute("value", "0");

	await page.getByLabel("Import progress JSON").setInputFiles(exportPath);
	await expect(
		page.getByRole("heading", { name: "Review imported progress" }),
	).toBeVisible();
	await page.getByRole("button", { name: "Replace local data" }).click();
	await expect(page.getByRole("checkbox", { name: /^Canada/ })).toHaveAttribute(
		"aria-checked",
		"true",
	);
});

test("gives the safe action initial focus in a destructive dialog", async ({
	page,
}) => {
	await page.getByRole("searchbox").fill("france");
	await page.getByRole("searchbox").press("Enter");
	await openStyleAndData(page);

	// Open by keyboard: this is the path where an extra Enter could commit the deletion.
	const trigger = page.getByRole("button", { name: "Reset preset" });
	await trigger.focus();
	await trigger.press("Enter");

	const dialog = page.getByRole("dialog");
	await expect(dialog).toBeVisible();
	await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
	await expect(
		dialog.getByRole("button", { name: "Reset World" }),
	).not.toBeFocused();

	// So the very next Enter cancels rather than deletes.
	await page.keyboard.press("Enter");
	await expect(dialog).toBeHidden();
	await expect(page.getByRole("progressbar")).toHaveAttribute("value", "1");
	await expect(trigger).toBeFocused();

	// Escape leaves progress untouched too.
	await trigger.press("Enter");
	await expect(page.getByRole("dialog")).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(page.getByRole("dialog")).toBeHidden();
	await expect(page.getByRole("progressbar")).toHaveAttribute("value", "1");
});

test("rejects an invalid import without changing progress", async ({
	page,
}) => {
	await openStyleAndData(page);
	await page.getByLabel("Import progress JSON").setInputFiles({
		name: "invalid.json",
		mimeType: "application/json",
		buffer: Buffer.from('{"format":"not-atlastint"}'),
	});
	await expect(page.getByRole("alert")).toContainText(
		"Invalid AtlasTint export",
	);
	await expect(page.getByRole("progressbar")).toHaveAttribute("value", "0");
});

test("merges independent selections made in two tabs of one browser", async ({
	page,
	context,
}) => {
	const second = await context.newPage();
	await second.goto("/");
	await expect(
		second.getByRole("heading", { name: "World sovereign states" }),
	).toBeVisible();

	// Each tab selects a different region, neither having seen the other's choice.
	await page.getByRole("searchbox").fill("france");
	await page.getByRole("searchbox").press("Enter");
	await second.getByRole("searchbox").fill("spain");
	await second.getByRole("searchbox").press("Enter");

	// A reload is what makes each tab read the durable record the other one wrote.
	await page.reload();
	await second.reload();
	await expect(page.getByRole("progressbar")).toHaveAttribute("value", "2");
	await expect(second.getByRole("progressbar")).toHaveAttribute("value", "2");

	// Deselect in one tab while the other makes an unrelated edit.
	await page.getByRole("searchbox").fill("france");
	await page.getByRole("searchbox").press("Enter");
	await second.getByRole("searchbox").fill("portugal");
	await second.getByRole("searchbox").press("Enter");

	await page.reload();
	await second.reload();
	// France stays gone and Portugal survives: no resurrection, no loss.
	for (const tab of [page, second]) {
		await expect(tab.getByRole("progressbar")).toHaveAttribute("value", "2");
		await expect(
			tab.getByRole("checkbox", { name: /^France/ }),
		).toHaveAttribute("aria-checked", "false");
		await expect(
			tab.getByRole("checkbox", { name: /^Portugal/ }),
		).toHaveAttribute("aria-checked", "true");
		await expect(tab.getByRole("checkbox", { name: /^Spain/ })).toHaveAttribute(
			"aria-checked",
			"true",
		);
	}

	// A fresh page reads the same durable record.
	const third = await context.newPage();
	await third.goto("/");
	await expect(third.getByRole("progressbar")).toHaveAttribute("value", "2");
	await second.close();
	await third.close();
});

test("keeps zoom bounded and resets it when the projection changes", async ({
	page,
}) => {
	const group = page.locator('[data-testid="atlas-map"] > g').last();
	const scale = async () =>
		Number(
			/scale\(([\d.]+)\)/.exec(
				(await group.getAttribute("transform")) ?? "",
			)?.[1] ?? "1",
		);

	// Zoom well past the configured maximum through the control.
	const zoomIn = page.getByRole("button", { name: "Zoom in" });
	for (let step = 0; step < 12; step += 1) await zoomIn.click();
	// The ceiling is above the old 8x and holds against one more step (#59).
	const ceiling = await scale();
	expect(ceiling).toBeGreaterThan(8);
	await zoomIn.click();
	expect(await scale()).toBe(ceiling);

	// The wheel shares the same ceiling, and at the ceiling the map still pans.
	const map = page.getByTestId("atlas-map");
	const box = await map.boundingBox();
	if (!box) throw new Error("Missing map bounds");
	const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	await page.mouse.move(centre.x, centre.y);
	for (let step = 0; step < 10; step += 1)
		await page.mouse.wheel(0, -box.height);
	await expect.poll(scale).toBe(ceiling);
	const before = await group.getAttribute("transform");
	await page.mouse.down();
	await page.mouse.move(centre.x - box.width / 8, centre.y - box.height / 8, {
		steps: 10,
	});
	await page.mouse.up();
	expect(await group.getAttribute("transform")).not.toBe(before);
	expect(await scale()).toBe(ceiling);

	// Zooming out is bounded the same way.
	const zoomOut = page.getByRole("button", { name: "Zoom out" });
	for (let step = 0; step < 12; step += 1) await zoomOut.click();
	expect(await scale()).toBe(1);

	// A projection change resets the transform deterministically.
	for (let step = 0; step < 3; step += 1) await zoomIn.click();
	expect(await scale()).toBeGreaterThan(1);
	await page.getByLabel("Projection").selectOption("robinson");
	await expect.poll(scale).toBe(1);
});

test("keeps a selection made just before the viewport becomes unsupported", async ({
	page,
}) => {
	const search = page.getByRole("searchbox");
	await search.fill("portugal");
	await search.press("Enter");
	// Cross the threshold immediately, inside the write debounce window.
	await page.setViewportSize({ width: 900, height: 699 });
	await expect(
		page.getByRole("heading", { name: "Give the map more room" }),
	).toBeVisible();
	await page.setViewportSize({ width: 1280, height: 800 });

	await expect(page.getByRole("progressbar")).toHaveAttribute("value", "1");
	await expect(
		page.getByRole("checkbox", { name: /^Portugal/ }),
	).toHaveAttribute("aria-checked", "true");

	await page.reload();
	await expect(page.getByRole("progressbar")).toHaveAttribute("value", "1");
});

test("shows the unsupported viewport screen and recovers automatically", async ({
	page,
}) => {
	await page.setViewportSize({ width: 900, height: 699 });
	await expect(
		page.getByRole("heading", { name: "Give the map more room" }),
	).toBeVisible();
	await expect(page.getByTestId("atlas-map")).toHaveCount(0);
	await page.setViewportSize({ width: 1280, height: 800 });
	await expect(page.getByTestId("atlas-map")).toBeVisible();
});

test("keeps the workspace usable at an effective 200% desktop zoom", async ({
	page,
}) => {
	// A 2048 × 1400 desktop at 200% browser zoom exposes a 1024 × 700 CSS viewport.
	await page.setViewportSize({ width: 1024, height: 700 });
	await expect(page.getByTestId("atlas-map")).toBeVisible();
	await expect(page.getByRole("searchbox")).toBeVisible();
	await expect(page.getByText("Style & data", { exact: true })).toBeVisible();
	const dimensions = await page.evaluate(() => ({
		clientHeight: document.documentElement.clientHeight,
		clientWidth: document.documentElement.clientWidth,
		scrollHeight: document.documentElement.scrollHeight,
		scrollWidth: document.documentElement.scrollWidth,
	}));
	expect(dimensions.clientHeight).toBe(700);
	expect(dimensions.clientWidth).toBe(1024);
	// Nothing overflows. `scrollbar-gutter: stable` (#104) reserves the scrollbar space where the
	// browser draws classic scrollbars, so the content can be narrower than the viewport.
	expect(dimensions.scrollHeight).toBeLessThanOrEqual(dimensions.clientHeight);
	expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth);
});

test("renders light whatever the system or a stored appearance says", async ({
	page,
}) => {
	const surface = () =>
		page
			.getByTestId("atlas-map")
			.evaluate(
				(element) =>
					getComputedStyle(element.parentElement as HTMLElement)
						.backgroundColor,
			);
	const expectLight = async (lightSurface: string) => {
		await expect(page.getByTestId("atlas-map")).toBeVisible();
		await expect(page.locator("html")).not.toHaveClass(/dark/);
		await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
		expect(await surface()).toBe(lightSurface);
	};
	const storedAppearance = () =>
		page.evaluate(
			() =>
				JSON.parse(localStorage.getItem("atlastint.state") ?? "{}")
					.themePreference,
		);
	const lightSurface = await surface();

	// First visit with the operating system in dark mode, checked before any script runs.
	await page.emulateMedia({ colorScheme: "dark" });
	await page.addInitScript(() => {
		document.addEventListener("DOMContentLoaded", () => {
			const root = document.documentElement;
			sessionStorage.setItem(
				"first-paint",
				[
					root.className,
					document
						.querySelector('meta[name="color-scheme"]')
						?.getAttribute("content"),
					matchMedia("(prefers-color-scheme: dark)").matches,
				].join("|"),
			);
		});
	});
	await page.evaluate(() => localStorage.clear());
	await page.reload();
	await enterAtlas(page);
	await expectLight(lightSurface);
	const firstPaint = await page.evaluate(() =>
		sessionStorage.getItem("first-paint"),
	);
	// No class toggling, a light-only color scheme, and the dark preference really emulated.
	expect(firstPaint).toBe("|light|true");

	// A record saved while dark or system existed, and the retired next-themes key.
	await page.locator('[data-entity-id="world-ca"]').click();
	await expect.poll(storedAppearance).toBe("light");
	await page.evaluate(() => {
		const state = JSON.parse(localStorage.getItem("atlastint.state") ?? "{}");
		state.themePreference = "dark";
		localStorage.setItem("atlastint.state", JSON.stringify(state));
		localStorage.setItem("atlastint:theme", "dark");
	});
	await page.reload();
	await expectLight(lightSurface);
	await expect(page.getByRole("checkbox", { name: /^Canada/ })).toHaveAttribute(
		"aria-checked",
		"true",
	);
	await expect(page.getByRole("button", { name: /^Appearance/ })).toHaveCount(
		0,
	);

	// An export that carries a dark preference imports its progress, not its appearance.
	const fixture = JSON.parse(
		await readFile(
			fileURLToPath(
				new URL(
					"../src/features/atlas/fixtures/export-v2.json",
					import.meta.url,
				),
			),
			"utf8",
		),
	);
	fixture.state.themePreference = "dark";
	await openStyleAndData(page);
	await page.getByLabel("Import progress JSON").setInputFiles({
		name: "dark-export.json",
		mimeType: "application/json",
		buffer: Buffer.from(JSON.stringify(fixture)),
	});
	await page.getByRole("button", { name: "Replace local data" }).click();
	await expect(page.getByRole("checkbox", { name: /^Mali/ })).toHaveAttribute(
		"aria-checked",
		"true",
	);
	await expectLight(lightSurface);
	await expect.poll(storedAppearance).toBe("light");

	// Reset all, then a reload, still in dark mode.
	await resetEverything(page);
	await enterAtlas(page);
	await expect(page.getByRole("progressbar")).toHaveAttribute("value", "0");
	await expectLight(lightSurface);
	await page.reload();
	await expectLight(lightSurface);
	await expect.poll(storedAppearance).toBe("light");
});

test("opens and closes About from Style & data with the keyboard", async ({
	page,
}) => {
	await openStyleAndData(page);
	const trigger = page.getByRole("button", { name: "About AtlasTint" });
	await trigger.focus();
	await page.keyboard.press("Enter");
	const dialog = page.getByRole("dialog", { name: "About AtlasTint" });
	await expect(dialog).toBeVisible();
	await expect(page.getByRole("button", { name: "Done" })).toBeFocused();
	await expect(
		dialog.getByRole("link", { name: "github.com/martonpaulo/atlastint" }),
	).toHaveAttribute("href", "https://github.com/martonpaulo/atlastint");
	await page.keyboard.press("Escape");
	await expect(dialog).toHaveCount(0);
	await expect(trigger).toBeFocused();
	// The compact corner credit stays.
	await expect(
		page.getByRole("link", { name: "Source", exact: true }),
	).toBeVisible();
});

test("names the selection-order mode and states its direction", async ({
	page,
}) => {
	await page.getByRole("searchbox").fill("france");
	await page.getByRole("searchbox").press("Enter");
	await openStyleAndData(page);

	const modes = page.getByLabel("Selected region color mode");
	await expect(modes).toContainText("Selection order");
	await expect(modes).not.toContainText("Visit chronology");
	await modes.selectOption("chronology");

	const legend = page.locator("footer");
	await expect(legend).toContainText("First marked");
	await expect(legend).toContainText("Most recently marked");

	// Other fill modes keep the plain selected marker instead.
	await modes.selectOption("hierarchical");
	await expect(legend).toContainText("Selected");
	await expect(legend).not.toContainText("First marked");
});

test("keeps one shell geometry between loading and ready", async ({ page }) => {
	// Freeze the geometry request so the loading shell is observable.
	let release: () => void = () => undefined;
	const held = new Promise<void>((resolve) => {
		release = resolve;
	});
	await page.route("**/data/maps/*.topo.json*", async (route) => {
		await held;
		await route.continue();
	});

	await page.goto("/");
	const loading = page.getByRole("status", { name: "Loading map preset" });
	await expect(loading).toBeVisible();
	const loadingColumns = await loading.evaluate(
		(element) => getComputedStyle(element).gridTemplateColumns,
	);

	release();
	await expect(page.getByTestId("atlas-map")).toBeVisible();
	const readyColumns = await page
		.getByTestId("atlas-map")
		.evaluate(
			(element) =>
				getComputedStyle(element.closest("main")?.parentElement as HTMLElement)
					.gridTemplateColumns,
		);

	// The sidebar must not jump the moment the map finishes loading.
	expect(loadingColumns).toBe(readyColumns);
});

test("gives every control family the same visible focus treatment", async ({
	page,
}) => {
	await openStyleAndData(page);

	const outlineOf = (selector: string) =>
		page
			.locator(selector)
			.first()
			.evaluate((element) => {
				const style = getComputedStyle(element);
				return {
					width: style.outlineWidth,
					style: style.outlineStyle,
					offset: style.outlineOffset,
					color: style.outlineColor,
				};
			});

	const families: Array<[string, string]> = [
		["toolbar select", '[aria-label="Map preset"]'],
		["search input", '[role="searchbox"]'],
		[
			"button",
			'[data-slot="button"]:has(> svg + text), button[data-slot="button"]',
		],
		["region row", "#entity-results button[data-selected]"],
		["filter toggle", 'button[aria-pressed][class*="capitalize"]'],
		["summary", "details.settings-disclosure > summary"],
		["field select", '[aria-label="Selected region color mode"]'],
	];

	const measured: Array<{ width: string; style: string; offset: string }> = [];
	for (const [, selector] of families) {
		// Keyboard focus, so `:focus-visible` actually applies.
		await page.locator(selector).first().focus();
		await page.keyboard.press("Shift+Tab");
		await page.keyboard.press("Tab");
		const outline = await outlineOf(selector);
		measured.push(outline);
	}

	// Every family, one geometry.
	expect(
		measured.map(({ style, width, offset }) => `${style} ${width} ${offset}`),
	).toEqual(families.map(() => "solid 2px 2px"));

	// The file trigger focuses its hidden input, so its wrapper carries the ring instead.
	await page.getByLabel("Import progress JSON").focus();
	await expect
		.poll(async () =>
			page
				.locator("label:has(input[type=file])")
				.evaluate((element) => getComputedStyle(element).outlineStyle),
		)
		.toBe("solid");
});

test("respects reduced motion", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	const duration = await page
		.locator('[data-entity-id="world-fr"]')
		.evaluate((element) => getComputedStyle(element).transitionDuration);
	expect(
		duration.split(",").every((value) => Number.parseFloat(value) <= 0.00001),
	).toBe(true);
});

test("shared controls follow motion roles and respect reduced motion", async ({
	page,
}) => {
	await openStyleAndData(page);
	const feedback = [
		page.getByRole("searchbox"),
		page.getByRole("button", { name: "Zoom in" }),
		page.getByLabel("Projection"),
		page.getByRole("button", { name: "Locate Algeria on map" }),
		page.getByText("Import", { exact: true }),
	];
	for (const control of feedback) {
		await expect(control).toHaveCSS("transition-duration", "0.12s");
		await expect(control).toHaveCSS(
			"transition-timing-function",
			"cubic-bezier(0.2, 0, 0, 1)",
		);
	}
	await page.emulateMedia({ reducedMotion: "reduce" });
	for (const control of feedback) {
		await expect(control).toHaveCSS("transition-duration", "1e-05s");
	}
	await page.getByRole("button", { name: "Reset all", exact: true }).click();
	await expect(page.getByRole("dialog")).toHaveCSS(
		"animation-duration",
		"1e-05s",
	);
});

test("retries a decoded map that failed manifest compatibility", async ({
	page,
}) => {
	let requests = 0;
	await page.route("**/data/maps/world.topo.json*", async (route) => {
		requests += 1;
		if (requests === 1) {
			await route.fulfill({
				json: {
					type: "Topology",
					arcs: [],
					objects: {
						entities: { type: "GeometryCollection", geometries: [] },
						parents: { type: "GeometryCollection", geometries: [] },
					},
				},
			});
		} else await route.continue();
	});
	await page.reload();
	await expect(
		page.getByRole("heading", { name: "The map did not load" }),
	).toBeVisible();
	await page.getByRole("button", { name: "Try again" }).click();
	await expect(page.getByTestId("atlas-map")).toBeVisible();
	expect(requests).toBe(2);
});

for (const schemaVersion of [1, 2]) {
	test(`imports legacy envelope ${schemaVersion} without release-version copy`, async ({
		page,
	}) => {
		await openStyleAndData(page);
		await page
			.getByLabel("Import progress JSON")
			.setInputFiles(
				fileURLToPath(
					new URL(
						`../src/features/atlas/fixtures/export-v${schemaVersion}.json`,
						import.meta.url,
					),
				),
			);
		const dialog = page.getByRole("dialog");
		await expect(dialog).toBeVisible();
		await expect(dialog).not.toContainText("AtlasTint 1.0.0");
		await page.getByRole("button", { name: "Replace local data" }).click();
		await expect(page.getByRole("progressbar")).toHaveAttribute("value", "1");
		await expect(page.getByRole("checkbox", { name: /^Mali/ })).toHaveAttribute(
			"aria-checked",
			"true",
		);
	});
}

test("renders all contextual World land without changing primary progress", async ({
	page,
}) => {
	await expect(page.locator("[data-entity-id][data-unavailable]")).toHaveCount(
		45,
	);
	await expect(page.getByRole("progressbar")).toHaveAttribute("max", "195");
	for (const projection of [
		"equal-earth",
		"natural-earth",
		"robinson",
		"mercator",
	]) {
		await page.getByLabel("Projection").selectOption(projection);
		for (const id of [
			"gl",
			"eh",
			"xk",
			"tw",
			"somaliland",
			"northern-cyprus",
			"pr",
			"aq",
		]) {
			const region = page.locator(`[data-entity-id="world-${id}"]`);
			await expect(region).toBeVisible();
			const bounds = await region.evaluate((element: SVGPathElement) => {
				const { width, height } = element.getBBox();
				return { width, height };
			});
			expect(bounds.width).toBeGreaterThan(0);
			expect(bounds.height).toBeGreaterThan(0);
		}
	}
	const search = page.getByRole("searchbox");
	await search.fill("Greenland");
	await expect(
		page.getByRole("checkbox", { name: /^Greenland/ }),
	).toBeDisabled();
	await search.press("ArrowDown");
	const locate = page.getByRole("button", { name: "Locate Greenland on map" });
	await expect(locate).toBeFocused();
	await locate.press("Enter");
	await expect(page.locator('[data-entity-id="world-gl"]')).toHaveAttribute(
		"data-focused",
		"true",
	);
	await expect(page.getByRole("progressbar")).toHaveAttribute("value", "0");
	await page.locator('[data-entity-id="world-gl"]').dispatchEvent("click");
	await expect(page.getByRole("progressbar")).toHaveAttribute("value", "0");
});

test("marks an extra World region apart from the total and keeps it while hidden (#58)", async ({
	page,
}) => {
	await openStyleAndData(page);
	const option = page.getByRole("checkbox", { name: /Mark extra regions/ });
	await option.check();
	const greenland = page.locator('[data-entity-id="world-gl"]');
	await expect(greenland).not.toHaveAttribute("data-unavailable");
	await greenland.click();
	await expect(greenland).toHaveAttribute("data-selected", "true");
	await expect(page.getByRole("progressbar")).toHaveAttribute("value", "0");
	await expect(page.getByText("extra, not counted in the total")).toBeVisible();

	await option.uncheck();
	await expect(greenland).toHaveAttribute("data-unavailable", "");
	await expect(greenland).not.toHaveAttribute("data-selected");
	await page.reload();
	await openStyleAndData(page);
	await expect(option).not.toBeChecked();
	await option.check();
	await expect(greenland).toHaveAttribute("data-selected", "true");
	await expect(page.getByRole("progressbar")).toHaveAttribute("value", "0");
});

test("keeps contextual hover labels inside the map frame", async ({ page }) => {
	const point = await page
		.locator('[data-entity-id="world-tw"]')
		.evaluate((path: SVGPathElement) => {
			const bounds = path.getBBox();
			const matrix = path.getScreenCTM();
			if (!matrix) throw new Error("Missing map transform");
			for (let x = 1; x < 10; x += 1)
				for (let y = 1; y < 10; y += 1) {
					const local = new DOMPoint(
						bounds.x + (bounds.width * x) / 10,
						bounds.y + (bounds.height * y) / 10,
					);
					if (!path.isPointInFill(local)) continue;
					const screen = local.matrixTransform(matrix);
					if (document.elementFromPoint(screen.x, screen.y) === path)
						return { x: screen.x, y: screen.y };
				}
			throw new Error("No hit-tested Taiwan interior");
		});
	await page.mouse.move(point.x, point.y);
	const tooltip = page.locator('[data-visible="true"]');
	await expect(tooltip).toContainText("not included in progress");
	const bounds = await tooltip.evaluate((element) => {
		const box = element.getBoundingClientRect();
		const frame = element.parentElement?.getBoundingClientRect();
		if (!frame) throw new Error("Tooltip has no map frame");
		return {
			right: box.right,
			bottom: box.bottom,
			frameRight: frame.right,
			frameBottom: frame.bottom,
		};
	});
	expect(bounds.right).toBeLessThanOrEqual(bounds.frameRight);
	expect(bounds.bottom).toBeLessThanOrEqual(bounds.frameBottom);
});

test("shows a cursor that matches each control's available action (#54)", async ({
	page,
}) => {
	await openStyleAndData(page);
	const cursorOf = (selector: string) =>
		page
			.locator(selector)
			.first()
			.evaluate((element) => getComputedStyle(element).cursor);

	const pointer: Array<[string, string]> = [
		["preset select", '[aria-label="Map preset"]'],
		["projection select", 'label:has-text("Projection") select'],
		["field select", '[aria-label="Selected region color mode"]'],
		["shared button", 'button[data-slot="button"]'],
		["filter toggle", 'button[aria-pressed][class*="capitalize"]'],
		["region row", "#entity-results button[data-selected]:not(:disabled)"],
		["summary", "details.settings-disclosure > summary"],
		["zoom control", 'button[aria-label="Zoom in"]'],
		["selectable region", "[data-entity-id]:not([data-unavailable])"],
	];
	for (const [name, selector] of pointer)
		expect({ name, cursor: await cursorOf(selector) }).toEqual({
			name,
			cursor: "pointer",
		});

	expect(await cursorOf('[role="searchbox"]')).toBe("text");
	expect(await cursorOf('[data-testid="atlas-map"]')).toBe("grab");
	// Unavailable geography pans like the map background and promises no selection.
	expect(await cursorOf("[data-entity-id][data-unavailable]")).toBe("grab");

	// A disabled control says so on its own hit target, not through a bypassed parent.
	await page.getByRole("searchbox").fill("Greenland");
	const row = page.getByRole("checkbox", { name: /^Greenland/ });
	await expect(row).toBeDisabled();
	expect(
		await row.evaluate((element) => getComputedStyle(element).cursor),
	).toBe("not-allowed");
	expect(
		await row.evaluate((element) => getComputedStyle(element).pointerEvents),
	).not.toBe("none");
});

test("gives a map region one tooltip, with no native title under it (#60)", async ({
	page,
}) => {
	await selectPreset(page, "Spain");
	const map = page.getByTestId("atlas-map");
	// A root SVG title is inherited as every region's native tooltip.
	await expect(map.locator("title")).toHaveCount(0);
	await expect(map.locator("[title]")).toHaveCount(0);
	// The map keeps the preset's name, the one its heading shows.
	const name = await page.getByRole("heading", { level: 1 }).textContent();
	await expect(map).toHaveAccessibleName(name ?? "");
	await expect(map).toHaveAccessibleDescription(
		/^Interactive map of \d+ selectable regions\. Use the adjacent searchable list/,
	);

	await page.locator('[data-entity-id="es-52"]').hover();
	const tooltip = page.locator('[data-visible="true"]');
	await expect(tooltip).toContainText("Melilla");
});

test("paints a state outline above every region, so no neighbour covers it (#61)", async ({
	page,
}) => {
	await selectPreset(page, "Brazil");
	const map = page.getByTestId("atlas-map");
	// Bahia: most of its shared edges belong to neighbours painted after it.
	await page.locator('[data-entity-id="br-ba"]').click();
	const outlineFollowsEveryRegion = (state: string) =>
		map.evaluate((svg, wanted) => {
			const outline = svg.querySelector(
				`.map-outline[data-state="${wanted}"][data-outline-of="br-ba"]`,
			);
			if (!outline) return false;
			return [...svg.querySelectorAll(".map-entity")].every(
				(region) =>
					region.compareDocumentPosition(outline) &
					Node.DOCUMENT_POSITION_FOLLOWING,
			);
		}, state);
	await page.mouse.move(0, 0);
	expect(await outlineFollowsEveryRegion("selected")).toBe(true);
	expect(await outlineFollowsEveryRegion("focus")).toBe(true);
	await page.locator('[data-entity-id="br-ba"]').hover();
	expect(await outlineFollowsEveryRegion("hover")).toBe(true);

	// The outline keeps one width at any zoom.
	const width = () =>
		map
			.locator('.map-outline[data-state="selected"]')
			.evaluate((path) => getComputedStyle(path).strokeWidth);
	const fitWidth = await width();
	await page.getByRole("button", { name: "Zoom in" }).click();
	expect(await width()).toBe(fitWidth);

	// Unavailable geography still makes no hover promise.
	await selectPreset(page, "World");
	await page.locator('[data-entity-id="world-gl"]').hover();
	await expect(map.locator('.map-outline[data-state="hover"]')).toHaveCount(0);
});

test("draws a region row as one straight list item with a square checkbox (#62)", async ({
	page,
}) => {
	await page.getByRole("searchbox").fill("France");
	const row = page.locator("#entity-results li").filter({
		has: page.getByRole("checkbox", { name: /^France/ }),
	});
	const background = () =>
		row.evaluate((element) => getComputedStyle(element).backgroundColor);
	const idle = await background();

	// Hovering Locate highlights the whole row, and does not toggle the selection.
	await page.getByRole("button", { name: "Locate France on map" }).hover();
	expect(await background()).not.toBe(idle);
	await expect(page.getByRole("checkbox", { name: /^France/ })).toHaveAttribute(
		"aria-checked",
		"false",
	);

	// Straight dividers: the row has no rounded corners, and its box is square.
	expect(
		await row.evaluate((element) => getComputedStyle(element).borderRadius),
	).toBe("0px");
	const box = row.locator('[data-selected][aria-hidden="true"]');
	// A checkbox, not a radio: its corner radius stays well under half its side.
	const { radius, side } = await box.evaluate((element) => {
		const style = getComputedStyle(element);
		return {
			radius: Number.parseFloat(style.borderTopLeftRadius),
			side: Number.parseFloat(style.width),
		};
	});
	expect(radius).toBeLessThan(side / 2);
});

test("keeps the region-list scrollbar flush with the sidebar edge and themed (#65)", async ({
	page,
}) => {
	const list = page.locator("#entity-results");
	const sidebar = page.getByRole("complementary", { name: "Atlas controls" });
	const geometry = await list.evaluate((element) => {
		const style = getComputedStyle(element);
		const aside = element.closest("aside");
		if (!aside) throw new Error("The region list is outside the sidebar.");
		const asideStyle = getComputedStyle(aside);
		return {
			listRight: element.getBoundingClientRect().right,
			sidebarInnerRight:
				aside.getBoundingClientRect().right -
				Number.parseFloat(asideStyle.borderRightWidth),
			scrollbarColor: style.scrollbarColor,
			scrollbarGutter: style.scrollbarGutter,
			scrollbarWidth: style.scrollbarWidth,
			scrolls: element.scrollHeight > element.clientHeight,
		};
	});
	await expect(sidebar).toBeVisible();
	// No inset strip: the scroll container reaches the sidebar's inner right edge.
	expect(
		Math.abs(geometry.listRight - geometry.sidebarInnerRight),
	).toBeLessThan(1);
	expect(geometry.scrollbarColor).not.toBe("auto");
	expect(geometry.scrollbarGutter).toBe("stable");
	// The scrollbar is themed, never hidden.
	expect(geometry.scrollbarWidth).not.toBe("none");
	expect(geometry.scrolls).toBe(true);

	// The flex layout bounds the list, not a percentage height: one WebKit build resolved
	// `height: 100%` here as `auto`, so the list outgrew its clipped box and could not scroll.
	const heights = await list.evaluate((element) => {
		element.style.height = "auto";
		const measured = {
			list: element.clientHeight,
			box: element.parentElement?.clientHeight,
		};
		element.style.removeProperty("height");
		return measured;
	});
	expect(heights.list).toBe(heights.box);

	// Keyboard navigation still scrolls a focused row into view.
	await page.getByRole("searchbox").click();
	await page.keyboard.press("ArrowDown");
	await page.keyboard.press("End");
	await expect(page.locator("#entity-results :focus")).toBeInViewport();
	expect(await list.evaluate((element) => element.scrollTop)).toBeGreaterThan(
		0,
	);
});

test("greets a first visit once, and again after Reset everything (#64)", async ({
	page,
}) => {
	const welcome = page.getByRole("heading", { level: 1, name: "AtlasTint" });
	const enter = enterButton(page);
	await page.evaluate(() => localStorage.clear());
	await page.reload();
	await expect(welcome).toBeVisible();
	await expect(enter).toBeFocused();
	await expect(page.getByTestId("atlas-map")).toHaveCount(0);

	// A reload before entering still owes the welcome.
	await page.reload();
	await expect(enter).toBeFocused();
	await page.keyboard.press("Enter");
	await expect(page.getByLabel("Map preset", { exact: true })).toBeFocused();
	await expect(page.getByTestId("atlas-map")).toBeVisible();

	// A returning visit goes straight to the workspace.
	await page.reload();
	await expect(page.getByTestId("atlas-map")).toBeVisible();
	await expect(welcome).toHaveCount(0);

	await openStyleAndData(page);
	await resetEverything(page);
	await expect(enter).toBeVisible();
	await page.reload();
	await expect(enter).toBeVisible();
});

/** Window widths that each cross one form of the corner credit with Spain's attribution (#112). */
const CREDIT_FORM_WIDTHS = [1024, 1100, 1240, 1380, 1440, 1536, 1920];
const CREDIT_WINDOW_HEIGHT = 800;
/** Sub-pixel rounding of layout boxes, not an overflow. */
const SUBPIXEL = 0.5;

test("keeps the corner credit inside its space at every credit form", async ({
	page,
}) => {
	// Spain's attribution is the longest; each width crosses one form of the credit (#112).
	await selectPreset(page, "Spain");
	const credit = page.locator("p.whitespace-nowrap");
	for (const width of CREDIT_FORM_WIDTHS) {
		await page.setViewportSize({ width, height: CREDIT_WINDOW_HEIGHT });
		const overflow = await credit.evaluate((line) => {
			const space = (line.parentElement as HTMLElement).getBoundingClientRect();
			const shown = [...line.children].filter(
				(part) => part.getBoundingClientRect().width > 0,
			);
			const left = Math.min(
				...shown.map((part) => part.getBoundingClientRect().left),
			);
			return space.left - left;
		});
		// The line is right-aligned, so a credit too long spills out on the left.
		expect(overflow, `${width}px`).toBeLessThanOrEqual(SUBPIXEL);
	}
	await expect(page.getByRole("link", { name: /Report a bug/ })).toBeVisible();
});
