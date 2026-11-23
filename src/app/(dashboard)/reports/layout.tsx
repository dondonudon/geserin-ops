import { ReportsTabs } from "@/components/reports/ReportsTabs";

/**
 * Reports area layout. Mounts the Overview / P&L / Yearly switch once, under the
 * primary Money area tabs that DashboardShell renders above this.
 */
export default function ReportsLayout({ children }: { children: React.ReactNode }) {
	return (
		<div className="space-y-6">
			<ReportsTabs />
			{children}
		</div>
	);
}
