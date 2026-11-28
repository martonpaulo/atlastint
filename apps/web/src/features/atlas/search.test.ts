import { describe, expect, it } from "vitest";

import { brazilPreset } from "@/features/atlas/presets/brazil";
import { spainPreset } from "@/features/atlas/presets/spain";
import { worldPreset } from "@/features/atlas/presets/world";
import { normalizeSearchText, searchEntities } from "@/features/atlas/search";

describe("search", () => {
	it("normalizes Unicode, diacritics, punctuation, case, and whitespace", () => {
		expect(normalizeSearchText("  Côte—D’IVOIRE  ")).toBe("cote divoire");
		expect(normalizeSearchText("São   Tomé")).toBe("sao tome");
	});

	it("ranks exact canonical and code matches before broader matches", () => {
		const results = searchEntities(worldPreset.manifest.entities, "CG");
		expect(results[0]?.id).toBe("world-cg");
		expect(
			searchEntities(worldPreset.manifest.entities, "congo")
				.map(({ id }) => id)
				.slice(0, 2),
		).toEqual(["world-cg", "world-cd"]);
	});

	it("finds a Spanish province by its ISO code and by its INE number (#63)", () => {
		const entities = spainPreset.manifest.entities;
		expect(searchEntities(entities, "VI")[0]?.id).toBe("es-01");
		expect(searchEntities(entities, "01")[0]?.id).toBe("es-01");
		expect(searchEntities(entities, "SS")[0]?.id).toBe("es-20");
		expect(searchEntities(entities, "alava")[0]?.id).toBe("es-01");
		expect(searchEntities(entities, "Lerida")[0]?.id).toBe("es-25");
		expect(searchEntities(entities, "ML")[0]?.id).toBe("es-52");
	});

	it("gives every Spanish entry one distinct readable code before its INE number (#63)", () => {
		const entities = spainPreset.manifest.entities;
		expect(entities).toHaveLength(52);
		for (const entity of entities) {
			expect(entity.codes).toEqual([
				expect.stringMatching(/^[A-Z]{1,2}$/),
				entity.id.slice("es-".length),
			]);
			expect(entity.geometryId).toBe(entity.id.slice("es-".length));
		}
		expect(new Set(entities.map(({ codes }) => codes[0])).size).toBe(52);
	});

	it("finds aliases, parent context, local names, and abbreviations", () => {
		expect(
			searchEntities(worldPreset.manifest.entities, "Ivory Coast")[0]?.id,
		).toBe("world-ci");
		expect(searchEntities(brazilPreset.manifest.entities, "SP")[0]?.name).toBe(
			"São Paulo",
		);
		expect(
			searchEntities(brazilPreset.manifest.entities, "sao paulo")[0]?.id,
		).toBe("br-sp");
		expect(
			searchEntities(spainPreset.manifest.entities, "Catalunya").map(
				({ id }) => id,
			),
		).toContain("es-08");
		expect(
			searchEntities(spainPreset.manifest.entities, "Guipuzcoa")[0]?.id,
		).toBe("es-20");
	});
});
