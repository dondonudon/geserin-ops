"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";

import { useEffect, useState } from "react";
import { ClickRefField } from "@/components/leads/ClickRefField";
import { LeadSourceField } from "@/components/leads/LeadSourceField";
import { AddressListInput, emptyLocation } from "@/components/shared/AddressListInput";
import type { LocationValue } from "@/components/shared/LocationInput";
import { Button, Field, FormError, Input, PageHeader, Select, Textarea } from "@/components/ui";
import type { ClickRefClaimMethod, ClickRefRow } from "@/lib/clickRefs";
import { CUSTOMER_PREFIX_OPTIONS, type CustomerPrefix } from "@/lib/constants";
import { type CustomerDuplicate, findDuplicateCustomer } from "@/lib/customerDuplicates";
import { replaceLeadAddresses } from "@/lib/leadAddresses";
import { withLeadSource } from "@/lib/leadSource";
import { createClient } from "@/lib/supabase/client";
import { attachClickRefAction } from "../actions";

type Customer = CustomerDuplicate;

/**
 * Create new lead form.
 * Supports pre-selecting a customer via ?customer_id= query param.
 */
export default function NewLeadPage() {
	const router = useRouter();
	const sp = useSearchParams();
	const preselectedCustomerId = sp.get("customer_id");
	const t = useTranslations("forms.lead");
	const tCustomerForm = useTranslations("forms.customer");
	const tButtons = useTranslations("common.buttons");
	const tCustomerType = useTranslations("entity.customerType");

	const [customers, setCustomers] = useState<Customer[]>([]);
	const [form, setForm] = useState({
		customer_id: preselectedCustomerId ?? "",
		preferred_date: "",
		source: "",
		notes: "",
		// New customer inline fields
		new_customer_prefix: "",
		new_customer_name: "",
		new_customer_phone: "",
		new_customer_type: "individual",
		new_customer_company_name: "",
	});
	const [pickups, setPickups] = useState<LocationValue[]>([{ ...emptyLocation }]);
	const [destinations, setDestinations] = useState<LocationValue[]>([{ ...emptyLocation }]);
	const [createNewCustomer, setCreateNewCustomer] = useState(!preselectedCustomerId);
	const [clickRef, setClickRef] = useState("");
	const [resolvedClick, setResolvedClick] = useState<ClickRefRow | null>(null);
	const [claimMethod, setClaimMethod] = useState<ClickRefClaimMethod>("token");
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		const supabase = createClient();
		supabase
			.from("customers")
			.select("id, prefix, name, phone")
			.order("name")
			.then(({ data }) => setCustomers(data ?? []));
	}, []);

	// Phone for the click-ref recovery lookup: the new customer being typed, or the
	// existing customer being attached.
	const selectedCustomer = customers.find((c) => c.id === form.customer_id);
	const phoneForLookup = createNewCustomer
		? form.new_customer_phone.trim()
		: (selectedCustomer?.phone ?? "");

	function handleChange(
		e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
	) {
		setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
	}

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault();
		setError(null);
		setSaving(true);

		try {
			const supabase = createClient();
			let customerId = form.customer_id;

			// Create new customer if needed
			if (createNewCustomer) {
				if (!form.new_customer_name.trim()) throw new Error("Customer name is required.");
				const { data: currentCustomers, error: customersErr } = await supabase
					.from("customers")
					.select("id, prefix, name, phone");
				if (customersErr) throw customersErr;
				// A repeat customer is the normal case, not an error: match on the
				// normalised phone (or name) and attach the lead to the record we
				// already have instead of blocking the operator or creating a twin.
				const existingCustomer = findDuplicateCustomer(currentCustomers ?? [], {
					name: form.new_customer_name,
					phone: form.new_customer_phone,
				});
				if (existingCustomer) {
					customerId = existingCustomer.id;
				} else {
					const { data: newCust, error: custErr } = await supabase
						.from("customers")
						.insert({
							prefix: (form.new_customer_prefix as CustomerPrefix) || null,
							name: form.new_customer_name.trim(),
							phone: form.new_customer_phone.trim() || null,
							type: form.new_customer_type as "individual" | "corporate",
							company_name:
								form.new_customer_type === "corporate"
									? form.new_customer_company_name.trim() || null
									: null,
						})
						.select("id")
						.single();
					if (custErr) throw custErr;
					customerId = newCust.id;
				}
			} else {
				if (!customerId) throw new Error("Please select a customer.");
			}

			// A click another lead already claimed must not be attached twice. The
			// form saves with the operator's own source; the server action claims
			// the click and writes its attribution only when the claim wins. A
			// failure leaves the lead attachable from the detail page.
			const claimableClick = resolvedClick && !resolvedClick.consumed_by ? resolvedClick : null;

			const attribution = withLeadSource(null, form.source);

			const { data: lead, error: leadErr } = await supabase
				.from("leads")
				.insert({
					customer_id: customerId,
					preferred_date: form.preferred_date || null,
					attribution,
					notes: form.notes.trim() || null,
					status: "new",
				})
				.select("id")
				.single();
			if (leadErr) throw leadErr;

			// Claim the click once the lead exists. The server action also writes the
			// click attribution and reports the conversion with the click's own GA
			// identity. A refusal means another lead took it between the lookup and
			// the save; the lead keeps only the operator's source and can still be
			// attached from the detail page.
			if (claimableClick) {
				const result = await attachClickRefAction(claimableClick.token, lead.id, claimMethod);
				if (!result.ok) {
					console.warn("[lead-new] click attach refused:", claimableClick.token, result.reason);
				}
			}

			await replaceLeadAddresses(supabase, lead.id, pickups, destinations);

			router.push(`/leads/${lead.id}`);
			// Leave saving=true — button stays in loading state until navigation unmounts this page
		} catch (err: unknown) {
			setError(err instanceof Error ? err.message : "An error occurred.");
			setSaving(false);
		}
	}

	return (
		<div className="space-y-6">
			<PageHeader title={t("newTitle")} />

			<form onSubmit={handleSubmit} className="space-y-5 max-w-lg" noValidate autoComplete="off">
				{error && <FormError>{error}</FormError>}

				{/* Customer selection */}
				<fieldset className="space-y-3">
					<legend className="text-sm font-medium text-ink">{t("customer")}</legend>
					<div className="flex gap-4">
						<label className="flex items-center gap-2 text-sm text-ink">
							<input
								type="radio"
								name="customer_mode"
								checked={!createNewCustomer}
								onChange={() => setCreateNewCustomer(false)}
								className="text-primary"
							/>
							{t("existingCustomer")}
						</label>
						<label className="flex items-center gap-2 text-sm text-ink">
							<input
								type="radio"
								name="customer_mode"
								checked={createNewCustomer}
								onChange={() => setCreateNewCustomer(true)}
								className="text-primary"
							/>
							{t("newCustomer")}
						</label>
					</div>

					{createNewCustomer ? (
						<div className="space-y-3 pl-1">
							<Field label={tCustomerForm("prefix")} htmlFor="new_customer_prefix">
								<Select
									id="new_customer_prefix"
									name="new_customer_prefix"
									value={form.new_customer_prefix}
									onChange={handleChange}
								>
									<option value="">{tCustomerForm("prefixNone")}</option>
									{CUSTOMER_PREFIX_OPTIONS.map((p) => (
										<option key={p} value={p}>
											{p}.
										</option>
									))}
								</Select>
							</Field>
							<Field label={t("name")} htmlFor="new_customer_name" required>
								<Input
									id="new_customer_name"
									name="new_customer_name"
									type="text"
									value={form.new_customer_name}
									onChange={handleChange}
								/>
							</Field>
							<Field label={tCustomerForm("type")} htmlFor="new_customer_type">
								<Select
									id="new_customer_type"
									name="new_customer_type"
									value={form.new_customer_type}
									onChange={handleChange}
								>
									<option value="individual">{tCustomerType("individual")}</option>
									<option value="corporate">{tCustomerType("corporate")}</option>
								</Select>
							</Field>
							{form.new_customer_type === "corporate" && (
								<Field label={tCustomerForm("companyName")} htmlFor="new_customer_company_name">
									<Input
										id="new_customer_company_name"
										name="new_customer_company_name"
										type="text"
										value={form.new_customer_company_name}
										onChange={handleChange}
									/>
								</Field>
							)}
							<Field label={t("phone")} htmlFor="new_customer_phone">
								<Input
									id="new_customer_phone"
									name="new_customer_phone"
									type="tel"
									value={form.new_customer_phone}
									onChange={handleChange}
								/>
							</Field>
						</div>
					) : (
						<Select
							name="customer_id"
							value={form.customer_id}
							onChange={handleChange}
							aria-label="Select existing customer"
						>
							<option value="">— Select customer —</option>
							{customers.map((c) => (
								<option key={c.id} value={c.id}>
									{c.name}
									{c.phone ? ` (${c.phone})` : ""}
								</option>
							))}
						</Select>
					)}
				</fieldset>

				{/* Addresses */}
				<Field label={t("pickup")}>
					<AddressListInput
						values={pickups}
						onChange={setPickups}
						idPrefix="pickup"
						itemLabel={t("pickupLabel")}
						addLabel={t("addPickup")}
						removeLabel={t("removeAddress")}
						placeholder="Search pickup address…"
					/>
				</Field>

				<Field label={t("destination")}>
					<AddressListInput
						values={destinations}
						onChange={setDestinations}
						idPrefix="destination"
						itemLabel={t("destinationLabel")}
						addLabel={t("addDestination")}
						removeLabel={t("removeAddress")}
						placeholder="Search destination address…"
					/>
				</Field>

				<Field label={t("preferredDate")} htmlFor="preferred_date">
					<Input
						id="preferred_date"
						name="preferred_date"
						type="date"
						value={form.preferred_date}
						onChange={handleChange}
						className="w-auto"
					/>
				</Field>

				{/* Provenance */}
				<ClickRefField
					id="click_ref"
					value={clickRef}
					onChange={setClickRef}
					resolved={resolvedClick}
					onResolved={setResolvedClick}
					onClaimMethodChange={setClaimMethod}
					phone={phoneForLookup || undefined}
				/>

				<LeadSourceField
					id="source"
					value={form.source}
					onChange={(source) => setForm((prev) => ({ ...prev, source }))}
				/>

				<Field label={t("notes")} htmlFor="notes">
					<Textarea
						id="notes"
						name="notes"
						rows={3}
						value={form.notes}
						onChange={handleChange}
						className="resize-none"
					/>
				</Field>

				<div className="flex gap-3">
					<Button type="submit" loading={saving} variant="primary" size="md">
						{saving ? tButtons("saving") : t("createLead")}
					</Button>
					<Button type="button" onClick={() => router.back()} variant="secondary" size="md">
						{tButtons("cancel")}
					</Button>
				</div>
			</form>
		</div>
	);
}
