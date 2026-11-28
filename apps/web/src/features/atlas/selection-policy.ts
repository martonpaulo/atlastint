import type {
	EntityManifest,
	ParentManifest,
	PresetManifest,
} from "@/features/atlas/domain";
import type { SelectionMetadata } from "@/features/atlas/persistence-schema";

/**
 * Who may be selected, according to the manifest and nothing else.
 *
 * `selectable` is part of the entity contract and of the progress total, but visibility used to
 * imply permission: the list rendered every entity, the map attached a handler to every matched
 * geometry, parent actions took every child ID, and the store accepted any ID at all. The first
 * visible territory or disputed geometry marked non-selectable would therefore have been
 * toggleable and would have pushed the selected count past a total that excludes it.
 *
 * Presentation asks this policy; it never infers permission from geometry.
 */
export interface SelectionPolicy {
	presetId: string;
	manifest: PresetManifest;
	/** Every entity in the manifest, selectable or not — visible geometry still needs a name. */
	entityById: ReadonlyMap<string, EntityManifest>;
	/** The entities the manifest counts toward its total. */
	primaryIds: ReadonlySet<string>;
	/** Known entities outside the total, which may be marked only while extras are on (#58). */
	extraIds: ReadonlySet<string>;
	/** Whether this preset's extra marking option is on. */
	extrasEnabled: boolean;
	/** What may be toggled now: the primary set, plus the extras while the option is on. */
	selectableIds: ReadonlySet<string>;
	/**
	 * What stored progress may keep. A hidden extra mark stays saved and exported while the
	 * option is off, so turning it on again restores it (#58, owner decision D4 A).
	 */
	retainableIds: ReadonlySet<string>;
	/** Only the children a parent action may touch: primary ones, so a parent stays a count of the total. */
	selectableChildIds: ReadonlyMap<string, readonly string[]>;
	/** The manifest-derived total, which is what progress is measured against. */
	primaryTotal: number;
}

/**
 * Policies are derived, not stored, and a manifest is a stable module-level value, so deriving
 * once per manifest keeps this out of every render without a memo in every component.
 */
const policyCache = new WeakMap<
	PresetManifest,
	{ off?: SelectionPolicy; on?: SelectionPolicy }
>();

export function createSelectionPolicy(
	manifest: PresetManifest,
	extrasEnabled = false,
): SelectionPolicy {
	const variants = policyCache.get(manifest) ?? {};
	const key = extrasEnabled ? "on" : "off";
	const cached = variants[key];
	if (cached) return cached;

	const entityById = new Map(
		manifest.entities.map((entity) => [entity.id, entity]),
	);
	const primaryIds = new Set(
		manifest.entities
			.filter(({ selectable }) => selectable)
			.map(({ id }) => id),
	);
	const extraIds = new Set(
		manifest.entities
			.filter(({ selectable }) => !selectable)
			.map(({ id }) => id),
	);
	const selectableIds = extrasEnabled
		? new Set([...primaryIds, ...extraIds])
		: primaryIds;
	const selectableChildIds = new Map(
		manifest.parents.map((parent) => [
			parent.id,
			parent.childIds.filter((id) => primaryIds.has(id)),
		]),
	);

	const policy: SelectionPolicy = {
		presetId: manifest.id,
		manifest,
		entityById,
		primaryIds,
		extraIds,
		extrasEnabled,
		selectableIds,
		retainableIds: new Set(entityById.keys()),
		selectableChildIds,
		primaryTotal: manifest.primaryTotal,
	};
	policyCache.set(manifest, { ...variants, [key]: policy });
	return policy;
}

export function isSelectable(policy: SelectionPolicy, entityId: string) {
	return policy.selectableIds.has(entityId);
}

export function isKnown(policy: SelectionPolicy, entityId: string) {
	return policy.entityById.has(entityId);
}

/** The children a parent checkbox represents: never the ones that may not be selected. */
export function selectableChildren(
	policy: SelectionPolicy,
	parent: ParentManifest,
): readonly string[] {
	return policy.selectableChildIds.get(parent.id) ?? [];
}

/**
 * Progress counts what the manifest counts toward its total, so an ID that reached storage by any
 * other route, or an extra mark, cannot inflate it.
 */
export function countSelectable(
	policy: SelectionPolicy,
	selected: Record<string, SelectionMetadata>,
) {
	let count = 0;
	for (const id of Object.keys(selected)) {
		if (policy.primaryIds.has(id)) count += 1;
	}
	return count;
}

/** Marked extras, counted apart from the total and only while the option is on (#58, D3 A). */
export function countExtras(
	policy: SelectionPolicy,
	selected: Record<string, SelectionMetadata>,
) {
	if (!policy.extrasEnabled) return 0;
	let count = 0;
	for (const id of Object.keys(selected)) {
		if (policy.extraIds.has(id)) count += 1;
	}
	return count;
}

/**
 * The marks the map and the list show: stored marks the policy may toggle now. A hidden extra
 * mark stays in storage but is never drawn or listed as selected.
 */
export function visibleSelection(
	policy: SelectionPolicy,
	selected: Record<string, SelectionMetadata>,
): Record<string, SelectionMetadata> {
	if (Object.keys(selected).every((id) => policy.selectableIds.has(id)))
		return selected;
	return Object.fromEntries(
		Object.entries(selected).filter(([id]) => policy.selectableIds.has(id)),
	);
}

export interface SanitationReport {
	/** IDs the manifest has never heard of. */
	unknownIds: string[];
	/** IDs the manifest knows about but stored progress may not keep. */
	unavailableIds: string[];
}

export function partitionStoredIds(
	policy: SelectionPolicy,
	ids: readonly string[],
): SanitationReport {
	const unknownIds: string[] = [];
	const unavailableIds: string[] = [];
	for (const id of ids) {
		if (!policy.entityById.has(id)) unknownIds.push(id);
		else if (!policy.retainableIds.has(id)) unavailableIds.push(id);
	}
	return { unknownIds, unavailableIds };
}
