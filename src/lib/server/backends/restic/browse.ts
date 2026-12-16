import {
	MAX_ENTRIES,
	type Archive,
	type DirListing,
	type Entry,
	type EntryType
} from '#lib/browse.js';
import { isoTime, parseJson, runTool } from '../run.js';

/**
 * Read-only access with the repository password, which restic reads from stdin. The files on
 * disk use the layout of restic's local backend (see ./server), so restic opens the directory
 * directly. `--no-lock`, as the app may not write to the repository and a backup may be running.
 */
function restic(
	path: string,
	password: string,
	args: string[],
	onLine?: (l: string) => boolean | void
) {
	return runTool({
		command: 'restic',
		args: ['--repo', path, '--no-lock', '--no-cache', '--json', '--quiet', ...args],
		password: { fd: 0, value: password },
		repoPath: path,
		knownErrors: [
			// exit code 12 since restic 0.17
			[12, 'Wrong password'],
			[/wrong password/i, 'Wrong password'],
			[/no matching id found|invalid id/i, 'Snapshot not found']
		],
		onLine
	});
}

interface Snapshot {
	id: string;
	short_id?: string;
	time: string;
	hostname?: string;
	paths?: string[];
}

export async function archives(path: string, password: string): Promise<Archive[]> {
	const snapshots = parseJson<Snapshot[]>(await restic(path, password, ['snapshots'])) ?? [];
	return snapshots
		.map((s) => ({
			id: s.id,
			name: s.short_id ?? s.id.slice(0, 8),
			time: isoTime(s.time) ?? '',
			hostname: s.hostname,
			paths: s.paths
		}))
		.sort((a, b) => b.time.localeCompare(a.time));
}

interface Node {
	struct_type?: string;
	message_type?: string;
	name: string;
	type: string;
	path: string;
	size?: number;
	mtime?: string;
}

const types: Record<string, EntryType> = { dir: 'dir', file: 'file', symlink: 'link' };

/** `restic ls <snapshot> <dir>` lists the directory itself and its direct children. */
export async function listDir(
	path: string,
	password: string,
	snapshot: string,
	dir: string[]
): Promise<DirListing> {
	const dirPath = '/' + dir.join('/');
	const parentOf = (p: string) => p.slice(0, p.lastIndexOf('/')) || '/';
	const entries: Entry[] = [];
	let truncated = false;

	await restic(path, password, ['ls', '--', snapshot, dirPath], (line) => {
		const node = parseJson<Node>(line);
		if ((node?.struct_type ?? node?.message_type) !== 'node' || !node) return;
		if (node.path === dirPath || parentOf(node.path) !== dirPath) return;
		entries.push({
			name: node.name,
			type: types[node.type] ?? 'other',
			size: node.size ?? 0,
			mtime: isoTime(node.mtime)
		});
		if (entries.length > MAX_ENTRIES) {
			truncated = true;
			return false;
		}
	});

	return { entries: entries.slice(0, MAX_ENTRIES), truncated };
}
