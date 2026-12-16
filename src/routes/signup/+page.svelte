<script lang="ts">
	import { page } from '$app/state';
	import { Alert, Button, Card, Field, Input } from '#lib/components/ui/index.js';
	import CheckInbox from '#lib/components/CheckInbox.svelte';
	import { getSignupMode, signup } from '#lib/api/auth.remote.js';
	import favicon from '#lib/assets/favicon.svg';

	const to = $derived(page.url.searchParams.get('to') ?? '');
	const mode = $derived(await getSignupMode());
	const f = signup.fields;

	/** How the sign-in link went out; shows the "check your inbox" note. */
	let sent = $state<'email' | 'log' | null>(null);
</script>

<svelte:head><title>Sign up · Valv</title></svelte:head>

<div class="w-full max-w-sm">
	<div class="mb-8 flex flex-col items-center text-center">
		<img src={favicon} alt="" class="size-12" />
		<h1 class="mt-4 text-2xl font-semibold tracking-tight">
			{mode === 'setup' ? 'Create administrator' : 'Create your account'}
		</h1>
		<p class="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
			{mode === 'setup'
				? 'The first account becomes the administrator. Registration is closed afterwards. Add a passkey next.'
				: 'We email you a sign-in link. Add a passkey afterwards to sign in without one.'}
		</p>
	</div>

	{#if mode === 'closed'}
		<Alert tone="warning" title="Registration closed">
			New accounts can only be created by an administrator.
			<a href="/login" class="mt-2 block font-medium underline">Go to sign in</a>
		</Alert>
	{:else if sent}
		<CheckInbox via={sent} onback={() => (sent = null)} />
	{:else}
		<Card class="shadow-lg shadow-zinc-900/5">
			<form
				{...signup.enhance(async ({ submit }) => {
					if (await submit()) sent = signup.result?.via ?? null;
				})}
				class="flex flex-col gap-4"
			>
				{#each f.allIssues() ?? [] as issue (issue.message)}
					{#if !issue.path.length}<Alert tone="danger">{issue.message}</Alert>{/if}
				{/each}
				{#if to}<input {...f.to.as('hidden', to)} />{/if}
				<Field
					label="Email"
					hint="You sign in with it; sign-in links go here"
					issues={f.email.issues()}
				>
					<Input {...f.email.as('email')} autocomplete="email" required />
				</Field>
				<Field
					label="Username (optional)"
					hint="Shown instead of your email"
					issues={f.username.issues()}
				>
					<Input {...f.username.as('text')} autocomplete="nickname" />
				</Field>
				<Button disabled={!!signup.pending}>
					{mode === 'setup' ? 'Create administrator' : 'Create account'}
				</Button>
			</form>
		</Card>
		<p class="mt-4 text-center text-sm text-zinc-500">
			Already have an account? <a
				href="/login"
				class="font-medium text-zinc-900 underline-offset-4 hover:underline dark:text-zinc-100"
				>Sign in</a
			>
		</p>
	{/if}
</div>
