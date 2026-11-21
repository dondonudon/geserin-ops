"use client";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui";

import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
	const [loading, setLoading] = useState(false);

	async function handleGoogleLogin() {
		setLoading(true);
		const supabase = createClient();
		await supabase.auth.signInWithOAuth({
			provider: "google",
			options: {
				redirectTo: `${window.location.origin}/auth/callback`,
			},
		});
		// stays true until OAuth redirect navigates away
	}

	return (
		<main className="min-h-screen flex items-center justify-center bg-background px-4">
			<div className="w-full max-w-sm space-y-8">
				{/* Logo / brand */}
				<div className="text-center">
					<h1 className="text-3xl font-bold text-ink">Geserin</h1>
					<p className="mt-2 text-sm text-ink-muted">Internal operations platform</p>
				</div>

				{/* Login card */}
				<div className="bg-surface rounded-xl shadow-token border border-line p-8 space-y-6">
					<p className="text-center text-sm text-ink-muted">
						Sign in with your authorised Google account to continue.
					</p>

					<Button
						type="button"
						onClick={handleGoogleLogin}
						loading={loading}
						variant="secondary"
						size="lg"
						className="w-full"
						aria-label="Sign in with Google"
					>
						{/* Google icon (SVG inline — no external CDN dependency) */}
						<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
							<path
								fill="#4285F4"
								d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615Z"
							/>
							<path
								fill="#34A853"
								d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z"
							/>
							<path
								fill="#FBBC05"
								d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z"
							/>
							<path
								fill="#EA4335"
								d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z"
							/>
						</svg>
						Sign in with Google
					</Button>
				</div>

				<p className="text-center text-xs text-ink-muted">
					<Link href="/privacy" className="hover:underline">
						Privacy Policy
					</Link>
					{" · "}
					<Link href="/terms" className="hover:underline">
						Terms of Service
					</Link>
				</p>
			</div>
		</main>
	);
}
