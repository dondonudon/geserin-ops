"use client";

import { Sparkles } from "lucide-react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui";

/**
 * Submits the generate action.
 *
 * `useFormStatus` needs to live in a child of the form, hence the split: the
 * pending state belongs to the form, not to this component's own state.
 */
function Submit({ label, pendingLabel }: { label: string; pendingLabel: string }) {
	const { pending } = useFormStatus();
	return (
		<Button type="submit" variant="secondary" size="sm" loading={pending}>
			{!pending && <Sparkles size={14} aria-hidden />}
			{pending ? pendingLabel : label}
		</Button>
	);
}

export function GenerateInsightsButton({
	action,
	label,
	pendingLabel,
}: {
	action: () => Promise<void>;
	label: string;
	pendingLabel: string;
}) {
	return (
		<form action={action}>
			<Submit label={label} pendingLabel={pendingLabel} />
		</form>
	);
}
