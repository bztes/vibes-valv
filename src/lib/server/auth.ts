/**
 * Logins and sessions. No passwords: users sign in with a passkey or an emailed sign-in link
 * (`passkey.ts`, `login-link.ts`). Sessions: a random cookie value, stored as its SHA-256 so a
 * leaked database doesn't leak sessions. The first user becomes admin.
 */
import { createHash, randomBytes } from 'node:crypto';
import { error, redirect } from '@sveltejs/kit';
import { getRequestEvent } from '$app/server';
import { and, count, eq, lt, ne, or } from 'drizzle-orm';
import { db } from './db/index.js';
import { session, user, type NotificationChannel, type User } from './db/schema.js';
import { getSetting } from './settings.js';
import { hasPermission, permissionKeys } from '#lib/permissions.js';
import { displayName } from '#lib/format.js';

export const SESSION_COOKIE = 'valv_session';
const SESSION_TTL = 30 * 24 * 60 * 60 * 1000;
/** Security changes (passkeys, email) need a sign-in or confirmation this recent. */
const VERIFIED_MS = 10 * 60_000;

/** The signed-in session: its stored id (the cookie's hash) and when the user last proved it's them. */
export type CurrentSession = { id: string; verifiedAt: Date | null };

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
export const newToken = () => randomBytes(32).toString('base64url');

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

/** Which of the given email / username already belong to another account. */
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

// --- sessions ---------------------------------------------------------------

function setCookie(token: string, expiresAt: Date) {
	const { cookies, url } = getRequestEvent();
	cookies.set(SESSION_COOKIE, token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: url.protocol === 'https:',
		expires: expiresAt
	});
}

export const currentSessionId = () => getRequestEvent().locals.session?.id ?? null;

/** Every login method (sign-in link, passkey) ends here once the user is identified. */
export async function startLogin(userId: string) {
	const token = newToken();
	const expiresAt = new Date(Date.now() + SESSION_TTL);
	await db
		.insert(session)
		.values({ id: hashToken(token), userId, expiresAt, verifiedAt: new Date() });
	setCookie(token, expiresAt);
}

/** Resolves the session cookie. Extends sessions that are past half their life. */
export async function validateSession(
	token: string | undefined
): Promise<{ session: CurrentSession; user: User } | null> {
	if (!token) return null;
	const id = hashToken(token);
	const [row] = await db
		.select({ expiresAt: session.expiresAt, verifiedAt: session.verifiedAt, user })
		.from(session)
		.innerJoin(user, eq(user.id, session.userId))
		.where(eq(session.id, id));

	if (!row || row.user.disabled) return null;
	if (row.expiresAt.getTime() < Date.now()) {
		await db.delete(session).where(eq(session.id, id));
		return null;
	}
	// sliding expiration (the cookie too, or it still ends after the first ttl)
	if (row.expiresAt.getTime() - Date.now() < SESSION_TTL / 2) {
		const expiresAt = new Date(Date.now() + SESSION_TTL);
		await db.update(session).set({ expiresAt }).where(eq(session.id, id));
		setCookie(token, expiresAt);
	}
	return { session: { id, verifiedAt: row.verifiedAt }, user: row.user };
}

export async function deleteExpiredSessions() {
	await db.delete(session).where(lt(session.expiresAt, new Date()));
}

export async function destroySession() {
	const id = currentSessionId();
	if (id) await db.delete(session).where(eq(session.id, id));
	getRequestEvent().cookies.delete(SESSION_COOKIE, { path: '/' });
}

/** Logs the user out on every device, except the session `keepId`. */
export async function endSessions(userId: string, keepId = '') {
	await db.delete(session).where(and(eq(session.userId, userId), ne(session.id, keepId)));
}

/** True when the user signed in or confirmed it's them within the last few minutes. */
export function isRecentlyVerified() {
	const verifiedAt = getRequestEvent().locals.session?.verifiedAt;
	return !!verifiedAt && Date.now() - verifiedAt.getTime() < VERIFIED_MS;
}

/** For security changes: 403 `confirm-required` until the user confirms it's them. */
export function requireRecentlyVerified() {
	if (!isRecentlyVerified()) error(403, 'confirm-required');
}

/** After "confirm it's you" (passkey or emailed code). */
export async function markVerified() {
	const current = getRequestEvent().locals.session;
	if (!current) return;
	current.verifiedAt = new Date();
	await db
		.update(session)
		.set({ verifiedAt: current.verifiedAt })
		.where(eq(session.id, current.id));
}

// --- guards -----------------------------------------------------------------

/** Use in query/form functions: redirects to /login if not logged in. */
export function requireUser(): User {
	const { locals } = getRequestEvent();
	if (!locals.user) redirect(303, '/login');
	return locals.user;
}

/** Use in command functions (redirect is not allowed there). */
export function requireUserStrict(): User {
	const { locals } = getRequestEvent();
	if (!locals.user) error(401, 'Not logged in');
	return locals.user;
}

export function requireAdmin(): User {
	const { locals } = getRequestEvent();
	if (!locals.user) error(401, 'Not logged in');
	if (locals.user.role !== 'admin') error(403, 'Administrators only');
	return locals.user;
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
