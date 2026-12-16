<!--
	"Confirm it's you" before a security change: with one of your passkeys or a code sent by email.
	The session counts as confirmed for 10 minutes.
-->
<script lang="ts">
	import { ConfirmIdentity } from '@bztes/vibes-pwdless/client';
	import {
		confirmWithCode,
		finishPasskeyConfirm,
		getPasskeys,
		sendConfirmCode,
		startPasskeyConfirm
	} from '#lib/api/auth.remote.js';
	import { Alert, Button, Field, Icon, Input } from '#lib/components/ui/index.js';

	let { onconfirmed, oncancel }: { onconfirmed: () => void; oncancel?: () => void } = $props();

	/** Offer "Use a passkey" (the user has one). */
	const passkey = $derived((await getPasskeys()).length > 0);

	const confirm = new ConfirmIdentity(
		{ startPasskeyConfirm, finishPasskeyConfirm, sendConfirmCode, confirmWithCode },
		{ onconfirmed: () => onconfirmed() }
	);
</script>

<div class="flex flex-col gap-4">
	<p class="text-sm text-zinc-500 dark:text-zinc-400">
		For your safety, confirm it’s you first. You won’t be asked again for 10 minutes.
	</p>

	{#if confirm.sentOn}
		<form class="flex flex-col gap-4" onsubmit={confirm.submitCode}>
			<Field
				label="Code"
				hint={confirm.sentOn === 'log'
					? 'Valv can’t send email yet, so the code is in the server log.'
					: 'We emailed you a 6-digit code.'}
			>
				<Input
					bind:value={confirm.code}
					autocomplete="one-time-code"
					inputmode="numeric"
					placeholder="123456"
					maxlength={7}
					class="font-mono tracking-widest"
					required
				/>
			</Field>
			{#if confirm.error}<Alert tone="danger">{confirm.error}</Alert>{/if}
			<div class="flex justify-end gap-2">
				<Button
					type="button"
					variant="ghost"
					disabled={confirm.pending === 'send'}
					onclick={confirm.sendCode}
				>
					Send a new code
				</Button>
				<Button disabled={confirm.pending === 'code'}>Confirm</Button>
			</div>
		</form>
	{:else}
		<div class="flex flex-col gap-2">
			{#if passkey}
				<Button disabled={confirm.pending === 'passkey'} onclick={confirm.withPasskey}>
					<Icon name="fingerprint" class="size-4" />Use a passkey
				</Button>
			{/if}
			<Button
				variant={passkey ? 'secondary' : 'primary'}
				disabled={confirm.pending === 'send'}
				onclick={confirm.sendCode}
			>
				<Icon name="mail" class="size-4" />Email me a code
			</Button>
		</div>
		{#if confirm.error}<Alert tone="danger">{confirm.error}</Alert>{/if}
		{#if oncancel}
			<div class="flex justify-end">
				<Button variant="secondary" onclick={oncancel}>Cancel</Button>
			</div>
		{/if}
	{/if}
</div>
