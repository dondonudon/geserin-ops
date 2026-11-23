"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/**
 * Second-level tabs inside Reports (Overview / P&L / Yearly). Rendered by the
 * reports layout, so it appears once under the primary Money area tabs.
 * Deliberately a segmented control rather than another underline bar, to read as
 * subordinate to the section tabs above it.
 */
const TABS = [
	{ href: "/reports", key: "overview" },
	{ href: "/reports/pl", key: "pnl" },
	{ href: "/reports/yearly", key: "yearly" },
] as const;

export function ReportsTabs() {
	const pathname = usePathname();
	const t = useTranslations("pages.reports.tabs");

	return (
		<nav
			aria-label={t("ariaLabel")}
			className="inline-flex items-center gap-0.5 rounded-lg border border-line bg-subtle p-0.5"
		>
			{TABS.map((tab) => {
				const active = pathname === tab.href;
				return (
					<Link
						key={tab.href}
						href={tab.href}
						aria-current={active ? "page" : undefined}
						className={cn(
							"rounded-md px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
							active ? "bg-surface text-ink shadow-token" : "text-ink-muted hover:text-ink",
						)}
					>
						{t(tab.key)}
					</Link>
				);
			})}
		</nav>
	);
}
