import { tv } from 'tailwind-variants';

export const input = tv({
	base: [
		'block w-full rounded-lg border border-edge-strong bg-surface px-3 text-sm text-ink shadow-sm',
		'placeholder:text-ink-faint focus:border-accent focus:ring-2 focus:ring-accent/30 focus:outline-none',
		'aria-invalid:border-danger aria-invalid:focus:ring-danger/30',
		'disabled:opacity-60'
	],
	variants: {
		kind: {
			input: 'h-10',
			textarea: 'min-h-24 py-2 font-mono',
			select: 'h-10 pr-8'
		}
	},
	defaultVariants: { kind: 'input' }
});
