import { defineEnvVars } from '@sveltejs/kit/env';
import { building, dev } from '$app/env';
import * as v from 'valibot';

/** Trimmed string; unset or blank gives ''. */
const trimmed = v.pipe(v.optional(v.string(), ''), v.trim());

/** Trimmed string, or `fallback` when unset or blank. */
const withDefault = (fallback: string) =>
	v.pipe(
		trimmed,
		v.transform((value) => value || fallback)
	);

export const variables = defineEnvVars({
	ORIGIN: {
		description:
			'Required. URL Valv is opened with, e.g. https://backup.example.com. Sign-in links, passkeys, notification links and repository URLs use it, form checks too.',
		// never taken from the Host header: sign-in links must not point elsewhere. Optional for `pnpm dev` and the build.
		schema: v.pipe(
			trimmed,
			v.check(
				(value) => !!value || building || dev,
				'ORIGIN is required: the URL Valv is opened with, e.g. https://backup.example.com'
			),
			v.check((value) => !value || URL.canParse(value), 'ORIGIN must be a URL'),
			v.transform((value) => (value ? new URL(value).origin : undefined))
		)
	},
	DATA_DIR: {
		description:
			'Directory for the database, SSH host keys, authorized_keys and the session socket. Default ./data',
		schema: withDefault('./data')
	},
	REPO_DIR: {
		description:
			'Directory below which repositories are created (<REPO_DIR>/<user>/<repo>). Default ./data/repos',
		schema: withDefault('./data/repos')
	},
	ADDRESS_HEADER: {
		description:
			'Header with the real client address, e.g. x-forwarded-for. Only behind a reverse proxy, otherwise clients can fake it.',
		schema: v.pipe(trimmed, v.toLowerCase())
	}
});
