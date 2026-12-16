import * as v from 'valibot';
import { repoTypes } from './repo-types.js';

/** user@host; the host may lack a TLD (e.g. admin@localhost) */
const emailPattern = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*$/;

/** the login, stored lowercased */
export const email = v.pipe(
	v.string(),
	v.trim(),
	v.toLowerCase(),
	v.nonEmpty('Email is required'),
	v.regex(emailPattern, 'Invalid email address'),
	v.maxLength(254)
);

/** optional display name (empty = none) */
export const optionalUsername = v.pipe(
	v.optional(v.string(), ''),
	v.trim(),
	v.toLowerCase(),
	v.check(
		(s) => s === '' || /^[a-z0-9][a-z0-9_-]{1,31}$/.test(s),
		'2–32 characters: lowercase letters, digits, "-" and "_" (not at the start)'
	)
);

export const optionalEmail = v.pipe(
	v.optional(v.string(), ''),
	v.trim(),
	v.check((s) => s === '' || emailPattern.test(s), 'Invalid email address')
);

export const repoName = v.pipe(
	v.string(),
	v.trim(),
	v.regex(
		/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/,
		'1–64 characters: letters, digits, ".", "-" and "_" (not at the start)'
	)
);

const optionalPositive = (msg: string) =>
	v.optional(v.pipe(v.number(msg), v.minValue(0, 'Must not be negative')));

/** enforced by the backend, see updateRepoAccess */
export const repoAccessSettings = {
	quotaGb: optionalPositive('Quota must be a number'),
	appendOnly: v.optional(v.boolean(), false)
};

export const repoSettings = {
	description: v.pipe(v.optional(v.string(), ''), v.trim(), v.maxLength(500)),
	alertAfterHours: v.optional(
		v.pipe(v.number(), v.integer('Whole hours only'), v.minValue(0), v.maxValue(24 * 365))
	)
};

export const createRepoSchema = v.object({
	name: repoName,
	type: v.picklist(repoTypes, 'Choose a backup tool'),
	/** admins only: create the repository for another user (empty = yourself) */
	ownerId: v.optional(v.string(), ''),
	...repoSettings
});

export const signupSchema = v.object({
	email,
	username: optionalUsername,
	/** where to go after signing in */
	to: v.optional(v.string())
});

export const hostName = v.pipe(
	v.string(),
	v.trim(),
	v.toLowerCase(),
	v.regex(/^[a-z0-9.-]+$/, 'Enter a host name like smtp.example.com')
);

export const portNumber = v.pipe(
	v.number('Enter a port'),
	v.integer(),
	v.minValue(1),
	v.maxValue(65535)
);

/** per-key options, applied in addition to the repository's */
export const keySettings = {
	appendOnly: v.optional(v.boolean(), false)
};

export const addKeySchema = v.object({
	repoId: v.string(),
	name: v.pipe(v.optional(v.string(), ''), v.trim(), v.maxLength(100)),
	/** borg only: the SSH public key (restic keys are generated) */
	publicKey: v.pipe(v.optional(v.string(), ''), v.trim()),
	...keySettings
});

export const updateKeySchema = v.object({
	id: v.string(),
	name: v.pipe(v.string(), v.trim(), v.nonEmpty('Name is required'), v.maxLength(100)),
	...keySettings
});
