import { redirect } from "next/navigation";

/**
 * Growth lands on the overview: it is the only screen that answers "is any of
 * this working", and it links onward to the per-source tabs.
 */
export default function GrowthPage() {
	redirect("/growth/overview");
}
