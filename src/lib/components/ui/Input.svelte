<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import { input } from './input.js';

	let { class: className, value = $bindable(), ...rest }: HTMLInputAttributes = $props();
</script>

<input class={input({ class: className as string })} bind:value {...rest} />
