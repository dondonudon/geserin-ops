/**
 * GA4 Data API — raw shapes and normalized error codes.
 *
 * Deliberately separate from `search-console/types.ts`: the two APIs share an
 * error *philosophy*, not a wire format, and GA4's dimension/metric values all
 * arrive as strings.
 */

export type Ga4ErrorCode =
	| "MISSING_CONFIGURATION"
	| "INVALID_CREDENTIALS"
	| "UNAUTHORIZED_PROPERTY"
	| "API_DISABLED"
	| "RATE_LIMITED"
	| "GOOGLE_API_ERROR"
	| "UNKNOWN";

/** The subset of a service-account JSON this module actually uses. */
export type ServiceAccountKey = {
	client_email?: string;
	private_key?: string;
};

export type Ga4Dimension =
	| "date"
	| "sessionDefaultChannelGroup"
	| "sessionSource"
	| "sessionMedium";

export type Ga4Metric = "sessions" | "activeUsers" | "conversions" | "engagementRate";

export type Ga4ReportRequest = {
	startDate: string;
	endDate: string;
	dimensions: Ga4Dimension[];
	metrics?: Ga4Metric[];
	limit?: number;
	offset?: number;
};

/** Every value in a GA4 report row is a string, including numbers. */
export type Ga4ReportRow = {
	dimensionValues?: Array<{ value?: string }>;
	metricValues?: Array<{ value?: string }>;
};

export type Ga4ReportResponse = {
	rows?: Ga4ReportRow[];
	rowCount?: number;
	dimensionHeaders?: Array<{ name?: string }>;
	metricHeaders?: Array<{ name?: string }>;
};
