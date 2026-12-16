<script lang="ts">
	import { page } from '$app/state';
	import { LinkRequest, PasskeyLogin } from '@bztes/vibes-pwdless/client';
	import { Alert, Button, Card, Field, Icon, Input } from '#lib/components/ui/index.js';
	import CheckInbox from '#lib/components/CheckInbox.svelte';
	import {
		finishPasskeyLogin,
		getSignupMode,
		requestLoginLink,
		startPasskeyLogin
	} from '#lib/api/auth.remote.js';
	import { safeNext, withNext } from '#lib/next.js';
	import favicon from '#lib/assets/favicon.svg';

	const to = $derived(page.url.searchParams.get('to') ?? '');
	const mode = $derived(await getSignupMode());
	const signupHref = $derived(withNext('/signup', safeNext(to)));
	const f = requestLoginLink.fields;

	/** How the last link went out; shows the "check your inbox" note. */
	const link = new LinkRequest(requestLoginLink);
	const passkey = new PasskeyLogin({ startPasskeyLogin, finishPasskeyLogin }, { to: () => to });

	// offers passkeys in the email field's suggestions while it is shown
	$effect(() => {
		if (link.sent || mode === 'setup') return;
		return passkey.autofill();
	});
</script>

<svelte:head><title>Sign in · Valv</title></svelte:head>

<div class="w-full max-w-sm">
	<div class="mb-8 flex flex-col items-center text-center">
		<img src={favicon} alt="" class="size-12" />
		<h1 class="mt-4 text-2xl font-semibold tracking-tight">Welcome back</h1>
	</div>

	{#if mode === 'setup'}
		<Alert tone="info" class="mb-4">
			There are no users yet. <a href="/signup" class="font-medium underline"
				>Create the administrator account now.</a
			>
		</Alert>
	{/if}

	{#if link.sent}
		<CheckInbox channel={link.sent} onback={link.reset} />
	{:else}
		<Card class="shadow-lg shadow-zinc-900/5">
			<form {...requestLoginLink} class="flex flex-col gap-4">
				{#each f.allIssues() ?? [] as issue (issue.message)}
					{#if !issue.path.length}<Alert tone="danger">{issue.message}</Alert>{/if}
				{/each}
				{#if to}<input {...f.to.as('hidden', to)} />{/if}
				<Field label="Email" issues={f.username.issues()}>
					<Input {...f.username.as('email')} autocomplete="username webauthn" required />
				</Field>
				<Button disabled={!!requestLoginLink.pending}>
					<Icon name="mail" class="size-4" />Email me a sign-in link
				</Button>
			</form>

			{#if passkey.supported}
				<div class="mt-4 flex flex-col gap-3 border-t border-zinc-100 pt-4 dark:border-zinc-800">
					{#if passkey.error}<Alert tone="danger">{passkey.error}</Alert>{/if}
					<Button variant="secondary" disabled={passkey.pending} onclick={passkey.login}>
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
