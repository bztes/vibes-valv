import { redirect } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { building } from '$app/env';
import { runMigrations } from '#lib/server/db/index.js';
import { SESSION_COOKIE, validateSession } from '#lib/server/auth.js';
import { withNext } from '#lib/next.js';
import { startBackends } from '#lib/server/backends/index.js';
import { startScanner } from '#lib/server/scanner.js';
import { closeStaleSessions } from '#lib/server/connections.js';
import { startDiskMonitor } from '#lib/server/disk.js';

export const init: ServerInit = async () => {
	if (building) return;
	await runMigrations();
	await closeStaleSessions();
	await startBackends();
	startScanner();
	void startDiskMonitor();
};

/** Pages anyone may open. */
const PUBLIC = ['/login/link'];
/** Pages for signed-out visitors; signed-in users are sent home. */
const GUEST_ONLY = ['/login', '/signup'];

export const handle: Handle = async ({ event, resolve }) => {
	// Docker HEALTHCHECK, see Dockerfile
	if (event.url.pathname === '/health') return resolve(event);

	const current = await validateSession(event.cookies.get(SESSION_COOKIE));
	const user = current?.user ?? null;
	event.locals.user = user;
	event.locals.session = current?.session ?? null;

	// remote function requests do their own auth checks (see #lib/server/auth)
	const path = event.url.pathname;
	if (!event.isRemoteRequest && !PUBLIC.includes(path)) {
		const guestOnly = GUEST_ONLY.includes(path);
		if (user) {
			if (guestOnly) redirect(303, '/');
			if (path.startsWith('/admin') && user.role !== 'admin') redirect(303, '/');
		} else if (!guestOnly) {
			// come back here after signing in
			const isPage = event.request.method === 'GET' && !event.isDataRequest;
			redirect(303, isPage ? withNext('/login', path + event.url.search) : '/login');
		}
	}

	return resolve(event);
};
