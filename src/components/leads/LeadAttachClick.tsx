"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { attachClickRefAction } from "@/app/(dashboard)/leads/actions";
import { Button, Card, CardHeader } from "@/components/ui";
import type { ClickRefClaimMethod, ClickRefRow } from "@/lib/clickRefs";
import { ClickRefField } from "./ClickRefField";

/**
 * Recovery control for a lead created before its `[Ref: G-…]` was found.
 *
 * The same three lookup paths as the new-lead form, but the attribution write
 * and the conversion happen on the server after the click is claimed.
 */
export function LeadAttachClick({ leadId, phone }: { leadId: string; phone: string | null }) {
	const t = useTranslations("pages.leadDetail");
	const [token, setToken] = useState("");
	const [resolved, setResolved] = useState<ClickRefRow | null>(null);
	const [method, setMethod] = useState<ClickRefClaimMethod>("token");
	const [state, setState] = useState<"idle" | "saving" | "success" | "error">("idle");
	const [message, setMessage] = useState("");

	async function attach() {
		if (!resolved || resolved.consumed_by || state === "saving") return;
		setState("saving");
		setMessage("");

		try {
			const result = await attachClickRefAction(resolved.token, leadId, method);
			if (result.ok) {
				setResolved({ ...resolved, consumed_by: leadId });
				setState("success");
				setMessage(t("attachClickSuccess"));
				return;
			}

			let reason = t("attachClickFailed");
			switch (result.reason) {
				case "attached":
					reason = t("attachClickAttached");
					break;
				case "claimed":
					reason = t("attachClickClaimed");
					break;
				case "lead":
					reason = t("attachClickLeadMissing");
					break;
				case "save":
					reason = t("attachClickSaveFailed");
					break;
			}
			setState("error");
			setMessage(reason);
		} catch {
			setState("error");
			setMessage(t("attachClickFailed"));
		}
	}

	return (
		<Card>
			<CardHeader title={t("attachClick")} />
			<div className="space-y-3 p-5">
				<p className="text-xs text-ink-muted">{t("attachClickHint")}</p>
				<ClickRefField
					id="attach_click_ref"
					value={token}
					onChange={setToken}
					resolved={resolved}
					onResolved={(row) => {
						setResolved(row);
						setState("idle");
						setMessage("");
					}}
					onClaimMethodChange={setMethod}
					phone={phone ?? undefined}
				/>
				<div className="flex flex-wrap items-center gap-3">
					<Button
						type="button"
						variant="secondary"
						onClick={() => void attach()}
						loading={state === "saving"}
						disabled={!resolved || Boolean(resolved.consumed_by) || state === "success"}
					>
						{t("attachClickAction")}
					</Button>
					{message ? (
						<p
							role="status"
							className={state === "error" ? "text-xs text-warning" : "text-xs text-success-text"}
						>
							{message}
						</p>
					) : null}
				</div>
			</div>
		</Card>
	);
}
