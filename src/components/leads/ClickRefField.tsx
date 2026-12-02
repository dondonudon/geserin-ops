"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Button, Field, Input } from "@/components/ui";
import {
	type ClickRefRow,
	parseClickRef,
	resolveClickRef,
	searchClickRefsByPhone,
} from "@/lib/clickRefs";
import { createClient } from "@/lib/supabase/client";

/**
 * The `[Ref: G-…]` tag, turned back into a click.
 *
 * Two ways in, because the WhatsApp message is editable and much of our traffic
 * hands off from a phone number we already know:
 *  - paste the token, or the whole chat line — the resolver searches for the code
 *  - look up the last 14 days of clicks captured for the customer's phone
 *
 * Both end in the same preview, so the operator sees the campaign and the landing
 * page they are about to attach before saving. Always optional: the form still
 * saves without a ref, it just records less.
 */
export function ClickRefField({
	id,
	value,
	onChange,
	resolved,
	onResolved,
	phone,
}: {
	id: string;
	value: string;
	onChange: (value: string) => void;
	resolved: ClickRefRow | null;
	onResolved: (row: ClickRefRow | null) => void;
	/** Phone captured on the form; enables the recovery lookup. */
	phone?: string;
}) {
	const t = useTranslations("forms.lead");
	const [campaignName, setCampaignName] = useState<string | null>(null);
	const [missing, setMissing] = useState(false);
	const [lookupState, setLookupState] = useState<"idle" | "searching" | "empty" | "error">("idle");
	const [candidates, setCandidates] = useState<ClickRefRow[]>([]);
	/** Drops stale lookups when the operator keeps typing. */
	const requestSeq = useRef(0);

	async function resolveText(text: string) {
		const token = parseClickRef(text);
		const seq = ++requestSeq.current;

		if (!token) {
			setMissing(false);
			setCampaignName(null);
			onResolved(null);
			return;
		}

		const supabase = createClient();
		try {
			const row = await resolveClickRef(supabase, token);
			if (seq !== requestSeq.current) return;
			setMissing(!row);
			onResolved(row);

			if (!row?.gad_campaign_id) {
				setCampaignName(null);
				return;
			}

			// The campaign name lives in the Ads daily rows, not in the click: the
			// token stores the id Ads put on the URL.
			const { data } = await supabase
				.from("ads_campaign_daily")
				.select("campaign_name")
				.eq("campaign_id", row.gad_campaign_id)
				.order("metric_date", { ascending: false })
				.limit(1)
				.maybeSingle();
			if (seq === requestSeq.current) setCampaignName(data?.campaign_name ?? null);
		} catch {
			if (seq !== requestSeq.current) return;
			setMissing(true);
			onResolved(null);
		}
	}

	async function lookupByPhone() {
		if (!phone) return;
		const seq = ++requestSeq.current;
		setLookupState("searching");
		setCandidates([]);
		try {
			const rows = await searchClickRefsByPhone(createClient(), phone);
			if (seq !== requestSeq.current) return;
			setCandidates(rows);
			setLookupState(rows.length === 0 ? "empty" : "idle");
		} catch {
			if (seq === requestSeq.current) setLookupState("error");
		}
	}

	function pick(row: ClickRefRow) {
		onChange(row.token);
		setCandidates([]);
		setLookupState("idle");
		void resolveText(row.token);
	}

	return (
		<div className="space-y-2">
			<Field label={t("clickRef")} htmlFor={id} hint={t("clickRefHint")}>
				<Input
					id={id}
					name={id}
					value={value}
					onChange={(e) => {
						onChange(e.target.value);
						void resolveText(e.target.value);
					}}
					placeholder={t("clickRefPlaceholder")}
					autoComplete="off"
				/>
			</Field>

			{missing && value.trim() ? (
				<p className="text-xs text-warning">{t("clickRefNotFound")}</p>
			) : null}

			{resolved ? (
				<div className="rounded-lg border border-line bg-subtle/60 p-2.5 text-xs text-ink">
					<p className="font-semibold">{t("clickRefFound")}</p>
					<dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5">
						<dt className="text-ink-muted">{t("clickRefCampaign")}</dt>
						<dd>{campaignName ?? resolved.gad_campaign_id ?? "—"}</dd>
						<dt className="text-ink-muted">{t("clickRefLanding")}</dt>
						<dd className="break-all">{resolved.landing_page ?? "—"}</dd>
						<dt className="text-ink-muted">{t("clickRefWhen")}</dt>
						<dd>{new Date(resolved.created_at).toLocaleString()}</dd>
						<dt className="text-ink-muted">{t("clickRefGclid")}</dt>
						<dd>{resolved.gclid ? "✓" : "—"}</dd>
					</dl>
					<p className="mt-1 text-ink-muted">
						{resolved.consumed_by
							? t("clickRefClaimed", { lead: resolved.consumed_by.slice(0, 8) })
							: t("clickRefUnclaimed")}
					</p>
				</div>
			) : null}

			{phone ? (
				<div className="flex flex-wrap items-center gap-2">
					<Button
						type="button"
						variant="secondary"
						size="sm"
						onClick={lookupByPhone}
						loading={lookupState === "searching"}
					>
						{t("clickRefLookupPhone")}
					</Button>
					{lookupState === "empty" ? (
						<span className="text-xs text-ink-muted">{t("clickRefNoResults")}</span>
					) : null}
					{lookupState === "error" ? (
						<span className="text-xs text-warning">{t("clickRefLookupFailed")}</span>
					) : null}
				</div>
			) : (
				<p className="text-xs text-ink-muted">{t("clickRefPhoneHint")}</p>
			)}

			{candidates.length > 0 ? (
				<ul className="divide-y divide-line rounded-lg border border-line">
					{candidates.map((row) => (
						<li key={row.token}>
							<button
								type="button"
								onClick={() => pick(row)}
								className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs hover:bg-subtle"
							>
								<span className="min-w-0">
									<span className="block truncate font-medium">
										{row.landing_page ?? t("clickRefLanding")}
									</span>
									<span className="block text-ink-muted">
										{new Date(row.created_at).toLocaleString()} ·{" "}
										{row.consumed_by ? t("clickRefUsed") : t("clickRefUnclaimed")}
									</span>
								</span>
								<span className="shrink-0 font-mono text-ink-muted">{row.token}</span>
							</button>
						</li>
					))}
				</ul>
			) : null}
		</div>
	);
}
