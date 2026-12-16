import { error, invalid } from '@sveltejs/kit';
import { command, form, query } from '$app/server';
import * as v from 'valibot';
import { desc, eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { notificationLog, user, type NotificationChannel } from '#lib/server/db/schema.js';
import { notificationLevels } from '#lib/notifications.js';
import {
	auth,
	findTakenIdentity,
	requireUser,
	requireUserStrict,
	updateCurrentUser
} from '#lib/server/auth.js';
import { notifyUser } from '#lib/server/notify.js';
import { mailEmailChanged } from '#lib/server/mail.js';
import { email, optionalEmail, optionalUsername } from '#lib/schemas.js';
import { displayName } from '#lib/format.js';
import { getMe } from './auth.remote.js';

/**
 * Email and username. A new email needs a recent sign-in or confirmation (code to the old address
 * or a passkey), so a stolen session can't redirect the sign-in links.
 */
export const updateProfile = form(
	v.object({ email, username: optionalUsername }),
	async ({ email, username: name }, issue) => {
		const u = requireUser();
		const username = name || null;
		const taken = await findTakenIdentity({ email, username }, u.id);
		if (taken.email) invalid(issue.email('An account with this email already exists'));
		if (taken.username) invalid(issue.username('Username is already taken'));
		const emailChanged = email !== u.email;
		if (emailChanged && !auth.isRecentlyVerified()) return { confirm: true };

		if (username !== u.username) await updateCurrentUser(u, { username });
		if (emailChanged) {
			const old = { email: u.email, name: displayName(u) };
			await updateCurrentUser(u, { email });
			// signs out the other devices and tells the old address
			await auth.signOutEverywhere(u.id, auth.currentSessionId() ?? undefined);
			void mailEmailChanged(old, email);
		}
		void getMe().refresh();
		return { saved: true, emailChanged };
	}
);

const httpUrl = (s: string) => /^https?:\/\/\S+$/.test(s);

/** Adds a notification channel (empty `id`) or updates an existing one. */
export const saveNotificationChannel = form(
	v.object({
		id: v.optional(v.string(), ''),
		type: v.picklist(['email', 'ntfy'], 'Choose a service'),
		name: v.pipe(v.optional(v.string(), ''), v.trim(), v.maxLength(100)),
		address: optionalEmail,
		url: v.pipe(v.optional(v.string(), ''), v.trim()),
		_token: v.pipe(v.optional(v.string(), ''), v.trim()),
		clearToken: v.optional(v.boolean(), false),
		levels: v.optional(v.array(v.picklist(notificationLevels)), [])
	}),
	async (data, issue) => {
		const u = requireUser();
		const channels = [...(u.notifications.channels ?? [])];
		const index = data.id ? channels.findIndex((c) => c.id === data.id) : -1;
		if (data.id && index === -1) error(404, 'Notification service not found');
		const existing = index === -1 ? undefined : channels[index];
		const id = existing?.id ?? crypto.randomUUID();

		let channel: NotificationChannel;
		if (data.type === 'email') {
			if (!data.address) invalid(issue.address('Email address is required'));
			channel = { id, type: 'email', name: data.name, levels: data.levels, address: data.address };
		} else {
			if (!httpUrl(data.url)) invalid(issue.url('Must be an http(s) URL'));
			const oldToken = existing?.type === 'ntfy' ? existing.token : null;
			channel = {
				id,
				type: 'ntfy',
				name: data.name,
				levels: data.levels,
				url: data.url,
				token: data._token || (data.clearToken ? null : (oldToken ?? null))
			};
		}

		if (index === -1) channels.push(channel);
		else channels[index] = channel;

		await updateCurrentUser(u, { notifications: { ...u.notifications, channels } });
		void getMe().refresh();
		return { saved: true, id };
	}
);

export const deleteNotificationChannel = command(v.string(), async (id) => {
	const u = requireUserStrict();
	const channels = (u.notifications.channels ?? []).filter((c) => c.id !== id);
	await updateCurrentUser(u, { notifications: { ...u.notifications, channels } });
	void getMe().refresh();
});

/** Sends a test message over all channels, or only the given one. */
export const sendTestNotification = command(v.optional(v.string()), async (channelId) => {
	const u = requireUserStrict();
	// re-read so freshly saved settings are used
	const [fresh] = await db.select().from(user).where(eq(user.id, u.id));
	const results = await notifyUser(
		fresh,
		{
			kind: 'test',
			title: 'Test notification',
			message: `Hi ${displayName(fresh)}, your Valv notifications are working.`
		},
		channelId
	);
	if (results.length === 0) error(400, 'No notification service configured');
	void getNotificationLog().refresh();
	return results;
});

export const getNotificationLog = query(async () => {
	const u = requireUser();
	return db
		.select()
		.from(notificationLog)
		.where(eq(notificationLog.userId, u.id))
		.orderBy(desc(notificationLog.createdAt))
		.limit(20);
});
