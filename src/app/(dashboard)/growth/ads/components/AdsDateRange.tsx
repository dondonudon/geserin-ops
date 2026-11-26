"use client";

import { useTranslations } from "next-intl";
import { RangeTabs } from "@/components/ui/RangeTabs";
import type { RangePreset } from "@/lib/search-console/dates";

const PRESETS: RangePreset[] = ["28d", "3m"];

/** Ads preset switcher — the shared control, bound to this tab's translations. */
export function AdsDateRange({ current }: { current: RangePreset }) {
	const t = useTranslations("pages.ads.range");
	return (
		<RangeTabs
			current={current}
			presets={PRESETS}
			labels={{ "28d": t("28d"), "3m": t("3m") }}
			ariaLabel={t("label")}
		/>
	);
}
