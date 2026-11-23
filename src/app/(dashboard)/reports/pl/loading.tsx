import { Skeleton, SkeletonHeader } from "@/components/shared/Skeleton";

/**
 * Shape-matched loading skeleton for the P&L statement.
 * Mirrors: header → comparative statement card → notes card.
 */
export default function PnlLoading() {
	return (
		<div className="space-y-6">
			<SkeletonHeader />

			<div className="rounded-xl border border-line bg-surface shadow-token overflow-hidden">
				<div className="px-5 py-4 border-b border-line">
					<Skeleton className="h-4 w-32" />
				</div>
				<div className="p-5 space-y-3">
					{/* Header row: label + three period columns */}
					<div className="flex gap-6">
						<Skeleton className="h-3 w-24" />
						<Skeleton className="h-3 w-20 ml-auto" />
						<Skeleton className="h-3 w-20" />
						<Skeleton className="h-3 w-20" />
					</div>
					{Array.from({ length: 10 }, (_, i) => i).map((i) => (
						<div key={i} className="flex gap-6">
							<Skeleton className="h-3 w-32" />
							<Skeleton className="h-3 w-20 ml-auto" />
							<Skeleton className="h-3 w-20" />
							<Skeleton className="h-3 w-20" />
						</div>
					))}
				</div>
			</div>

			<div className="rounded-xl border border-line bg-surface shadow-token p-5 space-y-2">
				<Skeleton className="h-3 w-full" />
				<Skeleton className="h-3 w-4/5" />
			</div>
		</div>
	);
}
