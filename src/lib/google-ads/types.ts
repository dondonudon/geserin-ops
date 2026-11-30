/**
 * Google Ads API — wire shapes and normalized error codes.
 *
 * Ads is the one API in this stack whose access control lives in the Google
 * Cloud project rather than in a credential: developer tokens were sunset on
 * 2026-09-09, and the project owning the credentials now determines the access
 * level (`Test` by default, `Explorer`/`Basic`/`Standard` on application).
 */

export type AdsErrorCode =
	| "MISSING_CONFIGURATION"
	| "INVALID_CREDENTIALS"
	| "UNAUTHORIZED_CUSTOMER"
	| "API_DISABLED"
	| "UNSUPPORTED_VERSION"
	/** The Cloud project only has Test access, so production accounts are refused. */
	| "PROJECT_NOT_APPROVED"
	| "RATE_LIMITED"
	| "GOOGLE_API_ERROR"
	| "UNKNOWN";

export type AdsCredentials = {
	/**
	 * Optional since the 2026-09-09 sunset. Still sent when present because the
	 * API tolerates it, but access is decided by the Cloud project.
	 */
	developerToken?: string;
	clientId: string;
	clientSecret: string;
	refreshToken: string;
	/** Optional: the account being queried is supplied per call. */
	customerId?: string;
	/** Manager (MCC) id, sent as `login-customer-id` when the account is a child. */
	loginCustomerId?: string;
};

export type AdsCampaignRow = {
	campaign?: { id?: string; name?: string; status?: string };
	segments?: { date?: string };
	metrics?: {
		impressions?: string;
		clicks?: string;
		costMicros?: string;
		conversions?: string;
		allConversions?: string;
	};
};

/** `searchStream` returns an array of result batches, not one flat array. */
export type AdsSearchStreamChunk = { results?: AdsCampaignRow[] };
