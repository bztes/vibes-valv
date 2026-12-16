<script lang="ts">
	import type { Snippet } from 'svelte';
	import { tv, type VariantProps } from 'tailwind-variants';

	const alert = tv({
		base: 'rounded-xl border px-4 py-3 text-sm',
		variants: {
			tone: {
				info: 'border-info-edge bg-info-soft text-info-soft-ink',
				success: 'border-success-edge bg-success-soft text-success-soft-ink',
				warning: 'border-warning-edge bg-warning-soft text-warning-soft-ink',
				danger: 'border-danger-edge bg-danger-soft text-danger-soft-ink'
			}
		},
		defaultVariants: { tone: 'info' }
	});

	type Props = VariantProps<typeof alert> & { title?: string; class?: string; children: Snippet };

	let { tone, title, class: className, children }: Props = $props();
</script>

<div class={alert({ tone, class: className })} role={tone === 'danger' ? 'alert' : 'status'}>
	{#if title}<p class="mb-1 font-semibold">{title}</p>{/if}
	{@render children()}
</div>
