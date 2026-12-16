<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';

	type Props = HTMLInputAttributes & { label: string; hint?: string };

	let { label, hint, class: className, ...rest }: Props = $props();
</script>

<label class={['flex items-start gap-3', className]}>
	<input class="mt-0.5 size-4 rounded border-edge-strong accent-accent-emphasis" {...rest} />
	<span class="flex flex-col">
		<span class="text-sm font-medium text-ink">{label}</span>
		{#if hint}<span class="text-xs text-ink-muted">{hint}</span>{/if}
	</span>
</label>
