import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
	InlineCredit,
	reportBugUrl,
	ScreenCredit,
} from "@/components/site-credit";

const system =
	"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/141.0.0.0 Safari/537.36";

describe("reportBugUrl", () => {
	const url = new URL(reportBugUrl(system));

	it("opens the shared bug form of this repository", () => {
		expect(`${url.origin}${url.pathname}`).toBe(
			"https://github.com/martonpaulo/atlastint/issues/new",
		);
		expect(url.searchParams.get("template")).toBe("bug_report.yml");
	});

	it("prefills only the title prefix and the system field", () => {
		expect(url.searchParams.get("title")?.startsWith("AtlasTint")).toBe(true);
		expect(url.searchParams.get("system")).toBe(system);
		expect([...url.searchParams.keys()].sort()).toEqual([
			"system",
			"template",
			"title",
		]);
	});
});

describe("the credit's Report a bug link", () => {
	it("opens the prefilled form from the small-window footer", () => {
		render(<ScreenCredit />);
		expect(screen.getByRole("link", { name: /Report a bug/ })).toHaveAttribute(
			"href",
			reportBugUrl(navigator.userAgent),
		);
	});

	it("sits in the atlas corner beside the attribution", () => {
		render(<InlineCredit attribution="Natural Earth" />);
		expect(screen.getByRole("link", { name: /Report a bug/ })).toHaveAttribute(
			"href",
			reportBugUrl(navigator.userAgent),
		);
	});
});
