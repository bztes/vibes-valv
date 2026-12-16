<!-- After a sign-in link went out: where to find it. -->
<script lang="ts">
	import type { Channel } from '@bztes/vibes-pwdless';
	import { Button, Card, Icon } from '#lib/components/ui/index.js';

	let { channel, onback }: { channel: Channel; onback: () => void } = $props();
</script>

<Card class="shadow-lg shadow-zinc-900/5">
	<div class="flex flex-col items-center gap-3 text-center">
		<Icon name="mail-check" class="size-8 text-emerald-600 dark:text-emerald-400" />
		<h1 class="text-lg font-semibold">Check your inbox</h1>
		<p class="text-sm text-zinc-500 dark:text-zinc-400">
			{#if channel === 'log'}
				Valv can’t send email yet (no mail server under Settings). If the account exists, the
				sign-in link is in the server log: <code class="text-xs">docker compose logs valv</code>.
			{:else}
				If the account exists, a sign-in link is on its way. It works once and expires in 15
				minutes.
			{/if}
		</p>
		<Button variant="ghost" size="sm" onclick={onback}>Back</Button>
	</div>
</Card>
