import { error } from '@sveltejs/kit';
import { command } from '$app/server';
import * as v from 'valibot';
import { auth, requireUserStrict } from '#lib/server/auth.js';
import { findManagedRepo } from '#lib/server/repos.js';
import { backendOf, BrowseError, type RepoBackend } from '#lib/server/backends/index.js';
import { isSafeSegment } from '#lib/browse.js';

/**
 * Browsing the contents of backups. The repository password is sent with every call and only
 * handed to the backup tool (see `runTool`): it is never stored, logged or cached, on the server
 * or in the browser beyond the page. Hence commands (POST) and not queries, whose arguments
 * end up in the URL.
 *
 * Only the owner may browse (admins manage repositories but don't read other users' backups), and
 * only after a recent sign-in or "confirm it's you": otherwise the result is `{ confirm: true }`.
 */

const password = v.pipe(v.string(), v.maxLength(1024));
const repoId = v.pipe(v.string(), v.maxLength(64));
const archive = v.pipe(
	v.string(),
	v.minLength(1),
	v.maxLength(255),
	// eslint-disable-next-line no-control-regex
	v.regex(/^[^\x00-\x1f]+$/)
);
const dir = v.pipe(v.array(v.pipe(v.string(), v.check(isSafeSegment))), v.maxLength(256));

/** One listing per user at a time: each one runs a backup tool, with its slow key derivation. */
const running = new Set<string>();

async function browse<T>(
	id: string,
	run: (backend: RepoBackend, path: string) => Promise<T>
): Promise<{ confirm: true } | { result: T }> {
	const u = requireUserStrict();
	const { repo: r } = await findManagedRepo(u, id);
	if (r.userId !== u.id) error(403, 'Only the owner can browse this repository');
	if (!auth.isRecentlyVerified()) return { confirm: true };
	if (!r.initialized) error(409, 'The repository has not been initialized yet');

	if (running.has(u.id)) error(429, 'Another listing is still running – try again in a moment');
	running.add(u.id);
	try {
		return { result: await run(backendOf(r), r.path) };
	} catch (e) {
		if (e instanceof BrowseError) error(400, e.message);
		throw e;
	} finally {
		running.delete(u.id);
	}
}

export const listArchives = command(v.object({ repoId, password }), ({ repoId, password }) =>
	browse(repoId, (b, path) => b.archives(path, password))
);

export const listArchiveDir = command(
	v.object({ repoId, password, archive, dir }),
	({ repoId, password, archive, dir }) =>
		browse(repoId, (b, path) => b.listDir(path, password, archive, dir))
);
