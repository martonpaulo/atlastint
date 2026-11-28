import { Button } from "@atlastint/ui/components/button";
import { MapIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";

import { ScreenCredit } from "@/components/site-credit";
import { presetSelectId } from "@/features/atlas/components/atlas-app";
import { useAtlasStore } from "@/features/atlas/store";

/** The content is owner decision D5 B: one screen, no multi-step tutorial (#64). */
const tips = [
	"Click a country on the map to mark it.",
	"Search in the list on the left to find a place by name or code.",
	"Progress stays only in this browser, so use Export to keep a copy.",
] as const;

export function WelcomeScreen({ onEnter }: { onEnter: () => void }) {
	const enterRef = useRef<HTMLButtonElement>(null);

	useEffect(() => enterRef.current?.focus(), []);

	return (
		<main className="bg-background text-foreground grid min-h-svh grid-rows-[1fr_auto]">
			{/* The column is a container: its width cap is the page column, and the text fills it. */}
			<div className="w-full max-w-xl place-self-center">
				<section
					className="px-8 py-10 text-center"
					aria-labelledby="welcome-title"
				>
					<div className="bg-primary text-primary-foreground shadow-card mx-auto mb-6 grid size-16 place-items-center rounded-xl">
						<MapIcon className="size-7" aria-hidden="true" />
					</div>
					<h1
						id="welcome-title"
						className="font-serif text-4xl font-semibold tracking-tight"
					>
						AtlasTint
					</h1>
					<p className="text-muted-foreground mt-4 text-base leading-7">
						Mark the places you have been and track your progress.
					</p>
					<ul className="mt-6 space-y-2 text-left text-sm leading-6">
						{tips.map((tip) => (
							<li key={tip} className="flex gap-3">
								<span
									className="bg-primary mt-2.5 size-1.5 shrink-0 rounded-full"
									aria-hidden="true"
								/>
								{tip}
							</li>
						))}
					</ul>
					<Button ref={enterRef} className="mt-8" size="lg" onClick={onEnter}>
						Open the atlas
					</Button>
				</section>
			</div>
			<ScreenCredit />
		</main>
	);
}

/**
 * Shows the welcome in place of the workspace until the visitor enters (#64).
 *
 * It sits inside the viewport gate, so an unsupported window still shows only that notice and
 * never a workspace hidden behind the welcome. Entering hands focus to the first workspace
 * control, the map preset selector, which renders before any preset loads.
 */
export function WelcomeGate({ children }: { children: ReactNode }) {
	const hydrated = useAtlasStore(({ hydrated: ready }) => ready);
	const welcomeOpen = useAtlasStore(({ welcomeOpen: open }) => open);
	const dismissWelcome = useAtlasStore(
		({ dismissWelcome: dismiss }) => dismiss,
	);
	const entered = useRef(false);

	useEffect(() => {
		if (welcomeOpen || !entered.current) return;
		entered.current = false;
		document.getElementById(presetSelectId)?.focus();
	}, [welcomeOpen]);

	if (hydrated && welcomeOpen)
		return (
			<WelcomeScreen
				onEnter={() => {
					entered.current = true;
					dismissWelcome();
				}}
			/>
		);
	return children;
}
