import { redirect } from '@sveltejs/kit';
import { sequence, type Handle, type ServerInit } from '@sveltejs/kit/hooks';
import { building } from '$app/env';
import { runMigrations } from '#lib/server/db/index.js';
import { auth } from '#lib/server/auth.js';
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

const signedIn = auth.handle({ guestOnly: ['/login', '/signup'] });

/** Admin pages for admins only; remote functions check it themselves (requireAdmin). */
const adminPages: Handle = ({ event, resolve }) => {
	const { user } = event.locals;
	if (
		user &&
		user.role !== 'admin' &&
		event.url.pathname.startsWith('/admin') &&
		!event.isRemoteRequest
	)
		redirect(303, '/');
	return resolve(event);
};

const app = sequence(signedIn, adminPages);

export const handle: Handle = ({ event, resolve }) =>
	// Docker HEALTHCHECK, see Dockerfile
	event.url.pathname === '/health' ? resolve(event) : app({ event, resolve });
