// The template pages in apps/web/public are the Workbench kit's (#120, url-standard.md section 8),
// written by `site.mjs build --output pages --out apps/web/public` from product.json and
// site-source/site.json. This test holds them to product.json, so a changed record without a rebuild fails.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const product = JSON.parse(read("product.json"));
const asHtml = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

test("product.json lists the kit pages the site serves", () => {
	for (const path of ["/privacy/", "/404.html"])
		assert.ok(product.paths.includes(path), path);
});

test("the privacy page shows product.json's privacy record", () => {
	const page = read("apps/web/public/privacy/index.html");
	const { privacy } = product;
	for (const text of [
		privacy.summary,
		privacy.kept,
		privacy.retention,
		privacy.rights,
		...privacy.collected,
		...privacy.services,
	]) {
		assert.ok(page.includes(asHtml(text)), `missing: ${text}`);
	}
	assert.ok(
		page.includes(`mailto:${privacy.contact}`),
		"missing the contact address",
	);
});

test("the 404 page is the kit's: no redirect, one button home", () => {
	const page = read("apps/web/public/404.html");
	assert.ok(!page.includes('http-equiv="refresh"'), "the old redirect is back");
	assert.match(page, /<title>Page not found \| AtlasTint<\/title>/);
	assert.match(page, /<a class="button primary" href="\/">/);
});

test("the sitemap lists the privacy page", () => {
	assert.ok(
		read("apps/web/public/sitemap.xml").includes(
			"<loc>https://atlastint.martonpaulo.com/privacy/</loc>",
		),
	);
});
