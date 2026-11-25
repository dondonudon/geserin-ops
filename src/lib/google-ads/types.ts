/**
 * Google Ads API — wire shapes and normalized error codes.
 *
 * Ads differs from GA4/GSC in one structural way: it cannot authenticate as a
 * service account for an owner's account without Workspace domain-wide
 * delegation, so it uses an OAuth2 refresh token instead.
 */

export type AdsErrorCode =
	| "MISSING_CONFIGURATION"
	| "INVALID_CREDENTIALS"
	| "UNAUTHORIZED_CUSTOMER"
	| "API_DISABLED"
	| "UNSUPPORTED_VERSION"
	| "RATE_LIMITED"
	| "GOOGLE_API_ERROR"
	| "UNKNOWN";

export type AdsCredentials = {
	developerToken: string;
	clientId: string;
	clientSecret: string;
	refreshToken: string;
	customerId: string;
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
	};
};

/** `searchStream` returns an array of result batches, not one flat array. */
export type AdsSearchStreamChunk = { results?: AdsCampaignRow[] };
