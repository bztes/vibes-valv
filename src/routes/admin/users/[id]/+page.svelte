<script lang="ts">
	import {
		Alert,
		Badge,
		Button,
		Card,
		Checkbox,
		Field,
		Icon,
		Input,
		PageHeader,
		Progress,
		Select
	} from '#lib/components/ui/index.js';
	import {
		deleteUser,
		getUser,
		resetSignIn,
		sendUserLoginLink,
		setEmail,
		updateUser
	} from '#lib/api/admin.remote.js';
	import { page } from '$app/state';
	import { getMe } from '#lib/api/auth.remote.js';
	import { PERMISSIONS, permissionKeys } from '#lib/permissions.js';
	import { bytesToGb, formatBytes, formatDateTime } from '#lib/format.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	const u = $derived(await getUser(params.id));
	const me = $derived(await getMe());
	const isMe = $derived(u.id === me?.id);
	const upd = $derived(updateUser.for(u.id));
	const mail = $derived(setEmail.for(u.id));
	const link = $derived(sendUserLoginLink.for(u.id));
	const reset = $derived(resetSignIn.for(u.id));
	/** set after creating the user: how their first sign-in link went out */
	const invited = $derived(page.url.searchParams.get('invited'));
	const del = $derived(deleteUser.for(u.id));
	const back = { href: '/admin/users', label: 'Users' };
	const linkInLog = 'Valv can’t send email yet, so the sign-in link is in the server log.';
</script>

<svelte:head><title>{u.name} · Valv</title></svelte:head>

<PageHeader
	title={u.name}
	description="{u.username ? `${u.email} · ` : ''}since {formatDateTime(u.createdAt)}"
	{back}
>
	{#snippet badge()}
		{#if u.role === 'admin'}<Badge tone="info">Admin</Badge>{/if}
		{#if u.disabled}<Badge tone="danger">Disabled</Badge>{/if}
		{#if isMe}<Badge>You</Badge>{/if}
	{/snippet}
	{#snippet actions()}
		<Button variant="secondary" href="/admin/repos?user={u.id}">
			All Repositories ({u.repos})
		</Button>
		<Button href="/repos/new?owner={u.id}"><Icon name="plus" class="size-4" />New repository</Button
		>
	{/snippet}
</PageHeader>

<div class="grid gap-6 lg:grid-cols-2">
	<Card title="Account" description="Role, permissions and storage." class="self-start">
		<form {...upd} class="flex flex-col gap-4">
			<input {...upd.fields.id.as('hidden', u.id)} />
			{#each upd.fields.allIssues() ?? [] as issue (issue.message)}
				{#if !issue.path.length}<Alert tone="danger">{issue.message}</Alert>{/if}
			{/each}
			{#if upd.result?.saved && !upd.pending}<Alert tone="success">Saved.</Alert>{/if}
			<Field label="Role">
				<Select {...upd.fields.role.as('select', u.role)}>
					<option value="user">User</option>
					<option value="admin">Administrator</option>
				</Select>
			</Field>
			<Field
				label="Storage limit in GB"
				hint="Sum of all repo quotas. Empty = unlimited"
				issues={upd.fields.storageLimitGb.issues()}
			>
				<Input
					{...upd.fields.storageLimitGb.as('number', bytesToGb(u.storageLimit))}
					min="0"
					step="1"
				/>
			</Field>
			{#each permissionKeys as p (p)}
				<Checkbox
					{...upd.fields.permissions.as('checkbox', p, u.permissions.includes(p))}
					label={PERMISSIONS[p].label}
					hint="{PERMISSIONS[p].hint} Administrators always have this permission."
				/>
			{/each}
			<Checkbox
				{...upd.fields.disabled.as('checkbox', u.disabled)}
				label="Disable account"
				hint="Blocks login and backup access"
			/>
			<Button class="self-start" disabled={!!upd.pending}>Save</Button>
		</form>
	</Card>

	<div class="flex flex-col gap-6">
		<Card title="Usage">
			<dl class="flex gap-6 text-sm">
				<div>
					<dt class="text-xs text-zinc-500">Repos</dt>
					<dd class="font-medium">{u.repos}</dd>
				</div>
				<div>
					<dt class="text-xs text-zinc-500">Keys</dt>
					<dd class="font-medium">{u.keys}</dd>
				</div>
				<div>
					<dt class="text-xs text-zinc-500">Used</dt>
					<dd class="font-medium">
						{formatBytes(u.sizeBytes)}{#if u.storageLimit}
							<span class="font-normal text-zinc-500"> / {formatBytes(u.storageLimit)}</span>{/if}
					</dd>
				</div>
			</dl>
			{#if u.storageLimit}
				<Progress
					class="mt-4"
					value={u.sizeBytes / u.storageLimit}
					label="Storage used by {u.name}"
				/>
			{/if}
		</Card>

		<Card
			title="Sign-in"
			description="No passwords: {u.name} signs in with a passkey or a link sent to their email."
		>
			{#if invited}
				<Alert tone="success" class="mb-4">
					Account created. {invited === 'log'
						? linkInLog
						: 'A sign-in link was sent to their email.'}
				</Alert>
			{/if}
			{#if isMe}
				<p class="text-sm text-zinc-500 dark:text-zinc-400">
					Manage your own email and passkeys under <a href="/account" class="underline">Account</a>.
				</p>
			{:else}
				<div class="flex flex-col gap-5">
					<form {...mail} class="flex flex-col gap-3">
						<input {...mail.fields.id.as('hidden', u.id)} />
						{#each mail.fields.allIssues() ?? [] as issue (issue.message)}
							{#if !issue.path.length}<Alert tone="danger">{issue.message}</Alert>{/if}
						{/each}
						{#if mail.result?.saved && !mail.pending}<Alert tone="success">Saved.</Alert>{/if}
						<Field
							label="Email"
							hint="Changing it signs them out everywhere; the old address is told."
							issues={mail.fields.email.issues()}
						>
							<div class="flex gap-2">
								<Input {...mail.fields.email.as('email', u.email)} autocomplete="off" required />
								<Button variant="secondary" disabled={!!mail.pending}>Save</Button>
							</div>
						</Field>
					</form>

					<form {...link} class="flex flex-col gap-3">
						<input {...link.fields.id.as('hidden', u.id)} />
						{#each link.fields.allIssues() ?? [] as issue (issue.message)}
							<Alert tone="danger">{issue.message}</Alert>
						{/each}
						{#if link.result && !link.pending}
							<Alert tone="success">
								{link.result.channel === 'log' ? linkInLog : 'Sign-in link sent.'}
							</Alert>
						{/if}
						<Button variant="secondary" class="self-start" disabled={!!link.pending}>
							<Icon name="mail" class="size-4" />Send a sign-in link
						</Button>
					</form>

					<form {...reset} class="flex flex-col gap-3">
						<input {...reset.fields.id.as('hidden', u.id)} />
						{#each reset.fields.allIssues() ?? [] as issue (issue.message)}
							<Alert tone="danger">{issue.message}</Alert>
						{/each}
						{#if reset.result?.saved && !reset.pending}
							<Alert tone="success">Passkeys removed, signed out everywhere.</Alert>
						{/if}
						<p class="text-sm text-zinc-500 dark:text-zinc-400">
							{u.passkeys === 1 ? '1 passkey' : `${u.passkeys} passkeys`}. If a device was lost,
							remove them all and sign {u.name} out everywhere; sign-in links still work.
						</p>
						<Button variant="secondary" class="self-start" disabled={!!reset.pending}>
							<Icon name="fingerprint" class="size-4" />Remove passkeys and sign out
						</Button>
					</form>
				</div>
			{/if}
		</Card>
	</div>

	{#if !isMe}
		<Card title="Danger zone" tone="danger" class="lg:col-span-2">
			<form {...del} class="grid gap-4 md:grid-cols-2 md:items-end">
				<input {...del.fields.id.as('hidden', u.id)} />
				<div class="flex flex-col gap-3 md:col-span-2">
					{#each del.fields.allIssues() ?? [] as issue (issue.message)}
						{#if !issue.path.length}<Alert tone="danger">{issue.message}</Alert>{/if}
					{/each}
					<p class="text-sm text-zinc-600 dark:text-zinc-400">
						Deleting removes the account and all of its repositories from Valv.
					</p>
					<Checkbox
						{...del.fields.deleteData.as('checkbox')}
						label="Also delete all backup data on disk"
						hint="This cannot be undone."
					/>
				</div>
				<Field label="Type “{u.name}” to confirm" issues={del.fields.confirmName.issues()}>
					<Input {...del.fields.confirmName.as('text')} autocomplete="off" />
				</Field>
				<Button variant="danger" class="md:justify-self-start" disabled={!!del.pending}>
					<Icon name="trash" class="size-4" />Delete user
				</Button>
			</form>
		</Card>
	{/if}
</div>
