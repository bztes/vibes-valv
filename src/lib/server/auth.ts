/**
 * Logins and sessions, from @bztes/vibes-pwdless: passkeys and emailed sign-in links, no
 * passwords. What stays here is Valv's own: who may sign up, admins, and the user as the browser
 * sees it. The first user becomes admin.
 */
import { error } from '@sveltejs/kit';
import { getRequestEvent } from '$app/server';
import { and, count, eq, ne, or, type SQL } from 'drizzle-orm';
import { createAuth, normalizeEmail } from '@bztes/vibes-pwdless/server';
import { drizzleStore } from '@bztes/vibes-pwdless/server/drizzle';
import { db } from './db/index.js';
import {
	credential,
	loginToken,
	session,
	user,
	type NotificationChannel,
	type User
} from './db/schema.js';
import { getSetting } from './settings.js';
import { mailSecret, mailServer } from './mail.js';
import { appOrigin } from './origin.js';
import { hasPermission, permissionKeys } from '#lib/permissions.js';
import { displayName } from '#lib/format.js';

/** Disabled users count as missing: no sessions, sign-in links or passkey sign-ins. */
async function activeUser(where: SQL) {
	const [found] = await db.select().from(user).where(where);
	return found && !found.disabled ? found : null;
}

export const auth = createAuth<User>({
	appName: 'Valv',
	getRequestEvent,
	origin: appOrigin,
	store: drizzleStore(db, { session, loginToken, credential }),
	// the name from before the library, so nobody is signed out
	cookie: { name: 'valv_session' },
	users: {
		byId: (id) => activeUser(eq(user.id, id)),
		// the sign-in id is the email address
		find: (email) => activeUser(eq(user.email, email)),
		normalize: normalizeEmail,
		passkeyName: (u) => ({ name: u.email, displayName: displayName(u) })
	},
	sender: {
		channel: async () => ((await mailServer()) ? 'email' : 'log'),
		send: (to, { subject, text, log }) =>
			mailSecret(
				// a string only for sign-up links (`users.create`), which Valv doesn't use
				typeof to === 'string'
					? { email: to, name: to }
					: { email: to.email, name: displayName(to) },
				subject,
				text,
				log
			)
	}
});

export type SessionUser = typeof auth.$User;

/** For pages, queries and forms: redirects to /login if not signed in. */
export const requireUser = () => auth.requireUser();
/** For commands (redirect is not allowed there): 401 if not signed in. */
export const requireUserStrict = () => auth.requireUserOr401();

export function requireAdmin(): User {
	const me = auth.requireUserOr401();
	if (me.role !== 'admin') error(403, 'Administrators only');
	return me;
}

/**
 * Who may create an account: anyone in `setup` (no user yet; the first becomes admin) and `open`
 * (an admin allows registration), nobody in `closed`.
 */
export async function signupMode() {
	const [[{ n }], enabled] = await Promise.all([
		db.select({ n: count() }).from(user),
		getSetting('signupEnabled')
	]);
	if (n === 0) return 'setup' as const;
	return enabled ? ('open' as const) : ('closed' as const);
}

/** Which of the given email / username already belong to another account (disabled ones too). */
export async function findTakenIdentity(
	identity: { email: string; username: string | null },
	exceptUserId?: string
) {
	const matches = await db
		.select({ email: user.email, username: user.username })
		.from(user)
		.where(
			and(
				identity.username
					? or(eq(user.email, identity.email), eq(user.username, identity.username))
					: eq(user.email, identity.email),
				exceptUserId ? ne(user.id, exceptUserId) : undefined
			)
		);
	return {
		email: matches.some((m) => m.email === identity.email),
		username: !!identity.username && matches.some((m) => m.username === identity.username)
	};
}

/**
 * Changes the signed-in user, in the database and in `locals.user`, so queries refreshed in the
 * same request (e.g. `getMe`) see the change.
 */
export async function updateCurrentUser(u: User, changes: Partial<User>) {
	await db.update(user).set(changes).where(eq(user.id, u.id));
	Object.assign(u, changes);
}

// --- for the browser --------------------------------------------------------

/** Notification channel as sent to the browser – secrets are replaced by a flag. */
export type PublicNotificationChannel =
	| Extract<NotificationChannel, { type: 'email' }>
	| (Omit<Extract<NotificationChannel, { type: 'ntfy' }>, 'token'> & { hasToken: boolean });

export type PublicUser = Pick<
	User,
	'id' | 'username' | 'email' | 'role' | 'storageLimit' | 'permissions'
> & { name: string; notifications: { channels: PublicNotificationChannel[] } };

const toPublicChannel = (c: NotificationChannel): PublicNotificationChannel => {
	if (c.type !== 'ntfy') return c;
	const { token, ...rest } = c;
	return { ...rest, hasToken: !!token };
};

export const toPublicUser = (u: User): PublicUser => ({
	id: u.id,
	username: u.username,
	email: u.email,
	name: displayName(u),
	role: u.role,
	notifications: { channels: (u.notifications.channels ?? []).map(toPublicChannel) },
	storageLimit: u.storageLimit,
	/** effective permissions (admins have all) */
	permissions: permissionKeys.filter((p) => hasPermission(u, p))
});
