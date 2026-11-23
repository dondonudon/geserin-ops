"use client";

import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";

/**
 * Year selector for the yearly report. Mirrors MonthPicker: pushes `?year=YYYY`
 * onto the current path so the page stays shareable.
 */
export function YearPicker({ value }: { value: number }) {
	const router = useRouter();
	const pathname = usePathname();
	const [isPending, startTransition] = useTransition();

	const navigate = (year: number) => {
		startTransition(() => {
			router.push(`${pathname}?year=${year}`);
		});
	};

	// Keep the selected year in the list even when browsing far back.
	const currentYear = new Date().getFullYear();
	const yearSet = new Set(Array.from({ length: 5 }, (_, i) => currentYear - 4 + i));
	yearSet.add(value);
	const years = Array.from(yearSet).sort((a, b) => a - b);

	return (
		<div
			className={`flex items-center gap-1 transition-opacity print:hidden ${isPending ? "opacity-50 pointer-events-none" : ""}`}
		>
			<button
				type="button"
				onClick={() => navigate(value - 1)}
				disabled={isPending}
				className="p-1.5 rounded hover:bg-subtle text-ink-muted hover:text-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
				aria-label="Previous year"
			>
				{isPending ? <Loader2 size={15} className="animate-spin" /> : <ChevronLeft size={15} />}
			</button>

			<select
				value={value}
				onChange={(e) => navigate(Number(e.target.value))}
				disabled={isPending}
				className="rounded px-1 text-sm font-medium text-ink bg-transparent border-none outline-none cursor-pointer hover:text-primary-text transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
			>
				{years.map((y) => (
					<option key={y} value={y}>
						{y}
					</option>
				))}
			</select>

			<button
				type="button"
				onClick={() => navigate(value + 1)}
				disabled={isPending}
				className="p-1.5 rounded hover:bg-subtle text-ink-muted hover:text-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
				aria-label="Next year"
			>
				{isPending ? <Loader2 size={15} className="animate-spin" /> : <ChevronRight size={15} />}
			</button>
		</div>
	);
}
