import { existsSync } from "node:fs";
import { chromium, defineConfig, devices } from "@playwright/test";
import { testBrowser } from "./test-browser";

// A Claude Code cloud image ships one Chromium build at this path, which can be older than the
// build this Playwright version downloads. The cloud gate also runs as another user, without
// PLAYWRIGHT_BROWSERS_PATH, so the config falls back to that browser only when its own is missing.
// https://playwright.dev/docs/api/class-browsertype#browser-type-launch-option-executable-path
const CLOUD_IMAGE_CHROMIUM = "/opt/pw-browsers/chromium";
const program = [chromium.executablePath(), CLOUD_IMAGE_CHROMIUM].find((path) =>
	existsSync(path),
);
// CI installs the headless shell alone, which Playwright finds by itself when no path is given.
const launchOptions = program ? testBrowser(program) : {};

export default defineConfig({
	testDir: "./e2e",
	fullyParallel: false,
	forbidOnly: Boolean(process.env.CI),
	retries: process.env.CI ? 2 : 0,
	reporter: [
		["list"],
		[
			"html",
			{ outputFolder: "../../artifacts/playwright/report", open: "never" },
		],
	],
	outputDir: "../../artifacts/playwright/results",
	use: {
		baseURL: "http://127.0.0.1:3001",
		viewport: { width: 1440, height: 900 },
		colorScheme: "light",
		locale: "en-US",
		trace: "on-first-retry",
		screenshot: "only-on-failure",
	},
	projects: [
		{
			name: "chromium",
			use: { ...devices["Desktop Chrome"], launchOptions },
		},
	],
	webServer: {
		command: "pnpm dev --host 127.0.0.1",
		cwd: import.meta.dirname,
		url: "http://127.0.0.1:3001",
		reuseExistingServer: false,
		timeout: 120_000,
	},
});
