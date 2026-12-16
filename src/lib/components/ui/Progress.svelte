<script lang="ts">
	import { tv } from 'tailwind-variants';

	const progress = tv({
		slots: {
			track: 'h-2 w-full overflow-hidden rounded-full bg-muted-strong',
			bar: 'h-full rounded-full transition-[width]'
		},
		variants: {
			tone: {
				ok: { bar: 'bg-success' },
				warn: { bar: 'bg-warning' },
				full: { bar: 'bg-danger' }
			}
		}
	});

	interface Props {
		/** 0..1 */
		value: number;
		label: string;
		class?: string;
	}

	let { value, label, class: className }: Props = $props();
	const clamped = $derived(Math.min(1, Math.max(0, value)));
	const s = $derived(progress({ tone: clamped >= 0.9 ? 'full' : clamped >= 0.75 ? 'warn' : 'ok' }));
</script>

<div
	class={s.track({ class: className })}
	role="progressbar"
	aria-label={label}
	aria-valuemin={0}
	aria-valuemax={100}
	aria-valuenow={Math.round(clamped * 100)}
>
	<div class={s.bar()} style:width="{clamped * 100}%"></div>
</div>
