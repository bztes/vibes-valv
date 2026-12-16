/**
 * Sign-in links ("magic links"). The link carries a random token; only its hash is stored. A link
 * works once and expires after 15 minutes.
 */
import { and, eq, gt, lt } from 'drizzle-orm';
import { db } from './db/index.js';
import { loginToken, user } from './db/schema.js';
import { endSessions, hashToken, newToken } from './auth.js';
import { mailEmailChanged, mailSecret, mailServer } from './mail.js';
import { appOrigin } from './origin.js';
import { Throttle, penalty } from './throttle.js';
import { displayName } from '#lib/format.js';

const TTL = 15 * 60_000;

/** 5 links per address in a row block it for 15 minutes (no mail bombing). */
const requestThrottle = new Throttle(5, 15 * 60_000);

/** The answer when `sendLoginLink` asks to wait. */
export const tooManyLinks = (wait: number) => `Too many sign-in links. Try again in ${wait} min.`;

/**
 * Sends a sign-in link to the user with this email address. Answers the same when there is no
 * such (or a disabled) user, so nobody can probe for accounts: `via` depends only on the
 * settings. Returns how the link was delivered, or minutes to wait.
 */
export async function sendLoginLink(email: string, next: string) {
	const wait = requestThrottle.attempt(email);
	if (wait > 0) return { wait, via: null };
	const [server, [found]] = await Promise.all([
		mailServer(),
		db.select().from(user).where(eq(user.email, email))
	]);
	const via = server ? ('email' as const) : ('log' as const);
	if (!found || found.disabled) return { wait: 0, via };

	const token = newToken();
	await db.insert(loginToken).values({
		id: hashToken(token),
		userId: found.id,
		next,
		expiresAt: new Date(Date.now() + TTL)
	});
	const origin = appOrigin();
	const link = `${origin}/login/link?token=${token}`;

	// not awaited: a slow mail server would tell which addresses have an account
	void mailSecret(
		{ email: found.email, name: displayName(found) },
		'Your sign-in link',
		`open this link to sign in to Valv:\n\n${link}\n\nIt works once and expires in 15 minutes. For a new one, go to ${origin}/login. If you did not ask for it, ignore this email.`,
		`Sign-in link for ${found.email} (valid 15 min): ${link}`,
		server
	);
	return { wait: 0, via };
}

/** Removes links nobody can use anymore. */
export async function deleteExpiredLoginLinks() {
	await db.delete(loginToken).where(lt(loginToken.expiresAt, new Date()));
}

/** Ends all access of a user: their sessions (except `keepSessionId`) and unused links. */
export async function signOutEverywhere(userId: string, keepSessionId = '') {
	await Promise.all([
		endSessions(userId, keepSessionId),
		db.delete(loginToken).where(eq(loginToken.userId, userId))
	]);
}

/**
 * Points a user's sign-in links to a new address: signs them out everywhere (except
 * `keepSessionId`) and tells the old address.
 */
export async function setUserEmail(
	old: { id: string; email: string; username: string | null },
	email: string,
	keepSessionId = ''
) {
	await Promise.all([
		db.update(user).set({ email }).where(eq(user.id, old.id)),
		signOutEverywhere(old.id, keepSessionId)
	]);
	void mailEmailChanged({ email: old.email, name: displayName(old) }, email);
}

/** Uses up a sign-in link. Returns the user and where to go, or null (after the penalty). */
export async function redeemLoginLink(token: string) {
	const [row] = await db
		.delete(loginToken)
		.where(and(eq(loginToken.id, hashToken(token)), gt(loginToken.expiresAt, new Date())))
		.returning();
	if (!row) await penalty();
	return row ? { userId: row.userId, next: row.next } : null;
}
