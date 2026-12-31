// How the suite starts its browser: through `bench-browser`, which draws on the
// graphics card, waits for a free place and keeps every test browser of the
// computer under one CPU limit, or directly where it is not installed, as on CI
// (martonpaulo/workbench#3616). The TypeScript form of Workbench's
// `test-browser.mjs`.
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const LAUNCHER = join(homedir(), ".local", "bin", "bench-browser");
// A start limit that covers the wait for a free place.
const START_MS = 180_000;

export function testBrowser(program: string) {
	if (!existsSync(LAUNCHER)) {
		return { executablePath: program };
	}
	return {
		executablePath: LAUNCHER,
		args: [`--bench-program=${program}`],
		timeout: START_MS,
	};
}
