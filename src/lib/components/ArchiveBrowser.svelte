<!--
	Browses the archives (borg) or snapshots (restic) of a repository with its password. The
	password lives only in this component, in a plain variable: it is sent with each listing and
	forgotten on "Lock", after 15 minutes without use, or when the component goes away (other tab,
	other page, reload). It never goes to storage, cookies or the URL.
-->
<script lang="ts">
	import { onDestroy } from 'svelte';
	import { listArchiveDir, listArchives } from '#lib/api/browse.remote.js';
	import { sortEntries, type Archive, type DirListing } from '#lib/browse.js';
	import type { RepoType } from '#lib/repo-types.js';
	import { formatBytes, formatDateTime } from '#lib/format.js';
	import { remoteMessage } from '#lib/remote-error.js';
	import ConfirmIdentity from './ConfirmIdentity.svelte';
	import { Alert, Button, Card, Field, Icon, Input } from './ui/index.js';

	let { repoId, type }: { repoId: string; type: RepoType } = $props();

	const IDLE_LOCK_MS = 15 * 60_000;
	const archiveWord = $derived(type === 'restic' ? 'snapshot' : 'archive');

	/** what the user types; moved to `secret` once it unlocked the repository */
	let input = $state('');
	/** deliberately not reactive state: nothing renders it */
	let secret: string | null = null;

	// replaced as a whole, never changed in place: no deep proxies for thousands of entries
	let archives = $state.raw<Archive[] | null>(null);
	let archive = $state<Archive | null>(null);
	let dir = $state<string[]>([]);
	let listing = $state.raw<DirListing | null>(null);
	let pending = $state(false);
	let failure = $state<string | null>(null);
	/** the server asked to confirm the identity first; retry this afterwards */
	let confirmThen = $state<(() => Promise<void>) | null>(null);

	let idleTimer: ReturnType<typeof setTimeout> | undefined;
	function touch() {
		clearTimeout(idleTimer);
		idleTimer = setTimeout(lock, IDLE_LOCK_MS);
	}

	function back() {
		archive = null;
		dir = [];
		listing = null;
		failure = null;
	}

	function lock() {
		back();
		clearTimeout(idleTimer);
		secret = null;
		input = '';
		archives = null;
		confirmThen = null;
	}

	onDestroy(lock);

	/** Runs a listing; handles "confirm it's you", errors and the busy state. */
	async function run<T>(
		call: () => Promise<{ confirm: true } | { result: T }>,
		done: (result: T) => void,
		retry: () => Promise<void>
	) {
		pending = true;
		failure = null;
		try {
			const res = await call();
			if ('confirm' in res) confirmThen = retry;
			else done(res.result);
		} catch (e) {
			failure = remoteMessage(e) ?? 'Listing failed';
		} finally {
			pending = false;
		}
	}

	async function unlock(e?: SubmitEvent) {
		e?.preventDefault();
		const password = secret ?? input;
		await run(
			() => listArchives({ repoId, password }),
			(list) => {
				secret = password;
				input = '';
				archives = list;
				touch();
			},
			() => unlock()
		);
	}

	async function open(a: Archive, path: string[]) {
		if (secret === null) return;
		const password = secret;
		await run(
			() => listArchiveDir({ repoId, password, archive: a.id, dir: path }),
			(result) => {
				archive = a;
				dir = path;
				listing = { ...result, entries: sortEntries(result.entries) };
				touch();
			},
			() => open(a, path)
		);
	}

	const date = (iso: string | null) => (iso ? formatDateTime(new Date(iso)) : '');
</script>

{#if confirmThen}
	<Card title="Confirm it’s you" description="Backups contain your data.">
		<ConfirmIdentity
			onconfirmed={() => {
				const retry = confirmThen;
				confirmThen = null;
				void retry?.();
			}}
			oncancel={lock}
		/>
	</Card>
{:else if !archives}
	<Card
		title="Browse backups"
		description="See which {archiveWord}s are in this repository and what they contain."
	>
		<form class="flex max-w-md flex-col gap-4" onsubmit={unlock}>
			<Field
				label="Repository password"
				hint={type === 'borg'
					? 'The passphrase of the repository (repokey mode). Used only for this listing and never stored – you’ll enter it again after leaving this tab.'
					: 'The encryption password of the repository, not an access key. Used only for this listing and never stored – you’ll enter it again after leaving this tab.'}
			>
				<Input type="password" bind:value={input} autocomplete="off" spellcheck={false} />
			</Field>
			{#if failure}<Alert tone="danger">{failure}</Alert>{/if}
			<div>
				<Button disabled={pending}>
					<Icon name={pending ? 'refresh' : 'lock'} class={['size-4', pending && 'animate-spin']} />
					{pending ? 'Unlocking…' : 'Unlock'}
				</Button>
			</div>
		</form>
	</Card>
{:else}
	<Card
		flush
		title="Browse backups"
		description="Read-only. Locks again after 15 minutes without use."
	>
		{#snippet actions()}
			<Button variant="secondary" size="sm" onclick={lock}>
				<Icon name="lock" class="size-4" />Lock
			</Button>
		{/snippet}

		<!-- breadcrumbs -->
		<nav
			class="flex flex-wrap items-center gap-1 border-b border-edge-subtle px-5 pb-4 text-sm"
			aria-label="Location"
		>
			<button
				class="font-medium text-ink-secondary hover:text-ink disabled:text-ink"
				disabled={!archive || pending}
				onclick={back}
			>
				All {archiveWord}s
			</button>
			{#if archive}
				{@const a = archive}
				<Icon name="chevron-right" class="size-3.5 text-ink-muted" />
				<button
					class="font-medium text-ink-secondary hover:text-ink disabled:text-ink"
					disabled={dir.length === 0 || pending}
					onclick={() => open(a, [])}
				>
					{a.name}
				</button>
				{#each dir as segment, i (i)}
					<Icon name="chevron-right" class="size-3.5 text-ink-muted" />
					<button
						class="font-medium break-all text-ink-secondary hover:text-ink disabled:text-ink"
						disabled={i === dir.length - 1 || pending}
						onclick={() => open(a, dir.slice(0, i + 1))}
					>
						{segment}
					</button>
				{/each}
			{/if}
			{#if pending}
				<Icon name="refresh" class="ml-2 size-4 animate-spin text-ink-muted" />
			{/if}
		</nav>

		{#if failure}<Alert tone="danger" class="m-5">{failure}</Alert>{/if}

		{#if !archive}
			{#if archives.length === 0}
				<p class="px-5 py-8 text-center text-sm text-ink-muted">No {archiveWord}s yet.</p>
			{:else}
				<ul class="divide-y divide-edge-subtle">
					{#each archives as a (a.id)}
						<li>
							<button
								class="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-muted/50 disabled:opacity-60"
								disabled={pending}
								onclick={() => open(a, [])}
							>
								<Icon name="archive" class="size-4 text-ink-muted" />
								<span class="min-w-0 flex-1">
									<span class="block truncate text-sm font-medium">{a.name}</span>
									{#if a.hostname || a.paths?.length}
										<span class="block truncate text-xs text-ink-muted">
											{[a.hostname, a.paths?.join(', ')].filter(Boolean).join(' · ')}
										</span>
									{/if}
								</span>
								<span class="text-sm whitespace-nowrap text-ink-muted">{date(a.time)}</span>
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		{:else if listing}
			{@const a = archive}
			{#if listing.entries.length === 0}
				<p class="px-5 py-8 text-center text-sm text-ink-muted">This folder is empty.</p>
			{:else}
				<table class="w-full text-sm">
					<thead class="text-xs text-ink-muted">
						<tr class="border-b border-edge-subtle">
							<th class="px-5 py-2 text-left font-medium">Name</th>
							<th class="px-3 py-2 text-right font-medium">Size</th>
							<th class="hidden px-5 py-2 text-right font-medium sm:table-cell">Modified</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-edge-subtle">
						{#each listing.entries as entry (entry.name)}
							<tr class={entry.type === 'dir' ? 'hover:bg-muted/50' : ''}>
								<td class="px-5 py-2">
									{#if entry.type === 'dir'}
										<button
											class="flex items-center gap-2 text-left font-medium break-all disabled:opacity-60"
											disabled={pending}
											onclick={() => open(a, [...dir, entry.name])}
										>
											<Icon name="folder" class="size-4 text-ink-muted" />{entry.name}
										</button>
									{:else}
										<span class="flex items-center gap-2 break-all">
											<Icon
												name={entry.type === 'link' ? 'link' : 'file'}
												class="size-4 text-ink-muted"
											/>
											{entry.name}
											{#if entry.target}
												<span class="text-ink-muted">→ {entry.target}</span>
											{/if}
										</span>
									{/if}
								</td>
								<td class="px-3 py-2 text-right whitespace-nowrap text-ink-muted">
									{entry.type === 'file' ? formatBytes(entry.size) : ''}
								</td>
								<td
									class="hidden px-5 py-2 text-right whitespace-nowrap text-ink-muted sm:table-cell"
								>
									{date(entry.mtime)}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
				{#if listing.truncated}
					<p class="border-t border-edge-subtle px-5 py-3 text-xs text-ink-muted">
						Only the first {listing.entries.length.toLocaleString('en-US')} entries are shown.
					</p>
				{/if}
			{/if}
		{/if}
	</Card>
{/if}
