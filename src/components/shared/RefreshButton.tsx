"use client";

import { RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui";
import type { RefreshResult } from "@/lib/growth/refresh";

/** The per-source refresh namespaces, which share one key set. */
export type RefreshNamespace = "pages.seo.refresh" | "pages.ga4.refresh" | "pages.ads.refresh";

/**
 * Manual re-sync button, shared by the SEO, Analytics and Ads tabs.
 *
 * The action is passed in rather than imported so this component carries no
 * server-only import: it only knows the outcome shape. Every tab runs the same
 * three-state wording, and a refresh re-fetches the source's finalized window —
 * it never invents data Google has not published yet.
 */
export function RefreshButton({
	action,
	namespace,
}: {
	action: () => Promise<RefreshResult>;
	namespace: RefreshNamespace;
}) {
	const t = useTranslations(namespace);
	const [pending, setPending] = useState(false);
	const [message, setMessage] = useState<string | null>(null);

	const onClick = async () => {
		setPending(true);
		setMessage(null);
		try {
			const res = await action();
			setMessage(res.ok ? t("done") : t(res.reason));
		} catch {
			setMessage(t("error"));
		} finally {
			setPending(false);
		}
	};

	return (
		<div className="flex items-center gap-2">
			{message && <span className="text-sm text-ink-muted">{message}</span>}
			<Button
				type="button"
				variant="secondary"
				size="sm"
				loading={pending}
				onClick={onClick}
				title={t("hint")}
			>
				<RefreshCw size={14} aria-hidden />
				{t("button")}
			</Button>
		</div>
	);
}
