<script lang="ts">
	import { page } from '$app/state';
	import { Alert, Button, Card, Icon } from '#lib/components/ui/index.js';
	import { useLoginLink } from '#lib/api/auth.remote.js';
	import favicon from '#lib/assets/favicon.svg';

	const token = $derived(page.url.searchParams.get('token') ?? '');
</script>

<svelte:head><title>Sign in · Valv</title></svelte:head>

<div class="w-full max-w-sm">
	<div class="mb-8 flex flex-col items-center text-center">
		<img src={favicon} alt="" class="size-12" />
		<h1 class="mt-4 text-2xl font-semibold tracking-tight">Sign in to Valv</h1>
		<p class="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
			Continue to sign in with your sign-in link.
		</p>
	</div>

	<Card class="shadow-lg shadow-zinc-900/5">
		<!-- a button instead of signing in right away: mail scanners open links too -->
		<form {...useLoginLink} class="flex flex-col gap-4">
			{#each useLoginLink.fields.allIssues() ?? [] as issue (issue.message)}
				<Alert tone="danger">{issue.message}</Alert>
			{/each}
			<input {...useLoginLink.fields.token.as('hidden', token)} />
			<Button disabled={!!useLoginLink.pending}>
				<Icon name="login" class="size-4" />Sign in
			</Button>
		</form>
	</Card>

	<p class="mt-4 text-center text-sm">
		<a
			href="/login"
			class="font-medium text-zinc-900 underline-offset-4 hover:underline dark:text-zinc-100"
		>
			Ask for a new link
		</a>
	</p>
</div>
