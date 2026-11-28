import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AtlasWorkspace } from "@/features/atlas/components/atlas-workspace";
import { loadGeometry } from "@/features/atlas/geometry";
import type { StorageLike } from "@/features/atlas/persistence-adapter";
import { STORAGE_KEY } from "@/features/atlas/persistence-schema";
import { resetAtlasPersistence, useAtlasStore } from "@/features/atlas/store";
import {
	completeWelcome,
	openWelcome,
	requestWelcome,
	WELCOME_KEY,
} from "@/features/atlas/welcome";

vi.mock("@/features/atlas/geometry", async (importOriginal) => {
	const original =
		await importOriginal<typeof import("@/features/atlas/geometry")>();
	return { ...original, loadGeometry: vi.fn() };
});

function memoryStorage(entries: Record<string, string> = {}) {
	const values = new Map(Object.entries(entries));
	return {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => values.set(key, value),
		values,
	} satisfies StorageLike & { values: Map<string, string> };
}

describe("welcome state (#64)", () => {
	it("opens on a genuine first visit and records it as owed", () => {
		const storage = memoryStorage();
		expect(openWelcome(storage)).toBe(true);
		expect(storage.values.get(WELCOME_KEY)).toBe("pending");
		// A reload before entering still shows it.
		expect(openWelcome(storage)).toBe(true);
	});

	it("stays closed once the visitor entered", () => {
		const storage = memoryStorage();
		openWelcome(storage);
		completeWelcome(storage);
		expect(openWelcome(storage)).toBe(false);
	});

	it("does not stop someone whose progress predates the welcome", () => {
		const storage = memoryStorage({ [STORAGE_KEY]: "{}" });
		expect(openWelcome(storage)).toBe(false);
		expect(storage.values.has(WELCOME_KEY)).toBe(false);
	});

	it("opens again after a request, whatever progress exists", () => {
		const storage = memoryStorage({ [STORAGE_KEY]: "{}" });
		completeWelcome(storage);
		requestWelcome(storage);
		expect(openWelcome(storage)).toBe(true);
	});

	it("opens every session when storage cannot be read or written", () => {
		const denied: StorageLike = {
			getItem: () => {
				throw new DOMException("Denied");
			},
			setItem: () => {
				throw new DOMException("Denied");
			},
		};
		expect(openWelcome(denied)).toBe(true);
		expect(() => completeWelcome(denied)).not.toThrow();
		expect(openWelcome(undefined)).toBe(true);
	});
});

describe("welcome screen (#64)", () => {
	beforeEach(() => {
		vi.mocked(loadGeometry).mockReturnValue(new Promise(() => undefined));
	});

	afterEach(() => {
		window.localStorage.clear();
		resetAtlasPersistence();
		useAtlasStore.setState({ hydrated: false, welcomeOpen: false });
	});

	it("greets a first visit, enters by keyboard and hands focus to the workspace", async () => {
		const user = userEvent.setup();
		render(<AtlasWorkspace />);

		expect(
			await screen.findByRole("heading", { level: 1, name: "AtlasTint" }),
		).toBeVisible();
		expect(
			screen.getByText(
				"Mark the places you have been and track your progress.",
			),
		).toBeVisible();
		expect(screen.getAllByRole("listitem")).toHaveLength(3);
		expect(screen.queryByLabelText("Map preset")).toBeNull();

		const enter = screen.getByRole("button", { name: "Open the atlas" });
		expect(enter).toHaveFocus();
		await user.keyboard("{Enter}");

		expect(screen.getByLabelText("Map preset")).toHaveFocus();
		expect(window.localStorage.getItem(WELCOME_KEY)).toBe("done");
	});

	it("returns to the welcome after Reset everything (owner decision D6)", async () => {
		window.localStorage.setItem(WELCOME_KEY, "done");
		render(<AtlasWorkspace />);
		expect(await screen.findByLabelText("Map preset")).toBeVisible();

		useAtlasStore.getState().resetAll();

		expect(
			await screen.findByRole("button", { name: "Open the atlas" }),
		).toBeVisible();
		expect(window.localStorage.getItem(WELCOME_KEY)).toBe("pending");
	});
});

describe("welcome and the viewport gate (#64)", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		window.localStorage.clear();
		resetAtlasPersistence();
		useAtlasStore.setState({ hydrated: false, welcomeOpen: false });
	});

	it("shows only the viewport notice in a window below the minimum", async () => {
		vi.stubGlobal("innerWidth", 900);
		render(<AtlasWorkspace />);
		expect(
			await screen.findByRole("heading", { name: "Give the map more room" }),
		).toBeVisible();
		expect(screen.queryByRole("button", { name: "Open the atlas" })).toBeNull();
	});
});
