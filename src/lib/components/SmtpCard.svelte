<!-- Admin: the mail server for notifications, sign-in links and confirmation codes. -->
<script lang="ts">
	import { getSmtp, saveSmtp, verifySmtp } from '#lib/api/admin.remote.js';
	import { Alert, Button, Card, Field, Input, Select } from '#lib/components/ui/index.js';
	import { remoteMessage } from '#lib/remote-error.js';

	const saved = $derived(await getSmtp());

	/** The form (deeply reactive), reset to the saved settings whenever they change. */
	const smtp = $derived.by(() => {
		const form = $state(
			saved ?? { host: '', port: 465, secure: true, username: '', password: '', from: '' }
		);
		return form;
	});

	let busy = $state<'save' | 'verify' | 'remove' | null>(null);
	let status = $state<{ tone: 'success' | 'danger'; text: string } | null>(null);

	const actions = {
		verify: async () => {
			await verifySmtp($state.snapshot(smtp));
			return 'Connected and signed in.';
		},
		save: async () => {
			await saveSmtp($state.snapshot(smtp));
			return 'Saved. Sign-in links and notifications are now sent by email.';
		},
		remove: async () => {
			await saveSmtp(null);
			return 'Removed. Sign-in links go to the server log again.';
		}
	};

	async function run(kind: keyof typeof actions) {
		busy = kind;
		status = null;
		try {
			status = { tone: 'success', text: await actions[kind]() };
		} catch (e) {
			status = {
				tone: 'danger',
				text: remoteMessage(e) ?? (e instanceof Error ? e.message : String(e))
			};
		} finally {
			busy = null;
		}
	}

	function submit(e: SubmitEvent) {
		e.preventDefault();
		void run('save');
	}
</script>

<Card
	title="Email (SMTP)"
	description="Mail server for notifications, sign-in links and confirmation codes. Without one, sign-in links and codes go to the server log."
>
	<form class="flex flex-col gap-4" onsubmit={submit}>
		<div class="grid gap-4 sm:grid-cols-3">
			<Field label="Server" class="sm:col-span-2">
				<Input bind:value={smtp.host} placeholder="smtp.example.com" required />
			</Field>
			<Field label="Port">
				<Input
					type="number"
					min="1"
					max="65535"
					value={smtp.port}
					oninput={(e) => {
						smtp.port = e.currentTarget.valueAsNumber;
						// the usual pairing: 465 = TLS, 587 = STARTTLS
						if (smtp.port === 465) smtp.secure = true;
						else if (smtp.port === 587) smtp.secure = false;
					}}
					required
				/>
			</Field>
		</div>
		<Field
			label="Encryption"
			hint={smtp.secure
				? 'Encrypted from the first byte.'
				: 'Starts in plain text and switches to TLS before signing in (required with a username).'}
		>
			<Select
				value={smtp.secure ? 'tls' : 'starttls'}
				onchange={(e) => {
					smtp.secure = e.currentTarget.value === 'tls';
					smtp.port = smtp.secure ? 465 : 587;
				}}
			>
				<option value="tls">TLS (port 465)</option>
				<option value="starttls">STARTTLS (port 587)</option>
			</Select>
		</Field>
		<div class="grid gap-4 sm:grid-cols-2">
			<Field label="Username" hint="Optional">
				<Input bind:value={smtp.username} autocomplete="off" />
			</Field>
			<Field label="Password">
				<Input bind:value={smtp.password} type="password" autocomplete="new-password" />
			</Field>
		</div>
		<Field label="Sender" hint="Must be an address the login may send as.">
			<Input bind:value={smtp.from} placeholder="Valv <backup@example.com>" required />
		</Field>
		{#if status}<Alert tone={status.tone}>{status.text}</Alert>{/if}
		<div class="flex flex-wrap justify-end gap-2">
			{#if saved}
				<Button
					type="button"
					variant="ghost"
					class="mr-auto"
					disabled={!!busy}
					onclick={() => run('remove')}
				>
					Remove
				</Button>
			{/if}
			<Button type="button" variant="secondary" disabled={!!busy} onclick={() => run('verify')}>
				Test connection
			</Button>
			<Button disabled={!!busy}>Save</Button>
		</div>
	</form>
</Card>
