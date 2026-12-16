import { error, invalid, redirect } from '@sveltejs/kit';
import { command, form, getRequestEvent, query } from '$app/server';
import * as v from 'valibot';
import { safeNext } from '#lib/next.js';
import { db } from '#lib/server/db/index.js';
import { user } from '#lib/server/db/schema.js';
import {
	destroySession,
	findTakenIdentity,
	markVerified,
	requireUserStrict,
	signupMode as currentSignupMode,
	startLogin,
	toPublicUser
} from '#lib/server/auth.js';
import { checkConfirmCode, mailConfirmCode } from '#lib/server/confirm-code.js';
import { redeemLoginLink, sendLoginLink, tooManyLinks } from '#lib/server/login-link.js';
import { getSettings, updateSettings } from '#lib/server/settings.js';
import { email, signupSchema } from '#lib/schemas.js';
import { initialNotifications } from '#lib/server/notify.js';

export const getMe = query(async () => {
	const { locals } = getRequestEvent();
	return locals.user ? toPublicUser(locals.user) : null;
});

/** What the login pages offer: `setup`, `open` or `closed` (see `signupMode` in server/auth). */
export const getSignupMode = query(currentSignupMode);

/** Sends a sign-in link to an email address. */
export const requestLoginLink = form(
	v.object({ email, to: v.optional(v.string()) }),
	async (data) => {
		const { wait, via } = await sendLoginLink(data.email, safeNext(data.to));
		if (wait > 0) invalid(tooManyLinks(wait));
		return { via };
	}
);

/** Second step of a sign-in link: the button on /login/link (mail scanners only GET it). */
export const useLoginLink = form(v.object({ token: v.string() }), async ({ token }) => {
	const found = await redeemLoginLink(token);
	if (!found) invalid('This link is used up or expired. Ask for a new one.');
	await startLogin(found.userId);
	redirect(303, safeNext(found.next));
});

/**
 * Creates an account. The first one (the admin) is signed in right away, to add a passkey. Later
 * ones (open registration) get a sign-in link, so the address has to be theirs; an address that
 * already has an account gets one too, so nobody can probe for accounts.
 */
export const signup = form(signupSchema, async ({ email, username, to }, issue) => {
	const mode = await currentSignupMode();
	if (mode === 'closed') invalid('Registration is closed. Ask an administrator to add you.');

	const taken = await findTakenIdentity({ email, username: username || null });
	if (taken.username) invalid(issue.username('Username is already taken'));

	if (!taken.email) {
		const s = await getSettings();
		const [created] = await db
			.insert(user)
			.values({
				email,
				username: username || null,
				notifications: initialNotifications(email),
				role: mode === 'setup' ? 'admin' : 'user',
				permissions: s.defaultPermissions
			})
			.returning();

		if (mode === 'setup') {
			// the first account becomes admin and closes the registration
			await updateSettings({ signupEnabled: false });
			console.log(`Created administrator ${email}`);
			await startLogin(created.id);
			redirect(303, '/account');
		}
	}

	const { wait, via } = await sendLoginLink(email, safeNext(to));
	if (wait > 0) invalid(tooManyLinks(wait));
	return { via };
});

export const logout = form(async () => {
	await destroySession();
	redirect(303, '/login');
});

/** "Confirm it's you" by email: sends a 6-digit code. */
export const sendConfirmCode = command(async () => {
	const { wait, via } = await mailConfirmCode(requireUserStrict());
	if (wait > 0) error(429, `Too many codes. Try again in ${wait} min.`);
	return { via };
});

export const confirmWithCode = command(v.string(), async (code) => {
	requireUserStrict();
	if (!(await checkConfirmCode(code))) error(400, 'Wrong or expired code');
	await markVerified();
});
