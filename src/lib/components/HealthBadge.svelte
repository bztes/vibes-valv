<script lang="ts" module>
	import type { HealthLevel } from '#lib/health.js';
	import type { IconName } from '#lib/components/ui/Icon.svelte';

	export const healthStyle: Record<
		HealthLevel,
		{ icon: IconName; text: string; bg: string; dot: string; tile: string }
	> = {
		ok: {
			icon: 'circle-check',
			text: 'text-success-ink',
			bg: 'bg-success-soft ring-success-edge text-success-soft-ink',
			dot: 'bg-success',
			tile: 'bg-success-soft text-success-ink'
		},
		warning: {
			icon: 'alert',
			text: 'text-warning-ink',
			bg: 'bg-warning-soft ring-warning-edge text-warning-soft-ink',
			dot: 'bg-warning',
			tile: 'bg-warning-soft text-warning-ink'
		},
		error: {
			icon: 'circle-x',
			text: 'text-danger-ink',
			bg: 'bg-danger-soft ring-danger-edge text-danger-soft-ink',
			dot: 'bg-danger',
			tile: 'bg-danger-soft text-danger-ink'
		},
		pending: {
			icon: 'circle-dashed',
			text: 'text-ink-faint',
			bg: 'bg-muted/60 ring-edge text-ink-secondary',
			dot: 'bg-ink-faint',
			tile: 'bg-muted text-ink-faint'
		}
	};

	export const runningTile = 'bg-info-soft text-info-ink';
</script>

<script lang="ts">
	import Icon from '#lib/components/ui/Icon.svelte';
	import type { Health } from '#lib/health.js';

	interface Props {
		health: Health;
		/** a backup connection is open right now */
		running?: boolean;
		size?: 'sm' | 'lg';
	}

	let { health, running = false, size = 'sm' }: Props = $props();
	const style = $derived(healthStyle[health.level]);
</script>

<span
	class={[
		'inline-flex items-center gap-1.5 rounded-full font-medium whitespace-nowrap ring-1 ring-inset',
		size === 'lg' ? 'px-3 py-1 text-sm' : 'px-2.5 py-0.5 text-xs',
		running ? 'bg-info-soft text-info-soft-ink ring-info-edge' : style.bg
	]}
	title={running ? 'A client is connected right now' : health.detail}
>
	{#if running}
		<span class="relative flex size-2">
			<span class="absolute inline-flex size-full animate-ping rounded-full bg-info opacity-75"
			></span>
			<span class="relative inline-flex size-2 rounded-full bg-info"></span>
		</span>
		Backup running
	{:else}
		<Icon name={style.icon} class={size === 'lg' ? 'size-4' : 'size-3.5'} strokeWidth={2.25} />
		{health.label}
	{/if}
</span>
