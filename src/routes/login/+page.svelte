<script lang="ts">
	import { onMount } from 'svelte';
	import {
		browserSupportsWebAuthn,
		browserSupportsWebAuthnAutofill,
		sendSignal,
		startAuthentication
	} from '@simplewebauthn/browser';
	import { page } from '$app/state';
	import { Alert, Button, Card, Field, Icon, Input } from '#lib/components/ui/index.js';
	import CheckInbox from '#lib/components/CheckInbox.svelte';
	import { getSignupMode, requestLoginLink } from '#lib/api/auth.remote.js';
	import { finishPasskeyLogin, startPasskeyLogin } from '#lib/api/passkey.remote.js';
	import { passkeyError } from '#lib/passkey.js';
	import { safeNext, withNext } from '#lib/next.js';
	import favicon from '#lib/assets/favicon.svg';

	const to = $derived(page.url.searchParams.get('to') ?? '');
	const mode = $derived(await getSignupMode());
	const signupHref = $derived(withNext('/signup', safeNext(to)));
	const f = requestLoginLink.fields;

	/** How the last link went out; shows the "check your inbox" note. */
	let sent = $state<'email' | 'log' | null>(null);

	// --- passkeys ---
	let passkeysSupported = $state(false);
	let passkeyBusy = $state(false);
	let passkeyMessage = $state('');

	/**
	 * Signs in with a passkey. `autofill` waits quietly for one to be picked in the email field's
	 * suggestions; the button opens the browser's passkey dialog.
	 */
	async function passkeyLogin(autofill = false) {
		passkeyMessage = '';
		if (!autofill) passkeyBusy = true;
		let credentialID: string | undefined;
		try {
			const optionsJSON = await startPasskeyLogin();
			const response = await startAuthentication({ optionsJSON, useBrowserAutofill: autofill });
			credentialID = response.id;
			passkeyBusy = true;
			const { location } = await finishPasskeyLogin({ response, to: to || undefined });
			window.location.assign(location);
		} catch (e) {
			// an autofill request is cancelled whenever the button starts another one
			const message = passkeyError(e);
			if (message === 'unknown-passkey' && credentialID) {
				// removed here, but still saved on the device: let the device forget it
				void sendSignal({
					signalName: 'unknownCredential',
					rpID: window.location.hostname,
					credentialID
				}).catch(() => {});
				passkeyMessage = 'This passkey was removed from your account. Use a sign-in link.';
			} else if (message) passkeyMessage = message;
			passkeyBusy = false;
		}
	}

	onMount(() => {
		passkeysSupported = browserSupportsWebAuthn();
	});

	// starts the browser's passkey suggestions in the email field
	$effect(() => {
		if (sent || mode === 'setup') return;
		void browserSupportsWebAuthnAutofill().then((ok) => {
			if (ok) void passkeyLogin(true);
		});
	});
</script>

<svelte:head><title>Sign in · Valv</title></svelte:head>

<div class="w-full max-w-sm">
	<div class="mb-8 flex flex-col items-center text-center">
		<img src={favicon} alt="" class="size-12" />
		<h1 class="mt-4 text-2xl font-semibold tracking-tight">Welcome back</h1>
		<p class="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
			No passwords: use a passkey or get a sign-in link by email.
		</p>
	</div>

	{#if mode === 'setup'}
		<Alert tone="info" class="mb-4">
			There are no users yet. <a href="/signup" class="font-medium underline"
				>Create the administrator account now.</a
			>
		</Alert>
	{/if}

	{#if sent}
		<CheckInbox via={sent} onback={() => (sent = null)} />
	{:else}
		<Card class="shadow-lg shadow-zinc-900/5">
			<form
				{...requestLoginLink.enhance(async ({ submit }) => {
					if (await submit()) sent = requestLoginLink.result?.via ?? null;
				})}
				class="flex flex-col gap-4"
			>
				{#each f.allIssues() ?? [] as issue (issue.message)}
					{#if !issue.path.length}<Alert tone="danger">{issue.message}</Alert>{/if}
				{/each}
				{#if to}<input {...f.to.as('hidden', to)} />{/if}
				<Field label="Email" issues={f.email.issues()}>
					<Input {...f.email.as('email')} autocomplete="username webauthn" required />
				</Field>
				<Button disabled={!!requestLoginLink.pending}>
					<Icon name="mail" class="size-4" />Email me a sign-in link
				</Button>
			</form>

			{#if passkeysSupported}
				<div class="mt-4 flex flex-col gap-3 border-t border-zinc-100 pt-4 dark:border-zinc-800">
					{#if passkeyMessage}<Alert tone="danger">{passkeyMessage}</Alert>{/if}
					<Button variant="secondary" disabled={passkeyBusy} onclick={() => passkeyLogin()}>
						<Icon name="fingerprint" class="size-4" />Sign in with a passkey
					</Button>
				</div>
			{/if}
		</Card>

		{#if mode === 'open'}
			<p class="mt-4 text-center text-sm text-zinc-500">
				No account yet? <a
					href={signupHref}
					class="font-medium text-zinc-900 underline-offset-4 hover:underline dark:text-zinc-100"
					>Sign up</a
				>
			</p>
		{/if}
	{/if}
</div>
