"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import type { RangePreset } from "@/lib/search-console/dates";
import { cn } from "@/lib/utils";

/**
 * Preset range switcher shared by the growth dashboards. Pushes `?range=` and
 * lets the Server Component re-fetch; there is no client-side data layer.
 *
 * Lives here rather than being duplicated per tab: SEO and Analytics must feel
 * identical, and a second copy would drift the moment one of them gains a preset.
 */
export function RangeTabs({
	current,
	presets,
	labels,
	ariaLabel,
}: {
	current: RangePreset;
	presets: readonly RangePreset[];
	labels: Record<RangePreset, string>;
	ariaLabel: string;
}) {
	const router = useRouter();
	const pathname = usePathname();
	const [isPending, startTransition] = useTransition();

	const select = (preset: RangePreset) => {
		if (preset === current) return;
		startTransition(() => {
			router.push(`${pathname}?range=${preset}`);
		});
	};

	return (
		<div
			className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface p-1"
			role="tablist"
			aria-label={ariaLabel}
		>
			{presets.map((preset) => {
				const active = preset === current;
				return (
					<button
						key={preset}
						type="button"
						role="tab"
						aria-selected={active}
						disabled={isPending}
						onClick={() => select(preset)}
						className={cn(
							"px-3 py-1.5 text-sm font-semibold rounded-md transition-colors disabled:opacity-60",
							active ? "bg-primary text-primary-fg" : "text-ink-muted hover:text-ink",
						)}
					>
						{labels[preset]}
					</button>
				);
			})}
		</div>
	);
}
