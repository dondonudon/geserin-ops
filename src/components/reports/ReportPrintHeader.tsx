/**
 * Print-only masthead for a report.
 *
 * On screen the page header carries the title and a date picker; on paper the
 * picker is hidden, so the period and the generation time have to be baked into
 * the document. It also makes each printed page set self-describing once it is
 * detached from the app.
 */
export function ReportPrintHeader({ title, meta }: { title: string; meta: string[] }) {
	return (
		<div className="mb-4 hidden print:block">
			<h1 className="text-base font-bold text-ink">{title}</h1>
			{meta.map((line) => (
				<p key={line} className="mt-0.5 text-[10px] text-ink-muted">
					{line}
				</p>
			))}
		</div>
	);
}
