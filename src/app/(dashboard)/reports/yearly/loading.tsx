import { Skeleton, SkeletonHeader } from "@/components/shared/Skeleton";

/**
 * Shape-matched loading skeleton for the yearly report.
 * Mirrors: header → 4-up stat cards → monthly table → chart + YoY grid.
 */
export default function YearlyReportLoading() {
	return (
		<div className="space-y-6">
			<SkeletonHeader />

			<section className="grid grid-cols-2 gap-4 xl:grid-cols-4">
				{Array.from({ length: 4 }, (_, i) => i).map((i) => (
					<div
						key={i}
						className="rounded-xl border border-line bg-surface shadow-token p-4 space-y-2"
					>
						<Skeleton className="h-3 w-24" />
						<Skeleton className="h-7 w-32" />
						<Skeleton className="h-3 w-20" />
					</div>
				))}
			</section>

			<div className="rounded-xl border border-line bg-surface shadow-token overflow-hidden">
				<div className="px-5 py-4 border-b border-line">
					<Skeleton className="h-4 w-36" />
				</div>
				<div className="p-5 space-y-3">
					<div className="flex gap-6">
						<Skeleton className="h-3 w-16" />
						{Array.from({ length: 6 }, (_, i) => i).map((i) => (
							<Skeleton key={i} className="h-3 w-20 ml-auto" />
						))}
					</div>
					{Array.from({ length: 12 }, (_, i) => i).map((i) => (
						<div key={i} className="flex gap-6">
							<Skeleton className="h-3 w-16" />
							{Array.from({ length: 6 }, (_, j) => j).map((j) => (
								<Skeleton key={j} className="h-3 w-20 ml-auto" />
							))}
						</div>
					))}
				</div>
			</div>

			<div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
				{Array.from({ length: 2 }, (_, i) => i).map((i) => (
					<div
						key={i}
						className="rounded-xl border border-line bg-surface shadow-token p-5 space-y-3"
					>
						<Skeleton className="h-4 w-32" />
						<Skeleton className="h-28 w-full" />
					</div>
				))}
			</div>
		</div>
	);
}
