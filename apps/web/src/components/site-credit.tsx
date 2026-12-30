/**
 * The fleet credit (windowhop/docs footer): external links only, and the real licence from
 * LICENSE. The year is literal so the credit never depends on the reader's clock.
 */

const SOURCE_URL = "https://github.com/martonpaulo/atlastint";
const AUTHOR_URL = "https://martonpaulo.com/";

/** The fleet's mark for a link that leaves the site: the shared stylesheet's box with an arrow (martonpaulo/workbench#2939). */
function ExternalIcon() {
	return (
		<svg
			className="external-icon"
			viewBox="0 0 24 24"
			width="12"
			height="12"
			fill="none"
			aria-hidden="true"
			focusable="false"
		>
			<path
				d="M10 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4M14 4h6v6M20 4l-9 9"
				stroke="currentColor"
				strokeWidth="2.4"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}

const linkClass =
	"items-center font-medium text-foreground/80 underline-offset-2 hover:text-primary hover:underline";
const inlineLinkClass = `${linkClass} inline-flex`;
/**
 * The atlas corner's credit forms, measured with Spain's attribution, the longest: the compact form
 * with «Report a bug» needs 411px, the widest form 758px (#112).
 */
const reportTierOnly = "@min-[420px]:inline hidden";
const reportTierLinkClass = `${linkClass} @min-[420px]:inline-flex hidden`;
/** Shown only in the widest form of the atlas corner's credit. */
const widestOnly = "@min-[760px]:inline hidden";
const widestLinkClass = `${linkClass} @min-[760px]:inline-flex hidden`;

/**
 * The prefilled bug form of the shared standard (martonpaulo/workbench#2406, #112): GitHub fills a
 * form field from the query parameter named as its `id`
 * (https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/creating-an-issue#creating-an-issue-from-a-url-query).
 * Only what the site knows goes in, never personal data; the reporter reviews the form. No
 * `version`: the site deploys continuously and shows none. `system` is the browser's own
 * description, such as `navigator.userAgent`.
 */
export function reportBugUrl(system: string): string {
	const query = new URLSearchParams({
		template: "bug_report.yml",
		title: "AtlasTint: ",
		system,
	});
	return `${SOURCE_URL}/issues/new?${query.toString()}`;
}

function ReportBugLink({ className }: { className: string }) {
	return (
		<a
			className={className}
			href={reportBugUrl(navigator.userAgent)}
			rel="noopener"
		>
			Report a bug
			<ExternalIcon />
		</a>
	);
}

function CreditLinks() {
	return (
		<>
			<a className={inlineLinkClass} href={SOURCE_URL} rel="noopener">
				Source
				<ExternalIcon />
			</a>
			<ReportBugLink className={inlineLinkClass} />
			<a className={inlineLinkClass} href={AUTHOR_URL} rel="noopener">
				martonpaulo.com
				<ExternalIcon />
			</a>
		</>
	);
}

/**
 * The map attribution and the credit as one line in the atlas corner, a step smaller than the
 * legend and in its tone. It never wraps, so it cannot take height from the map. The credit, never
 * the required data attribution, gives way when the legend leaves less room: a container query on
 * the space left picks the longest form that fits. The breakpoints are sized for the longest
 * attribution (Spain's), so every atlas fits.
 */
export function InlineCredit({ attribution }: { attribution: string }) {
	return (
		<div className="@container min-w-0 flex-1">
			<p className="flex items-center justify-end gap-1.5 whitespace-nowrap text-right text-[0.625rem]">
				<span>{attribution} ·</span>
				<span className={widestOnly}>
					Developed by Marton Paulo · MIT licensed · © 2026 AtlasTint
					contributors. ·
				</span>
				<span className="@min-[310px]:inline @min-[760px]:hidden hidden">
					Marton Paulo ·
				</span>
				<span className="@min-[340px]:inline @min-[760px]:hidden hidden">
					MIT ·
				</span>
				<a className={inlineLinkClass} href={SOURCE_URL} rel="noopener">
					Source
					<ExternalIcon />
				</a>
				<span className={reportTierOnly}>·</span>
				<ReportBugLink className={reportTierLinkClass} />
				<span className={widestOnly}>·</span>
				<a className={widestLinkClass} href={AUTHOR_URL} rel="noopener">
					martonpaulo.com
					<ExternalIcon />
				</a>
			</p>
		</div>
	);
}

/** The small-window screen's footer: centred at the foot, in its secondary text tone. */
export function ScreenCredit() {
	return (
		<footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 pb-6 text-center text-muted-foreground text-xs">
			<p>
				Developed by Marton Paulo · MIT licensed · © 2026 AtlasTint
				contributors.
			</p>
			<nav aria-label="Project links" className="flex gap-4">
				<CreditLinks />
			</nav>
		</footer>
	);
}
