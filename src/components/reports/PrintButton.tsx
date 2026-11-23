"use client";

import { Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui";

/** Puts back the page title captured before printing, if one was captured. */
function restoreTitleIfChanged(tracker: { current: string | null }) {
	if (tracker.current !== null) {
		document.title = tracker.current;
		tracker.current = null;
	}
}

/**
 * "Print / PDF" — saves the current report through the browser's print dialog,
 * where "Save as PDF" is a destination on every desktop browser.
 *
 * Deliberately NOT a @react-pdf document. The report pages render on the server
 * and carry an inline SVG chart; a react-pdf twin would be a second
 * implementation of the same statement, free to drift from the numbers on
 * screen, and it would force a whole year's rows through props to the client.
 * The print stylesheet in globals.css does the real work: it strips the app
 * chrome, forces the light palette (so dark mode never prints white-on-white)
 * and compacts tables to A4.
 *
 * `document.title` is swapped first because that is the filename the browser
 * suggests for the saved PDF. It is restored on `afterprint`, with a timeout
 * fallback for engines that don't fire it.
 */
export function PrintButton({ filename }: { filename: string }) {
	const t = useTranslations("common.actions");
	const restoreTitle = useRef<string | null>(null);

	useEffect(() => {
		const onAfterPrint = () => restoreTitleIfChanged(restoreTitle);
		window.addEventListener("afterprint", onAfterPrint);
		return () => window.removeEventListener("afterprint", onAfterPrint);
	}, []);

	const handlePrint = () => {
		restoreTitle.current = document.title;
		document.title = filename;
		window.print();
		// window.print() blocks in Chrome, but not in every engine.
		window.setTimeout(() => restoreTitleIfChanged(restoreTitle), 1500);
	};

	return (
		<Button variant="secondary" size="sm" onClick={handlePrint} className="print:hidden">
			<Printer size={15} className="shrink-0" aria-hidden="true" />
			{t("printPdf")}
		</Button>
	);
}
