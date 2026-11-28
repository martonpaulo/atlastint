import type { StorageLike } from "@/features/atlas/persistence-adapter";
import { STORAGE_KEY } from "@/features/atlas/persistence-schema";

/**
 * Whether the first-visit welcome is owed (#64).
 *
 * It lives in its own key, outside the persisted progress schema, so an export, an import or a
 * schema migration never carries it. `pending` means the welcome shows on the next load;
 * `done` means the visitor entered the atlas. «Reset everything» writes `pending` (owner
 * decision D6).
 */
export const WELCOME_KEY = "atlastint.welcome";

const PENDING = "pending";
const DONE = "done";

function read(storage: StorageLike, key: string) {
	try {
		return storage.getItem(key);
	} catch {
		return undefined;
	}
}

function write(storage: StorageLike | undefined, value: string) {
	try {
		storage?.setItem(WELCOME_KEY, value);
	} catch {
		// Without storage the welcome state lives in memory for this session only.
	}
}

/**
 * Decide at load whether the welcome shows.
 *
 * A key that says so wins. With no key, only a visit with no saved progress is a first visit,
 * so someone who used AtlasTint before the welcome existed is not stopped by it. Showing it
 * records `pending`, so a reload before entering still shows it. Without readable storage
 * every session is a first visit.
 */
export function openWelcome(storage: StorageLike | undefined): boolean {
	if (!storage) return true;
	const recorded = read(storage, WELCOME_KEY);
	if (recorded === PENDING) return true;
	if (recorded === DONE) return false;
	if (recorded === undefined) return true;
	if (read(storage, STORAGE_KEY) !== null) return false;
	write(storage, PENDING);
	return true;
}

export function completeWelcome(storage: StorageLike | undefined) {
	write(storage, DONE);
}

export function requestWelcome(storage: StorageLike | undefined) {
	write(storage, PENDING);
}

export function browserStorage(): StorageLike | undefined {
	if (typeof window === "undefined") return undefined;
	try {
		return window.localStorage;
	} catch {
		return undefined;
	}
}
