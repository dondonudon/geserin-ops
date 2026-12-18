// Full database type definitions matching the schema in supabase/migrations/

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
	public: {
		Tables: {
			customers: {
				Row: {
					id: string;
					prefix: "Mr" | "Ms" | "Mrs" | "Tn" | "Ny" | "Nn" | null;
					name: string;
					phone: string | null;
					email: string | null;
					type: "individual" | "corporate";
					company_name: string | null;
					address: string | null;
					notes: string | null;
					created_at: string;
				};
				Insert: {
					id?: string;
					prefix?: "Mr" | "Ms" | "Mrs" | "Tn" | "Ny" | "Nn" | null;
					name: string;
					phone?: string | null;
					email?: string | null;
					type?: "individual" | "corporate";
					company_name?: string | null;
					address?: string | null;
					notes?: string | null;
					created_at?: string;
				};
				Update: {
					id?: string;
					prefix?: "Mr" | "Ms" | "Mrs" | "Tn" | "Ny" | "Nn" | null;
					name?: string;
					phone?: string | null;
					email?: string | null;
					type?: "individual" | "corporate";
					company_name?: string | null;
					address?: string | null;
					notes?: string | null;
					created_at?: string;
				};
				Relationships: [];
			};
			click_refs: {
				Row: {
					token: string;
					gclid: string | null;
					gbraid: string | null;
					wbraid: string | null;
					gad_campaign_id: string | null;
					gad_source: string | null;
					utm_source: string | null;
					utm_medium: string | null;
					utm_campaign: string | null;
					utm_content: string | null;
					utm_term: string | null;
					landing_page: string | null;
					session_id: string | null;
					client_id: string | null;
					source_section: string | null;
					phone: string | null;
					consumed_by: string | null;
					consumed_at: string | null;
					created_at: string;
					updated_at: string;
				};
				Insert: {
					token: string;
					gclid?: string | null;
					gbraid?: string | null;
					wbraid?: string | null;
					gad_campaign_id?: string | null;
					gad_source?: string | null;
					utm_source?: string | null;
					utm_medium?: string | null;
					utm_campaign?: string | null;
					utm_content?: string | null;
					utm_term?: string | null;
					landing_page?: string | null;
					session_id?: string | null;
					client_id?: string | null;
					source_section?: string | null;
					phone?: string | null;
					consumed_by?: string | null;
					consumed_at?: string | null;
					created_at?: string;
					updated_at?: string;
				};
				Update: {
					token?: string;
					gclid?: string | null;
					gbraid?: string | null;
					wbraid?: string | null;
					gad_campaign_id?: string | null;
					gad_source?: string | null;
					utm_source?: string | null;
					utm_medium?: string | null;
					utm_campaign?: string | null;
					utm_content?: string | null;
					utm_term?: string | null;
					landing_page?: string | null;
					session_id?: string | null;
					client_id?: string | null;
					source_section?: string | null;
					phone?: string | null;
					consumed_by?: string | null;
					consumed_at?: string | null;
					created_at?: string;
					updated_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "click_refs_consumed_by_fkey";
						columns: ["consumed_by"];
						isOneToOne: false;
						referencedRelation: "leads";
						referencedColumns: ["id"];
					},
				];
			};
			leads: {
				Row: {
					id: string;
					customer_id: string;
					addresses_text: string | null;
					preferred_date: string | null;
					status:
						| "new"
						| "survey_scheduled"
						| "survey_done"
						| "estimating"
						| "proposal_sent"
						| "converted"
						| "closed_lost";
					closed_at: string | null;
					closed_reason: string | null;
					notes: string | null;
					intake_source: string | null;
					attribution: Json | null;
					created_by: string | null;
					created_at: string;
				};
				Insert: {
					id?: string;
					customer_id: string;
					addresses_text?: string | null;
					preferred_date?: string | null;
					status?:
						| "new"
						| "survey_scheduled"
						| "survey_done"
						| "estimating"
						| "proposal_sent"
						| "converted"
						| "closed_lost";
					closed_at?: string | null;
					closed_reason?: string | null;
					notes?: string | null;
					intake_source?: string | null;
					attribution?: Json | null;
					created_by?: string | null;
					created_at?: string;
				};
				Update: {
					id?: string;
					customer_id?: string;
					addresses_text?: string | null;
					preferred_date?: string | null;
					status?:
						| "new"
						| "survey_scheduled"
						| "survey_done"
						| "estimating"
						| "proposal_sent"
						| "converted"
						| "closed_lost";
					closed_at?: string | null;
					closed_reason?: string | null;
					notes?: string | null;
					intake_source?: string | null;
					attribution?: Json | null;
					created_by?: string | null;
					created_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "leads_customer_id_fkey";
						columns: ["customer_id"];
						isOneToOne: false;
						referencedRelation: "customers";
						referencedColumns: ["id"];
					},
				];
			};
			lead_addresses: {
				Row: {
					id: string;
					lead_id: string;
					role: "pickup" | "destination";
					seq: number;
					address: string | null;
					lat: number | null;
					lng: number | null;
					created_at: string;
				};
				Insert: {
					id?: string;
					lead_id: string;
					role: "pickup" | "destination";
					seq?: number;
					address?: string | null;
					lat?: number | null;
					lng?: number | null;
					created_at?: string;
				};
				Update: {
					id?: string;
					lead_id?: string;
					role?: "pickup" | "destination";
					seq?: number;
					address?: string | null;
					lat?: number | null;
					lng?: number | null;
					created_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "lead_addresses_lead_id_fkey";
						columns: ["lead_id"];
						isOneToOne: false;
						referencedRelation: "leads";
						referencedColumns: ["id"];
					},
				];
			};
			lead_photos: {
				Row: {
					id: string;
					lead_id: string;
					media_type: "photo" | "video";
					storage_path: string;
					caption: string | null;
					uploaded_by: string | null;
					uploaded_at: string;
				};
				Insert: {
					id?: string;
					lead_id: string;
					media_type?: "photo" | "video";
					storage_path: string;
					caption?: string | null;
					uploaded_by?: string | null;
					uploaded_at?: string;
				};
				Update: {
					id?: string;
					lead_id?: string;
					media_type?: "photo" | "video";
					storage_path?: string;
					caption?: string | null;
					uploaded_by?: string | null;
					uploaded_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "lead_photos_lead_id_fkey";
						columns: ["lead_id"];
						isOneToOne: false;
						referencedRelation: "leads";
						referencedColumns: ["id"];
					},
				];
			};
			surveys: {
				Row: {
					id: string;
					lead_id: string;
					scheduled_at: string;
					conducted_at: string | null;
					surveyor_id: string | null;
					access_notes: string | null;
					special_items: Json;
					notes: string | null;
					gcal_event_id: string | null;
					created_at: string;
				};
				Insert: {
					id?: string;
					lead_id: string;
					scheduled_at: string;
					conducted_at?: string | null;
					surveyor_id?: string | null;
					access_notes?: string | null;
					special_items?: Json;
					notes?: string | null;
					gcal_event_id?: string | null;
					created_at?: string;
				};
				Update: {
					id?: string;
					lead_id?: string;
					scheduled_at?: string;
					conducted_at?: string | null;
					surveyor_id?: string | null;
					access_notes?: string | null;
					special_items?: Json;
					notes?: string | null;
					gcal_event_id?: string | null;
					created_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "surveys_lead_id_fkey";
						columns: ["lead_id"];
						isOneToOne: false;
						referencedRelation: "leads";
						referencedColumns: ["id"];
					},
				];
			};
			survey_media: {
				Row: {
					id: string;
					survey_id: string;
					media_type: "photo" | "video";
					storage_path: string;
					caption: string | null;
					uploaded_at: string;
				};
				Insert: {
					id?: string;
					survey_id: string;
					media_type: "photo" | "video";
					storage_path: string;
					caption?: string | null;
					uploaded_at?: string;
				};
				Update: {
					id?: string;
					survey_id?: string;
					media_type?: "photo" | "video";
					storage_path?: string;
					caption?: string | null;
					uploaded_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "survey_media_survey_id_fkey";
						columns: ["survey_id"];
						isOneToOne: false;
						referencedRelation: "surveys";
						referencedColumns: ["id"];
					},
				];
			};
			job_media: {
				Row: {
					id: string;
					job_id: string;
					media_type: "photo" | "video" | "pdf";
					storage_path: string;
					file_name: string | null;
					caption: string | null;
					uploaded_at: string;
				};
				Insert: {
					id?: string;
					job_id: string;
					media_type: "photo" | "video" | "pdf";
					storage_path: string;
					file_name?: string | null;
					caption?: string | null;
					uploaded_at?: string;
				};
				Update: {
					id?: string;
					job_id?: string;
					media_type?: "photo" | "pdf";
					storage_path?: string;
					file_name?: string | null;
					caption?: string | null;
					uploaded_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "job_media_job_id_fkey";
						columns: ["job_id"];
						isOneToOne: false;
						referencedRelation: "jobs";
						referencedColumns: ["id"];
					},
				];
			};
			proposals: {
				Row: {
					id: string;
					lead_id: string;
					proposal_number: string;
					service_type: string;
					status: "draft" | "sent" | "negotiating" | "approved" | "lost" | "expired";
					final_price: number | null;
					closed_reason: string | null;
					closed_at: string | null;
					approved_at: string | null;
					pdf_url: string | null;
					custom_fields: Json | null;
					created_by: string | null;
					created_at: string;
					verification_token: string;
				};
				Insert: {
					id?: string;
					lead_id: string;
					proposal_number: string;
					service_type: string;
					status?: "draft" | "sent" | "negotiating" | "approved" | "lost" | "expired";
					final_price?: number | null;
					closed_reason?: string | null;
					closed_at?: string | null;
					approved_at?: string | null;
					pdf_url?: string | null;
					custom_fields?: Json | null;
					created_by?: string | null;
					created_at?: string;
				};
				Update: {
					id?: string;
					lead_id?: string;
					proposal_number?: string;
					service_type?: string;
					status?: "draft" | "sent" | "negotiating" | "approved" | "lost" | "expired";
					final_price?: number | null;
					closed_reason?: string | null;
					closed_at?: string | null;
					approved_at?: string | null;
					pdf_url?: string | null;
					custom_fields?: Json | null;
					created_by?: string | null;
					created_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "proposals_lead_id_fkey";
						columns: ["lead_id"];
						isOneToOne: false;
						referencedRelation: "leads";
						referencedColumns: ["id"];
					},
				];
			};
			estimations: {
				Row: {
					id: string;
					proposal_id: string;
					engine_version: string;
					inputs: Json;
					settings_snapshot: Json;
					outputs: Json;
					overrides: Json | null;
					created_by: string | null;
					created_at: string;
					updated_at: string;
				};
				Insert: {
					id?: string;
					proposal_id: string;
					engine_version: string;
					inputs: Json;
					settings_snapshot: Json;
					outputs: Json;
					overrides?: Json | null;
					created_by?: string | null;
					created_at?: string;
					updated_at?: string;
				};
				Update: {
					id?: string;
					proposal_id?: string;
					engine_version?: string;
					inputs?: Json;
					settings_snapshot?: Json;
					outputs?: Json;
					overrides?: Json | null;
					created_by?: string | null;
					created_at?: string;
					updated_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "estimations_proposal_id_fkey";
						columns: ["proposal_id"];
						isOneToOne: false;
						referencedRelation: "proposals";
						referencedColumns: ["id"];
					},
				];
			};
			proposal_revisions: {
				Row: {
					id: string;
					proposal_id: string;
					version_number: number;
					price: number;
					changed_by: string;
					note: string | null;
					created_at: string;
				};
				Insert: {
					id?: string;
					proposal_id: string;
					version_number: number;
					price: number;
					changed_by: string;
					note?: string | null;
					created_at?: string;
				};
				Update: {
					id?: string;
					proposal_id?: string;
					version_number?: number;
					price?: number;
					changed_by?: string;
					note?: string | null;
					created_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "proposal_revisions_proposal_id_fkey";
						columns: ["proposal_id"];
						isOneToOne: false;
						referencedRelation: "proposals";
						referencedColumns: ["id"];
					},
				];
			};
			jobs: {
				Row: {
					id: string;
					proposal_id: string;
					job_number: string;
					status: "scheduled" | "cancelled";
					move_date: string;
					move_time: string | null;
					move_end_date: string | null;
					move_end_time: string | null;
					base_revenue: number;
					revenue: number;
					expense_lock_override: boolean;
					gcal_event_id: string | null;
					notes: string | null;
					created_by: string | null;
					created_at: string;
				};
				Insert: {
					id?: string;
					proposal_id: string;
					job_number: string;
					status?: "scheduled" | "cancelled";
					move_date: string;
					move_time?: string | null;
					move_end_date?: string | null;
					move_end_time?: string | null;
					base_revenue?: number;
					revenue?: number;
					expense_lock_override?: boolean;
					gcal_event_id?: string | null;
					notes?: string | null;
					created_by?: string | null;
					created_at?: string;
				};
				Update: {
					id?: string;
					proposal_id?: string;
					job_number?: string;
					status?: "scheduled" | "cancelled";
					move_date?: string;
					move_time?: string | null;
					move_end_date?: string | null;
					move_end_time?: string | null;
					base_revenue?: number;
					revenue?: number;
					expense_lock_override?: boolean;
					gcal_event_id?: string | null;
					notes?: string | null;
					created_by?: string | null;
					created_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "jobs_proposal_id_fkey";
						columns: ["proposal_id"];
						isOneToOne: false;
						referencedRelation: "proposals";
						referencedColumns: ["id"];
					},
				];
			};
			fleet: {
				Row: {
					id: string;
					name: string;
					phone: string | null;
					contact_person: string | null;
					vehicle_types: string[];
					service_areas: string[];
					rate_assumptions: Json;
					bank_name: string | null;
					bank_account: string | null;
					notes: string | null;
					is_active: boolean;
					created_at: string;
				};
				Insert: {
					id?: string;
					name: string;
					phone?: string | null;
					contact_person?: string | null;
					vehicle_types?: string[];
					service_areas?: string[];
					rate_assumptions?: Json;
					bank_name?: string | null;
					bank_account?: string | null;
					notes?: string | null;
					is_active?: boolean;
					created_at?: string;
				};
				Update: {
					id?: string;
					name?: string;
					phone?: string | null;
					contact_person?: string | null;
					vehicle_types?: string[];
					service_areas?: string[];
					rate_assumptions?: Json;
					bank_name?: string | null;
					bank_account?: string | null;
					notes?: string | null;
					is_active?: boolean;
					created_at?: string;
				};
				Relationships: [];
			};
			crew: {
				Row: {
					id: string;
					name: string;
					phone: string | null;
					skills: string[] | null;
					daily_rate: number | null;
					availability_status: string | null;
					emergency_contact: string | null;
					notes: string | null;
					is_active: boolean;
					created_at: string;
				};
				Insert: {
					id?: string;
					name: string;
					phone?: string | null;
					skills?: string[] | null;
					daily_rate?: number | null;
					availability_status?: string | null;
					emergency_contact?: string | null;
					notes?: string | null;
					is_active?: boolean;
					created_at?: string;
				};
				Update: {
					id?: string;
					name?: string;
					phone?: string | null;
					skills?: string[] | null;
					daily_rate?: number | null;
					availability_status?: string | null;
					emergency_contact?: string | null;
					notes?: string | null;
					is_active?: boolean;
					created_at?: string;
				};
				Relationships: [];
			};
			job_assignments: {
				Row: {
					id: string;
					job_id: string;
					assignment_type: "fleet" | "crew";
					fleet_id: string | null;
					crew_id: string | null;
					role: string | null;
					daily_rate: number | null;
					days: number | null;
					created_at: string;
				};
				Insert: {
					id?: string;
					job_id: string;
					assignment_type: "fleet" | "crew";
					fleet_id?: string | null;
					crew_id?: string | null;
					role?: string | null;
					daily_rate?: number | null;
					days?: number | null;
					created_at?: string;
				};
				Update: {
					id?: string;
					job_id?: string;
					assignment_type?: "fleet" | "crew";
					fleet_id?: string | null;
					crew_id?: string | null;
					role?: string | null;
					daily_rate?: number | null;
					days?: number | null;
					created_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "job_assignments_job_id_fkey";
						columns: ["job_id"];
						isOneToOne: false;
						referencedRelation: "jobs";
						referencedColumns: ["id"];
					},
					{
						foreignKeyName: "job_assignments_fleet_id_fkey";
						columns: ["fleet_id"];
						isOneToOne: false;
						referencedRelation: "fleet";
						referencedColumns: ["id"];
					},
					{
						foreignKeyName: "job_assignments_crew_id_fkey";
						columns: ["crew_id"];
						isOneToOne: false;
						referencedRelation: "crew";
						referencedColumns: ["id"];
					},
				];
			};
			expenses: {
				Row: {
					id: string;
					// Nullable in the DB (001:185). NULL ⟺ expense_type = 'operational',
					// enforced by chk_job_expense_has_job / chk_operational_expense_has_no_job (008).
					job_id: string | null;
					amount: number;
					category: string;
					description: string | null;
					receipt_url: string | null;
					incurred_at: string;
					logged_by: string | null;
					created_at: string;
					expense_type: "job" | "operational";
				};
				Insert: {
					id?: string;
					// Required (not optional) so every insert site states its intent:
					// a job id for job expenses, an explicit null for operational ones.
					job_id: string | null;
					amount: number;
					category: string;
					description?: string | null;
					receipt_url?: string | null;
					incurred_at: string;
					logged_by?: string | null;
					created_at?: string;
					expense_type?: "job" | "operational";
				};
				Update: {
					id?: string;
					job_id?: string | null;
					amount?: number;
					category?: string;
					description?: string | null;
					receipt_url?: string | null;
					incurred_at?: string;
					logged_by?: string | null;
					created_at?: string;
					expense_type?: "job" | "operational";
				};
				Relationships: [
					{
						foreignKeyName: "expenses_job_id_fkey";
						columns: ["job_id"];
						isOneToOne: false;
						referencedRelation: "jobs";
						referencedColumns: ["id"];
					},
				];
			};
			payments: {
				Row: {
					id: string;
					job_id: string;
					invoice_id: string | null;
					amount: number;
					payment_type: "down_payment" | "partial" | "final" | "refund";
					method: "cash" | "transfer" | null;
					paid_at: string;
					notes: string | null;
					created_at: string;
					verification_token: string;
				};
				Insert: {
					id?: string;
					job_id: string;
					invoice_id?: string | null;
					amount: number;
					payment_type: "down_payment" | "partial" | "final" | "refund";
					method?: "cash" | "transfer" | null;
					paid_at: string;
					notes?: string | null;
					created_at?: string;
					verification_token?: string;
				};
				Update: {
					id?: string;
					job_id?: string;
					invoice_id?: string | null;
					amount?: number;
					payment_type?: "down_payment" | "partial" | "final" | "refund";
					method?: "cash" | "transfer" | null;
					paid_at?: string;
					notes?: string | null;
					created_at?: string;
					verification_token?: string;
				};
				Relationships: [
					{
						foreignKeyName: "payments_job_id_fkey";
						columns: ["job_id"];
						isOneToOne: false;
						referencedRelation: "jobs";
						referencedColumns: ["id"];
					},
					{
						foreignKeyName: "payments_invoice_id_fkey";
						columns: ["invoice_id"];
						isOneToOne: false;
						referencedRelation: "invoices";
						referencedColumns: ["id"];
					},
				];
			};
			invoices: {
				Row: {
					id: string;
					job_id: string;
					parent_invoice_id: string | null;
					label: string | null;
					invoice_number: string;
					total_amount: number;
					paid_amount: number;
					status: "sent" | "partially_paid" | "paid" | "overdue" | "cancelled";
					due_date: string | null;
					notes: string | null;
					pdf_url: string | null;
					created_at: string;
					verification_token: string;
				};
				Insert: {
					id?: string;
					job_id: string;
					parent_invoice_id?: string | null;
					label?: string | null;
					invoice_number: string;
					total_amount: number;
					paid_amount?: number;
					status?: "sent" | "partially_paid" | "paid" | "overdue" | "cancelled";
					due_date?: string | null;
					notes?: string | null;
					pdf_url?: string | null;
					created_at?: string;
				};
				Update: {
					id?: string;
					job_id?: string;
					parent_invoice_id?: string | null;
					label?: string | null;
					invoice_number?: string;
					total_amount?: number;
					paid_amount?: number;
					status?: "sent" | "partially_paid" | "paid" | "overdue" | "cancelled";
					due_date?: string | null;
					notes?: string | null;
					pdf_url?: string | null;
					created_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "invoices_job_id_fkey";
						columns: ["job_id"];
						isOneToOne: false;
						referencedRelation: "jobs";
						referencedColumns: ["id"];
					},
					{
						foreignKeyName: "invoices_parent_invoice_id_fkey";
						columns: ["parent_invoice_id"];
						isOneToOne: false;
						referencedRelation: "invoices";
						referencedColumns: ["id"];
					},
				];
			};
			job_adjustments: {
				Row: {
					id: string;
					job_id: string;
					amount: number;
					reason: string;
					adjusted_at: string;
					created_by: string | null;
					created_at: string;
				};
				Insert: {
					id?: string;
					job_id: string;
					amount: number;
					reason: string;
					adjusted_at?: string;
					created_by?: string | null;
					created_at?: string;
				};
				Update: {
					id?: string;
					job_id?: string;
					amount?: number;
					reason?: string;
					adjusted_at?: string;
					created_by?: string | null;
					created_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "job_adjustments_job_id_fkey";
						columns: ["job_id"];
						isOneToOne: false;
						referencedRelation: "jobs";
						referencedColumns: ["id"];
					},
				];
			};
			job_timeline: {
				Row: {
					id: string;
					job_id: string;
					occurred_at: string;
					event_type: string;
					notes: string | null;
					logged_by: string | null;
				};
				Insert: {
					id?: string;
					job_id: string;
					occurred_at?: string;
					event_type: string;
					notes?: string | null;
					logged_by?: string | null;
				};
				Update: {
					id?: string;
					job_id?: string;
					occurred_at?: string;
					event_type?: string;
					notes?: string | null;
					logged_by?: string | null;
				};
				Relationships: [
					{
						foreignKeyName: "job_timeline_job_id_fkey";
						columns: ["job_id"];
						isOneToOne: false;
						referencedRelation: "jobs";
						referencedColumns: ["id"];
					},
				];
			};
			system_settings: {
				Row: {
					key: string;
					value: string;
					category: string | null;
					description: string | null;
					updated_at: string;
					updated_by: string | null;
				};
				Insert: {
					key: string;
					value: string;
					category?: string | null;
					description?: string | null;
					updated_at?: string;
					updated_by?: string | null;
				};
				Update: {
					key?: string;
					value?: string;
					category?: string | null;
					description?: string | null;
					updated_at?: string;
					updated_by?: string | null;
				};
				Relationships: [];
			};
			revenue_targets: {
				Row: {
					year: number;
					month: number;
					target_amount: number;
					updated_at: string;
					updated_by: string | null;
				};
				Insert: {
					year: number;
					month: number;
					target_amount?: number;
					updated_at?: string;
					updated_by?: string | null;
				};
				Update: {
					year?: number;
					month?: number;
					target_amount?: number;
					updated_at?: string;
					updated_by?: string | null;
				};
				Relationships: [];
			};
			seo_properties: {
				Row: {
					id: string;
					site_url: string;
					display_name: string;
					is_active: boolean;
					created_at: string;
					updated_at: string;
				};
				Insert: {
					id?: string;
					site_url: string;
					display_name: string;
					is_active?: boolean;
					created_at?: string;
					updated_at?: string;
				};
				Update: {
					id?: string;
					site_url?: string;
					display_name?: string;
					is_active?: boolean;
					created_at?: string;
					updated_at?: string;
				};
				Relationships: [];
			};
			seo_target_keywords: {
				Row: {
					id: string;
					property_id: string;
					keyword: string;
					target_page: string | null;
					priority: number;
					is_active: boolean;
					notes: string | null;
					created_at: string;
					updated_at: string;
				};
				Insert: {
					id?: string;
					property_id: string;
					keyword: string;
					target_page?: string | null;
					priority?: number;
					is_active?: boolean;
					notes?: string | null;
					created_at?: string;
					updated_at?: string;
				};
				Update: {
					id?: string;
					property_id?: string;
					keyword?: string;
					target_page?: string | null;
					priority?: number;
					is_active?: boolean;
					notes?: string | null;
					created_at?: string;
					updated_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "seo_target_keywords_property_id_fkey";
						columns: ["property_id"];
						isOneToOne: false;
						referencedRelation: "seo_properties";
						referencedColumns: ["id"];
					},
				];
			};
			seo_query_daily: {
				Row: {
					property_id: string;
					metric_date: string;
					query: string;
					clicks: number;
					impressions: number;
					position: number;
					synced_at: string;
				};
				Insert: {
					property_id: string;
					metric_date: string;
					query: string;
					clicks?: number;
					impressions?: number;
					position?: number;
					synced_at?: string;
				};
				Update: {
					property_id?: string;
					metric_date?: string;
					query?: string;
					clicks?: number;
					impressions?: number;
					position?: number;
					synced_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "seo_query_daily_property_id_fkey";
						columns: ["property_id"];
						isOneToOne: false;
						referencedRelation: "seo_properties";
						referencedColumns: ["id"];
					},
				];
			};
			ads_campaign_daily: {
				Row: {
					customer_id: string;
					metric_date: string;
					campaign_id: string;
					campaign_name: string;
					impressions: number;
					clicks: number;
					cost_idr: number;
					conversions: number;
					all_conversions: number;
					synced_at: string;
				};
				Insert: {
					customer_id: string;
					metric_date: string;
					campaign_id: string;
					campaign_name?: string;
					impressions?: number;
					clicks?: number;
					cost_idr?: number;
					conversions?: number;
					all_conversions?: number;
					synced_at?: string;
				};
				Update: {
					customer_id?: string;
					metric_date?: string;
					campaign_id?: string;
					campaign_name?: string;
					impressions?: number;
					clicks?: number;
					cost_idr?: number;
					conversions?: number;
					all_conversions?: number;
					synced_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "ads_campaign_daily_customer_id_fkey";
						columns: ["customer_id"];
						isOneToOne: false;
						referencedRelation: "ads_customers";
						referencedColumns: ["customer_id"];
					},
				];
			};
			ads_customers: {
				Row: {
					customer_id: string;
					label: string;
					is_active: boolean;
					created_at: string;
					updated_at: string;
				};
				Insert: {
					customer_id: string;
					label: string;
					is_active?: boolean;
					created_at?: string;
					updated_at?: string;
				};
				Update: {
					customer_id?: string;
					label?: string;
					is_active?: boolean;
					created_at?: string;
					updated_at?: string;
				};
				Relationships: [];
			};
			ads_sync_runs: {
				Row: {
					id: string;
					customer_id: string;
					sync_type: string;
					status: string;
					start_date: string;
					end_date: string;
					started_at: string;
					completed_at: string | null;
					campaign_rows_synced: number;
					error_message: string | null;
					metadata: Record<string, unknown>;
				};
				Insert: {
					id?: string;
					customer_id: string;
					sync_type: string;
					status: string;
					start_date: string;
					end_date: string;
					started_at?: string;
					completed_at?: string | null;
					campaign_rows_synced?: number;
					error_message?: string | null;
					metadata?: Record<string, unknown>;
				};
				Update: {
					id?: string;
					customer_id?: string;
					sync_type?: string;
					status?: string;
					start_date?: string;
					end_date?: string;
					started_at?: string;
					completed_at?: string | null;
					campaign_rows_synced?: number;
					error_message?: string | null;
					metadata?: Record<string, unknown>;
				};
				Relationships: [
					{
						foreignKeyName: "ads_sync_runs_customer_id_fkey";
						columns: ["customer_id"];
						isOneToOne: false;
						referencedRelation: "ads_customers";
						referencedColumns: ["customer_id"];
					},
				];
			};
			growth_insights: {
				Row: {
					id: string;
					period_start: string;
					period_end: string;
					model: string;
					status: string;
					headline: string | null;
					items: Json;
					signal_snapshot: Json;
					error_code: string | null;
					latency_ms: number | null;
					total_tokens: number | null;
					created_by: string | null;
					created_at: string;
				};
				Insert: {
					id?: string;
					period_start: string;
					period_end: string;
					model: string;
					status: string;
					headline?: string | null;
					items?: Json;
					signal_snapshot?: Json;
					error_code?: string | null;
					latency_ms?: number | null;
					total_tokens?: number | null;
					created_by?: string | null;
					created_at?: string;
				};
				Update: {
					id?: string;
					period_start?: string;
					period_end?: string;
					model?: string;
					status?: string;
					headline?: string | null;
					items?: Json;
					signal_snapshot?: Json;
					error_code?: string | null;
					latency_ms?: number | null;
					total_tokens?: number | null;
					created_by?: string | null;
					created_at?: string;
				};
				Relationships: [];
			};
			ga4_properties: {
				Row: {
					property_id: string;
					label: string;
					is_active: boolean;
					created_at: string;
					updated_at: string;
				};
				Insert: {
					property_id: string;
					label: string;
					is_active?: boolean;
					created_at?: string;
					updated_at?: string;
				};
				Update: {
					property_id?: string;
					label?: string;
					is_active?: boolean;
					created_at?: string;
					updated_at?: string;
				};
				Relationships: [];
			};
			ga4_daily: {
				Row: {
					property_id: string;
					metric_date: string;
					channel_group: string;
					sessions: number;
					active_users: number;
					conversions: number;
					engagement_rate: number;
					synced_at: string;
				};
				Insert: {
					property_id: string;
					metric_date: string;
					channel_group: string;
					sessions?: number;
					active_users?: number;
					conversions?: number;
					engagement_rate?: number;
					synced_at?: string;
				};
				Update: {
					property_id?: string;
					metric_date?: string;
					channel_group?: string;
					sessions?: number;
					active_users?: number;
					conversions?: number;
					engagement_rate?: number;
					synced_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "ga4_daily_property_id_fkey";
						columns: ["property_id"];
						isOneToOne: false;
						referencedRelation: "ga4_properties";
						referencedColumns: ["property_id"];
					},
				];
			};
			ga4_source_daily: {
				Row: {
					property_id: string;
					metric_date: string;
					source: string;
					medium: string;
					sessions: number;
					active_users: number;
					conversions: number;
					engagement_rate: number;
					synced_at: string;
				};
				Insert: {
					property_id: string;
					metric_date: string;
					source: string;
					medium: string;
					sessions?: number;
					active_users?: number;
					conversions?: number;
					engagement_rate?: number;
					synced_at?: string;
				};
				Update: {
					property_id?: string;
					metric_date?: string;
					source?: string;
					medium?: string;
					sessions?: number;
					active_users?: number;
					conversions?: number;
					engagement_rate?: number;
					synced_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "ga4_source_daily_property_id_fkey";
						columns: ["property_id"];
						isOneToOne: false;
						referencedRelation: "ga4_properties";
						referencedColumns: ["property_id"];
					},
				];
			};
			ga4_sync_runs: {
				Row: {
					id: string;
					property_id: string;
					sync_type: string;
					status: string;
					start_date: string;
					end_date: string;
					started_at: string;
					completed_at: string | null;
					channel_rows_synced: number;
					source_rows_synced: number;
					error_message: string | null;
					metadata: Record<string, unknown>;
				};
				Insert: {
					id?: string;
					property_id: string;
					sync_type: string;
					status: string;
					start_date: string;
					end_date: string;
					started_at?: string;
					completed_at?: string | null;
					channel_rows_synced?: number;
					source_rows_synced?: number;
					error_message?: string | null;
					metadata?: Record<string, unknown>;
				};
				Update: {
					id?: string;
					property_id?: string;
					sync_type?: string;
					status?: string;
					start_date?: string;
					end_date?: string;
					started_at?: string;
					completed_at?: string | null;
					channel_rows_synced?: number;
					source_rows_synced?: number;
					error_message?: string | null;
					metadata?: Record<string, unknown>;
				};
				Relationships: [
					{
						foreignKeyName: "ga4_sync_runs_property_id_fkey";
						columns: ["property_id"];
						isOneToOne: false;
						referencedRelation: "ga4_properties";
						referencedColumns: ["property_id"];
					},
				];
			};
			seo_page_query_daily: {
				Row: {
					property_id: string;
					metric_date: string;
					page: string;
					query: string;
					clicks: number;
					impressions: number;
					position: number;
					synced_at: string;
				};
				Insert: {
					property_id: string;
					metric_date: string;
					page: string;
					query: string;
					clicks?: number;
					impressions?: number;
					position?: number;
					synced_at?: string;
				};
				Update: {
					property_id?: string;
					metric_date?: string;
					page?: string;
					query?: string;
					clicks?: number;
					impressions?: number;
					position?: number;
					synced_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "seo_page_query_daily_property_id_fkey";
						columns: ["property_id"];
						isOneToOne: false;
						referencedRelation: "seo_properties";
						referencedColumns: ["id"];
					},
				];
			};
			seo_sync_runs: {
				Row: {
					id: string;
					property_id: string;
					sync_type: "scheduled" | "manual" | "backfill";
					status: "running" | "success" | "partial" | "failed";
					start_date: string;
					end_date: string;
					started_at: string;
					completed_at: string | null;
					query_rows_synced: number;
					page_query_rows_synced: number;
					error_message: string | null;
					metadata: Json;
				};
				Insert: {
					id?: string;
					property_id: string;
					sync_type: "scheduled" | "manual" | "backfill";
					status: "running" | "success" | "partial" | "failed";
					start_date: string;
					end_date: string;
					started_at?: string;
					completed_at?: string | null;
					query_rows_synced?: number;
					page_query_rows_synced?: number;
					error_message?: string | null;
					metadata?: Json;
				};
				Update: {
					id?: string;
					property_id?: string;
					sync_type?: "scheduled" | "manual" | "backfill";
					status?: "running" | "success" | "partial" | "failed";
					start_date?: string;
					end_date?: string;
					started_at?: string;
					completed_at?: string | null;
					query_rows_synced?: number;
					page_query_rows_synced?: number;
					error_message?: string | null;
					metadata?: Json;
				};
				Relationships: [
					{
						foreignKeyName: "seo_sync_runs_property_id_fkey";
						columns: ["property_id"];
						isOneToOne: false;
						referencedRelation: "seo_properties";
						referencedColumns: ["id"];
					},
				];
			};
		};
		Views: {
			/**
			 * Drift detector from migration 017. Two invariants only — payment on a
			 * settled termin while another owes (and its overpaid-leaf symptom), and
			 * termin allocation above the master — plus trigger-gap checks. Silent by
			 * design about jobs without invoices, unsplit invoices and under-allocation.
			 */
			invoice_integrity_issues: {
				Row: {
					issue: string;
					job_id: string;
					invoice_id: string;
					invoice_number: string;
					detail: string;
				};
				Relationships: [];
			};
			job_profit_summary: {
				Row: {
					job_id: string;
					job_number: string;
					revenue: number;
					status: string;
					actual_spend: number;
					current_profit: number;
					cash_received: number;
				};
				Relationships: [];
			};
			invoice_outstanding: {
				Row: {
					id: string;
					invoice_number: string;
					total_amount: number;
					paid: number;
					outstanding: number;
					due_date: string | null;
					effective_status: string;
				};
				Relationships: [];
			};
			job_outstanding: {
				Row: {
					id: string;
					job_number: string;
					move_date: string;
					revenue: number;
					customer_name: string | null;
					paid: number;
					outstanding: number;
					partial: boolean;
					invoice_overdue: boolean;
				};
				Relationships: [];
			};
			jobs_with_customer: {
				Row: {
					id: string;
					job_number: string;
					status: string;
					move_date: string | null;
					move_time: string | null;
					move_end_date: string | null;
					revenue: number | null;
					proposal_id: string;
					customer_name: string;
				};
				Relationships: [];
			};
			leads_with_customer: {
				Row: {
					id: string;
					status: string;
					customer_id: string | null;
					addresses_text: string | null;
					preferred_date: string | null;
					notes: string | null;
					created_at: string;
					customer_name: string | null;
					customer_phone: string | null;
				};
				Relationships: [];
			};
			proposals_with_customer: {
				Row: {
					id: string;
					proposal_number: string;
					status: string;
					final_price: number | null;
					lead_id: string | null;
					created_at: string;
					approved_at: string | null;
					closed_at: string | null;
					closed_reason: string | null;
					pdf_url: string | null;
					service_type: string | null;
					custom_fields: unknown;
					customer_name: string | null;
				};
				Relationships: [];
			};
		};
		Functions: {
			generate_proposal_number: {
				Args: { service_type: string };
				Returns: string;
			};
			generate_job_number: {
				Args: Record<string, never>;
				Returns: string;
			};
			generate_invoice_number: {
				Args: Record<string, never>;
				Returns: string;
			};
			check_resource_overlap: {
				Args: { p_type: string; p_id: string; p_date: string };
				Returns: Array<{ job_id: string; job_number: string; move_date: string }>;
			};
			get_ar_totals: {
				Args: Record<string, never>;
				Returns: Array<{
					total_outstanding: number;
					outstanding_count: number;
					overdue_amount: number;
					overdue_count: number;
					aging_current: number;
					aging_1_30: number;
					aging_31_60: number;
					aging_60_plus: number;
				}>;
			};
			get_invoice_status_breakdown: {
				Args: Record<string, never>;
				Returns: Array<{ status: string; inv_count: number; total_amount: number }>;
			};
			verify_document_by_token: {
				Args: { p_token: string };
				Returns: {
					doc_type: "Proposal" | "Invoice" | "Kwitansi";
					doc_number: string;
					issued_at: string;
					signatory_name: string;
					company_name: string;
				} | null;
			};
		};
		Enums: {
			[_ in never]: never;
		};
		CompositeTypes: {
			[_ in never]: never;
		};
	};
};
