<script lang="ts">
	import type { Snippet } from 'svelte';
	import { tv, type VariantProps } from 'tailwind-variants';

	const badge = tv({
		base: 'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset',
		variants: {
			tone: {
				neutral: 'bg-muted/60 text-ink-secondary ring-edge',
				success: 'bg-success-soft text-success-soft-ink ring-success-edge',
				warning: 'bg-warning-soft text-warning-soft-ink ring-warning-edge',
				danger: 'bg-danger-soft text-danger-soft-ink ring-danger-edge',
				info: 'bg-info-soft text-info-soft-ink ring-info-edge'
			},
			dot: {
				true: "before:size-1.5 before:rounded-full before:bg-current before:content-['']"
			}
		},
		defaultVariants: { tone: 'neutral' }
	});

	type Props = VariantProps<typeof badge> & { class?: string; children: Snippet };

	let { tone, dot, class: className, children }: Props = $props();
</script>

<span class={badge({ tone, dot, class: className })}>{@render children()}</span>
