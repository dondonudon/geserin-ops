"use client";
import { Download } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { getPdfAssets } from "@/app/actions/getPdfAssets";
import { Button } from "@/components/ui";
import { renderPdfToFit } from "@/lib/pdfFit";
import { hasBankDetails } from "@/lib/pdfSettings";
import { wantsBankDetailsPage } from "@/lib/proposalCustomFields";
import type { ProposalPDFProps } from "./ProposalPDF";

function buildProposalFilename(proposalNumber: string) {
	return `Proposal_${proposalNumber.replace(/\//g, "-")}.pdf`;
}

/**
 * How many pages this proposal is meant to have. The bank-details attachment is a
 * real second page, so the fit loop must budget for it — otherwise it would shrink
 * a correctly-sized two-pager down to the smallest scale every time.
 */
function expectedProposalPages(pdfProps: {
	bank?: ProposalPDFProps["bank"];
	customFields?: ProposalPDFProps["customFields"];
}): number {
	const showsBankPage =
		pdfProps.customFields !== undefined &&
		wantsBankDetailsPage(pdfProps.customFields) &&
		hasBankDetails(pdfProps.bank);
	return showsBankPage ? 2 : 1;
}

export function ProposalPDFDownloadButton({
	pdfProps,
	logoUrl,
	verificationToken,
}: {
	pdfProps: Omit<ProposalPDFProps, "company" | "template"> & {
		company: Omit<ProposalPDFProps["company"], "logo">;
		template: Omit<ProposalPDFProps["template"], "verificationQrUrl" | "verificationUrl">;
	};
	logoUrl: string;
	verificationToken: string;
}) {
	const tActions = useTranslations("common.actions");
	const [generating, setGenerating] = useState(false);

	const filename = buildProposalFilename(pdfProps.proposal.proposal_number);

	async function handleDownload() {
		if (generating) return;
		setGenerating(true);
		try {
			const [{ pdf }, { ProposalPDF }, { logoDataUrl, verificationQrUrl, verificationUrl }] =
				await Promise.all([
					import("@react-pdf/renderer"),
					import("./ProposalPDF"),
					getPdfAssets(logoUrl, verificationToken),
				]);
			const fullProps: ProposalPDFProps = {
				...pdfProps,
				company: { ...pdfProps.company, logo: logoDataUrl },
				template: { ...pdfProps.template, verificationQrUrl, verificationUrl },
			};
			const blob = await renderPdfToFit(
				(scale) => pdf(<ProposalPDF {...fullProps} fitScale={scale} />).toBlob(),
				{ maxPages: expectedProposalPages(fullProps) },
			);
			const url = URL.createObjectURL(blob);
			const a = document.createElement("a");
			a.href = url;
			a.download = filename;
			a.click();
			URL.revokeObjectURL(url);
		} finally {
			setGenerating(false);
		}
	}

	return (
		<Button
			variant="primary"
			size="sm"
			onClick={handleDownload}
			loading={generating}
			aria-label={`${tActions("downloadPdf")} — ${filename}`}
		>
			{!generating && <Download size={15} className="shrink-0" aria-hidden="true" />}
			{generating ? tActions("generatingPdf") : tActions("downloadPdf")}
		</Button>
	);
}
