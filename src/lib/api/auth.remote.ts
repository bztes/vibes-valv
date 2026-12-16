import { invalid, redirect } from '@sveltejs/kit';
import { command, form, getRequestEvent, query } from '$app/server';
import { createRemotes, safeNext } from '@bztes/vibes-pwdless/server';
import { db } from '#lib/server/db/index.js';
import { user } from '#lib/server/db/schema.js';
import {
	auth,
	findTakenIdentity,
	signupMode as currentSignupMode,
	toPublicUser
} from '#lib/server/auth.js';
import { getSettings, updateSettings } from '#lib/server/settings.js';
import { signupSchema } from '#lib/schemas.js';
import { initialNotifications } from '#lib/server/notify.js';

// Sign-in links, passkeys and "confirm it's you", from the library. Its `getMe` (the whole user
// row) is left out: Valv has its own, below. Changing the email is `updateProfile`.
export const {
	requestLoginLink,
	useLoginLink,
	logout,
	sendConfirmCode,
	confirmWithCode,
	startPasskeyConfirm,
	finishPasskeyConfirm,
	getPasskeys,
	startPasskeyRegistration,
	finishPasskeyRegistration,
	renamePasskey,
	deletePasskey,
	startPasskeyLogin,
	finishPasskeyLogin
} = createRemotes(auth, { command, form, query });

export const getMe = query(async () => {
	const { locals } = getRequestEvent();
	return locals.user ? toPublicUser(locals.user) : null;
});

/** What the login pages offer: `setup`, `open` or `closed` (see `signupMode` in server/auth). */
export const getSignupMode = query(currentSignupMode);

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
			await auth.startLogin(created);
			redirect(303, '/account');
		}
	}

	const { wait, channel } = await auth.sendLoginLink(email, safeNext(to));
	if (!channel) invalid(auth.messages.tooManyLinks(wait));
	return { channel };
});
