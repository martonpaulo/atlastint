// Draws the social card's world map from the app's own shipped geometry
// (apps/web/public/data/maps/world.topo.json), with the projection the app uses by
// default (Equal Earth) and a set of marked countries.
//   node design/social-card/make-world.mjs   (needs ImageMagick)
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(join(process.cwd(), "apps/web/package.json"));
const { geoEqualEarth, geoPath } = require("d3-geo");
const { feature } = require("topojson-client");
const { presimplify, simplify, quantile } = require("topojson-simplify");
const here = dirname(fileURLToPath(import.meta.url));
const topo = JSON.parse(
	readFileSync(
		join(process.cwd(), "apps/web/public/data/maps/world.topo.json"),
		"utf8",
	),
);
// Simplified for a 1300px drawing only: the app keeps its full geometry. Keeping the
// top 15% of vertices by weight is well below a pixel at this scale.
const light = simplify(presimplify(topo), quantile(presimplify(topo), 0.85));
const world = feature(light, light.objects.entities);
const width = 760;
const height = 400;
const projection = geoEqualEarth().fitSize([width, height], world);
// One decimal is sub-pixel at this size and keeps the file small.
const path = geoPath(projection).digits(1);
const atlas = join(process.cwd(), "apps/web/src/features/atlas");
const { getSelectedFill } = await import(join(atlas, "colors.ts"));
const { entities } = JSON.parse(
	readFileSync(join(atlas, "presets/data/world.manifest.json"), "utf8"),
);
// The continent hues live in the preset, whose "@/" imports Node cannot resolve, so they
// are read from its text.
const groupHues = Object.fromEntries(
	[
		...readFileSync(join(atlas, "presets/world.ts"), "utf8")
			.match(/const groupHues = \{([^}]+)\}/)[1]
			.matchAll(/"?([A-Z][A-Za-z ]*)"?: (\d+)/g),
	].map(([, group, hue]) => [group, Number(hue)]),
);
// Each marked country takes the fill that the app gives it in the hierarchical palette, as
// hex because ImageMagick reads no oklch() inside an SVG.
const marked = Object.fromEntries(
	"BR AR PE CA MX IS PT ES FR IT NO EG TR SA IN JP AU"
		.split(" ")
		.map((code) => {
			const entity = entities.find(({ geometryId }) => geometryId === code);
			const fill = getSelectedFill(
				entity,
				"hierarchical",
				undefined,
				undefined,
				groupHues,
			);
			const pixel = ["-size", "1x1", `xc:${fill}`, "-colorspace", "sRGB"];
			const hex = execFileSync("magick", [
				...pixel,
				"-depth",
				"8",
				"-format",
				"%[hex:p{0,0}]",
				"info:",
			]);
			return [entity.id, `#${hex}`];
		}),
);
const shapes = world.features
	.map(
		(f) =>
			`<path d="${path(f)}" fill="${marked[f.properties.id] ?? "#ddd5ca"}"/>`,
	)
	.join("");
// The SVG is an intermediate: it goes to the git-ignored artifacts folder and stays
// on this machine, and only its 2x raster (design/social-card/world.png) is committed.
const svgPath = join(process.cwd(), "artifacts/social-card/world.svg");
mkdirSync(dirname(svgPath), { recursive: true });
writeFileSync(
	svgPath,
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><g stroke="#fbf8f3" stroke-width=".6" stroke-linejoin="round">${shapes}</g></svg>\n`,
);
execFileSync("magick", [
	"-density",
	"192",
	"-background",
	"none",
	svgPath,
	"-strip",
	join(here, "world.png"),
]);
console.log("wrote", svgPath, "and", join(here, "world.png"));
