<script lang="ts">
	import Icon from '#lib/components/ui/Icon.svelte';
	import type { RepoListItem } from '#lib/components/RepoList.svelte';
	import { repoHealth, severity } from '#lib/health.js';
	import { formatRelative } from '#lib/format.js';

	interface Props {
		repos: RepoListItem[];
	}

	let { repos }: Props = $props();

	const items = $derived(repos.map((repo) => ({ repo, health: repoHealth(repo) })));
	const count = (level: string) => items.filter((i) => i.health.level === level).length;
	const errors = $derived(count('error'));
	const warnings = $derived(count('warning'));
	const pending = $derived(count('pending'));
	const healthy = $derived(count('ok'));
	const running = $derived(repos.filter((r) => r.connectionCount > 0));

	const problems = $derived(
		items
			.filter((i) => i.health.level === 'error' || i.health.level === 'warning')
			.sort((a, b) => severity[a.health.level] - severity[b.health.level])
	);

	const latest = $derived(
		repos
			.map((r) => r.lastBackupAt)
			.filter((d) => d != null)
			.sort((a, b) => b.getTime() - a.getTime())[0]
	);

	const state = $derived(
		errors ? 'error' : warnings ? 'warning' : healthy ? 'ok' : repos.length ? 'pending' : 'empty'
	);

	const headline = $derived(
		{
			error: `${errors + warnings} ${errors + warnings === 1 ? 'repository needs' : 'repositories need'} attention`,
			warning: `${warnings} ${warnings === 1 ? 'repository needs' : 'repositories need'} attention`,
			ok: 'All backups are running normally',
			pending: 'Waiting for the first backup',
			empty: 'No repositories yet'
		}[state]
	);

	const subline = $derived.by(() => {
		if (state === 'ok')
			return `${healthy === 1 ? 'The repository is' : `All ${healthy} repositories are`} backed up on schedule${latest ? ` · latest backup ${formatRelative(latest)}` : ''}.`;
		if (state === 'pending') return 'Add a key and run the first backup to start monitoring.';
		if (state === 'empty') return 'Create a repository to start backing up.';
		return `${healthy} healthy · ${errors} failing · ${warnings} with warnings${pending ? ` · ${pending} not set up` : ''}`;
	});

	const tone = {
		ok: {
			box: 'border-success-edge bg-gradient-to-br from-success-soft to-surface',
			icon: 'bg-success text-white shadow-success/30',
			name: 'check'
		},
		warning: {
			box: 'border-warning-edge bg-gradient-to-br from-warning-soft to-surface',
			icon: 'bg-warning text-white shadow-warning/30',
			name: 'alert'
		},
		error: {
			box: 'border-danger-edge bg-gradient-to-br from-danger-soft to-surface',
			icon: 'bg-danger text-white shadow-danger/30',
			name: 'x'
		},
		pending: {
			box: 'border-edge bg-surface',
			icon: 'bg-muted-strong text-ink-muted shadow-transparent',
			name: 'clock'
		},
		empty: {
			box: 'border-edge bg-surface',
			icon: 'bg-muted-strong text-ink-muted shadow-transparent',
			name: 'database'
		}
	} as const;
	const t = $derived(tone[state]);
</script>

<section class={['rounded-2xl border p-5 sm:p-6', t.box]} aria-live="polite">
	<div class="flex flex-wrap items-start gap-4 sm:gap-5">
		<span class={['grid size-12 shrink-0 place-items-center rounded-2xl shadow-lg', t.icon]}>
			<Icon name={t.name} class="size-6" strokeWidth={2.5} />
		</span>
		<div class="min-w-[12rem] flex-1">
			<h2 class="text-lg font-semibold tracking-tight text-ink sm:text-xl">
				{headline}
			</h2>
			<p class="mt-1 text-sm text-ink-secondary">{subline}</p>
		</div>
		{#if running.length}
			<span
				class="inline-flex items-center gap-2 rounded-full bg-info-soft px-3 py-1 text-sm font-medium text-info-soft-ink"
			>
				<span class="relative flex size-2">
					<span class="absolute inline-flex size-full animate-ping rounded-full bg-info opacity-75"
					></span>
					<span class="relative inline-flex size-2 rounded-full bg-info"></span>
				</span>
				{running.length === 1
					? `${running[0].name} is backing up`
					: `${running.length} backups running`}
			</span>
		{/if}
	</div>

	{#if problems.length}
		<ul class="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
			{#each problems as { repo, health } (repo.id)}
				<li class="min-w-0">
					<a
						href="/repos/{repo.id}"
						class="flex items-start gap-3 rounded-xl border border-edge bg-surface/80 px-3.5 py-3 transition-colors hover:border-edge-strong hover:bg-surface"
					>
						<Icon
							name={health.level === 'error' ? 'circle-x' : 'alert'}
							class={[
								'mt-0.5 size-4',
								health.level === 'error' ? 'text-danger-ink' : 'text-warning-ink'
							]}
						/>
						<span class="min-w-0 text-sm">
							<span class="font-semibold text-ink">
								{repo.owner ? `${repo.owner.name}/` : ''}{repo.name}
							</span>
							<span class="text-ink-muted"> – {health.label}</span>
							<span class="block truncate text-xs text-ink-muted">
								{repo.lastBackupAt
									? `Last backup ${formatRelative(repo.lastBackupAt)}. `
									: ''}{health.detail}
							</span>
						</span>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</section>
