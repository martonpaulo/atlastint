import { fillModeLabels } from "@/features/atlas/colors";
import type { PresetManifest } from "@/features/atlas/domain";
import type {
	PersistedState,
	PresetProgress,
} from "@/features/atlas/persistence-schema";
import {
	countSelectable,
	createSelectionPolicy,
} from "@/features/atlas/selection-policy";

/** Extra marks are kept while the option is off, so the preview shows both the marks and the option. */
function extrasSummary(manifest: PresetManifest, progress: PresetProgress) {
	const { extraIds } = createSelectionPolicy(manifest);
	const marked = Object.keys(progress.selected).filter((id) =>
		extraIds.has(id),
	).length;
	return `${marked} marked, ${progress.extrasEnabled ? "shown" : "hidden"}`;
}

/**
 * What an import would actually change, category by category.
 *
 * The preview used to show selected counts only, while replacement also rewrote custom colors,
 * color modes, projections, and the active preset. A confirmation that discloses
 * less than the action performs is not a confirmation.
 */

export interface ImportDifference {
	/** The preset display name, or the application itself for top-level preferences. */
	scope: string;
	label: string;
	current: string;
	incoming: string;
	changed: boolean;
}

const projectionLabels: Record<string, string> = {
	"equal-earth": "Equal Earth",
	"natural-earth": "Natural Earth",
	robinson: "Robinson",
	mercator: "Mercator",
};

function difference(
	scope: string,
	label: string,
	current: string,
	incoming: string,
): ImportDifference {
	return { scope, label, current, incoming, changed: current !== incoming };
}

export function summarizeImport(
	current: PersistedState,
	incoming: PersistedState,
	manifests: Record<string, PresetManifest>,
): ImportDifference[] {
	const presetName = (id: string) => manifests[id]?.shortName ?? id;
	const differences: ImportDifference[] = [
		difference(
			"Application",
			"Active preset",
			presetName(current.activePresetId),
			presetName(incoming.activePresetId),
		),
	];

	for (const [id, manifest] of Object.entries(manifests)) {
		const before = current.presets[id];
		const after = incoming.presets[id];
		if (!before || !after) continue;
		const scope = manifest.shortName;
		differences.push(
			difference(
				scope,
				"Selected regions",
				`${countSelectable(createSelectionPolicy(manifest), before.selected)} / ${manifest.primaryTotal}`,
				`${countSelectable(createSelectionPolicy(manifest), after.selected)} / ${manifest.primaryTotal}`,
			),
			difference(
				scope,
				"Custom colors",
				`${Object.keys(before.customColors).length}`,
				`${Object.keys(after.customColors).length}`,
			),
			difference(
				scope,
				"Color mode",
				fillModeLabels[before.fillMode] ?? before.fillMode,
				fillModeLabels[after.fillMode] ?? after.fillMode,
			),
			difference(
				scope,
				"Projection",
				projectionLabels[before.projection] ?? before.projection,
				projectionLabels[after.projection] ?? after.projection,
			),
		);
		if (createSelectionPolicy(manifest).extraIds.size > 0)
			differences.push(
				difference(
					scope,
					"Extra regions",
					extrasSummary(manifest, before),
					extrasSummary(manifest, after),
				),
			);
	}

	return differences;
}

export function countChanges(differences: ImportDifference[]) {
	return differences.filter(({ changed }) => changed).length;
}
