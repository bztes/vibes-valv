<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from './Icon.svelte';

	interface Props {
		title: string;
		description?: string;
		actions?: Snippet;
		/** rendered next to the title, e.g. a status badge */
		badge?: Snippet;
		back?: { href: string; label: string };
	}

	let { title, description, actions, badge, back }: Props = $props();
</script>

<div class="mb-8 flex flex-wrap items-end justify-between gap-4">
	<div class="min-w-0">
		{#if back}
			<a
				href={back.href}
				class="mb-3 inline-flex items-center gap-1 text-sm font-medium text-ink-muted transition-colors hover:text-ink"
			>
				<Icon name="chevron-left" class="size-4" />
				{back.label}
			</a>
		{/if}
		<div class="flex flex-wrap items-center gap-3">
			<h1 class="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
				{title}
			</h1>
			{@render badge?.()}
		</div>
		{#if description}
			<p class="mt-1.5 text-sm text-ink-muted">{description}</p>
		{/if}
	</div>
	{#if actions}<div class="flex flex-wrap items-center gap-2">{@render actions()}</div>{/if}
</div>
