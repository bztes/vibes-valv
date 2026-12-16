<script lang="ts">
	import { onMount } from 'svelte';
	import { PasskeyManager } from '@bztes/vibes-pwdless/client';
	import {
		deletePasskey,
		finishPasskeyRegistration,
		getPasskeys,
		renamePasskey,
		startPasskeyRegistration
	} from '#lib/api/auth.remote.js';
	import { formatRelative } from '#lib/format.js';
	import {
		Alert,
		Badge,
		Button,
		Card,
		Dialog,
		Field,
		Icon,
		Input
	} from '#lib/components/ui/index.js';
	import ConfirmIdentity from './ConfirmIdentity.svelte';

	let { class: className }: { class?: string } = $props();

	const passkeys = $derived(await getPasskeys());

	const manager = new PasskeyManager({
		startPasskeyRegistration,
		finishPasskeyRegistration,
		renamePasskey,
		deletePasskey
	});
	/** `supported` is only known in the browser: no "not supported" note before. */
	let mounted = $state(false);
	onMount(() => {
		mounted = true;
	});

	type Passkey = (typeof passkeys)[number];

	// one dialog at a time: adding, renaming or removing
	let dialog = $state<
		| { kind: 'add' }
		| { kind: 'rename'; passkey: Passkey }
		| { kind: 'remove'; passkey: Passkey }
		| null
	>(null);
	let name = $state('');

	const titles = { add: 'Add a passkey', rename: 'Rename passkey', remove: 'Remove passkey' };

	function open(next: NonNullable<typeof dialog>) {
		dialog = next;
		manager.reset();
		name =
			next.kind === 'add' ? manager.defaultName() : next.kind === 'rename' ? next.passkey.name : '';
	}

	async function submit(current: NonNullable<typeof dialog>) {
		const done =
			current.kind === 'add'
				? await manager.add(name)
				: current.kind === 'rename'
					? await manager.rename(current.passkey.id, name)
					: await manager.remove(current.passkey.id);
		if (done) dialog = null;
	}
</script>

<Card
	title="Passkeys"
	description="Sign in with your fingerprint, face or device PIN instead of an email link."
	flush
	class={className}
>
	{#snippet actions()}
		{#if manager.supported}
			<Button size="sm" onclick={() => open({ kind: 'add' })}>
				<Icon name="plus" class="size-4" />Add passkey
			</Button>
		{/if}
	{/snippet}
	{#if mounted && !manager.supported}
		<div class="border-t border-zinc-100 px-5 py-3 dark:border-zinc-800">
			<Alert>This browser does not support passkeys.</Alert>
		</div>
	{/if}
	<ul
		class="divide-y divide-zinc-100 border-t border-zinc-100 text-sm dark:divide-zinc-800 dark:border-zinc-800"
	>
		{#each passkeys as passkey (passkey.id)}
			<li class="flex items-center gap-3 px-5 py-3">
				<Icon name="fingerprint" class="size-4 shrink-0 text-zinc-500" />
				<div class="min-w-0 flex-1">
					<p class="truncate font-medium">{passkey.name}</p>
					<p class="truncate text-xs text-zinc-500">
						Added {formatRelative(passkey.createdAt)} ·
						{passkey.lastUsedAt
							? `last used ${formatRelative(passkey.lastUsedAt)}`
							: 'not used yet'}
					</p>
				</div>
				{#if passkey.backedUp}<Badge>synced</Badge>{/if}
				<Button
					variant="ghost"
					size="icon"
					aria-label="Rename {passkey.name}"
					title="Rename"
					onclick={() => open({ kind: 'rename', passkey })}
				>
					<Icon name="pencil" class="size-4" />
				</Button>
				<Button
					variant="ghost"
					size="icon"
					aria-label="Remove {passkey.name}"
					title="Remove"
					onclick={() => open({ kind: 'remove', passkey })}
				>
					<Icon name="trash" class="size-4" />
				</Button>
			</li>
		{:else}
			<li class="px-5 py-6 text-center text-zinc-500">
				No passkeys yet. You sign in with links sent to your email.
			</li>
		{/each}
	</ul>
</Card>

<Dialog
	bind:open={() => !!dialog, (o) => !o && (dialog = null)}
	title={manager.confirm === 'ask' ? 'Confirm it’s you' : dialog ? titles[dialog.kind] : ''}
	description={manager.confirm === 'ask'
		? undefined
		: dialog?.kind === 'add'
			? 'Your browser or password manager asks where to save it.'
			: dialog?.kind === 'remove'
				? dialog.passkey.name
				: undefined}
>
	{#if manager.confirm === 'ask'}
		<ConfirmIdentity onconfirmed={manager.confirmed} oncancel={() => (dialog = null)} />
	{:else if dialog}
		{@const current = dialog}
		<form
			class="flex flex-col gap-4"
			onsubmit={(e) => {
				e.preventDefault();
				void submit(current);
			}}
		>
			{#if manager.confirm === 'done'}
				<p class="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
					<Icon name="circle-check" class="size-4" />Confirmed. Now {current.kind === 'remove'
						? 'remove'
						: 'add'} the passkey.
				</p>
			{/if}
			{#if current.kind === 'remove'}
				<p class="text-sm text-zinc-500 dark:text-zinc-400">
					You can no longer sign in with this passkey. Sign-in links still work.
				</p>
			{:else}
				<Field label="Name" hint="To tell your passkeys apart.">
					<Input bind:value={name} maxlength={60} required />
				</Field>
			{/if}
			{#if manager.error}<Alert tone="danger">{manager.error}</Alert>{/if}
			<div class="flex justify-end gap-2">
				<Button type="button" variant="secondary" onclick={() => (dialog = null)}>Cancel</Button>
				<Button
					variant={current.kind === 'remove' ? 'danger' : 'primary'}
					disabled={manager.pending}
				>
					{current.kind === 'add' ? 'Add passkey' : current.kind === 'rename' ? 'Save' : 'Remove'}
				</Button>
			</div>
		</form>
	{/if}
</Dialog>
