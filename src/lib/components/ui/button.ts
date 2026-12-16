import { tv, type VariantProps } from 'tailwind-variants';

export const button = tv({
	base: [
		'inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-all',
		'focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:outline-none',
		'focus-visible:ring-offset-surface',
		'active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50'
	],
	variants: {
		variant: {
			primary: 'bg-inverse text-on-inverse shadow-sm hover:bg-inverse/90',
			accent: 'bg-accent-emphasis text-white shadow-sm hover:bg-accent',
			secondary: 'border border-edge bg-surface text-ink shadow-xs hover:bg-muted/50',
			ghost: 'text-ink-secondary hover:bg-muted hover:text-ink',
			danger: 'bg-danger-emphasis text-white shadow-sm hover:bg-danger'
		},
		size: {
			sm: 'h-8 px-3 text-sm',
			md: 'h-10 px-4 text-sm',
			icon: 'size-8'
		}
	},
	defaultVariants: { variant: 'primary', size: 'md' }
});

export type ButtonVariants = VariantProps<typeof button>;
