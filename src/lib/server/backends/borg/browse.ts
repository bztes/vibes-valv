import {
	MAX_ENTRIES,
	type Archive,
	type DirListing,
	type Entry,
	type EntryType
} from '#lib/browse.js';
import { isoTime, parseJson, runTool } from '../run.js';

/**
 * Read-only access with the passphrase of a repokey repository. `--bypass-lock`, as the
 * app may not write to the repository and a backup may be running; the passphrase goes through
 * BORG_PASSPHRASE_FD.
 */
const ENV = {
	BORG_PASSPHRASE_FD: '3',
	// HOME is a fresh directory each time, so borg's record of known repositories is always empty
	BORG_UNKNOWN_UNENCRYPTED_REPO_ACCESS_IS_OK: 'yes',
	BORG_RELOCATED_REPO_ACCESS_IS_OK: 'yes',
	BORG_DISPLAY_PASSPHRASE: 'no'
};

function borg(
	path: string,
	password: string,
	args: string[],
	onLine?: (l: string) => boolean | void
) {
	return runTool({
		command: 'borg',
		args: ['list', '--bypass-lock', ...args],
		env: ENV,
		password: { fd: 3, value: password },
		repoPath: path,
		knownErrors: [
			[/passphrase .* is incorrect/i, 'Wrong password'],
			[
				/key file .* not found/i,
				'The key of this repository is stored on the client (keyfile mode), so it can’t be browsed here'
			]
		],
		onLine
	});
}

export async function archives(path: string, password: string): Promise<Archive[]> {
	// borg prints times in the server's time zone, without offset
	const parsed = parseJson<{ archives?: { name: string; start?: string; time?: string }[] }>(
		await borg(path, password, ['--json', path])
	);
	return (parsed?.archives ?? [])
		.map((a) => ({ id: a.name, name: a.name, time: isoTime(a.start ?? a.time) ?? '' }))
		.sort((a, b) => b.time.localeCompare(a.time));
}

interface Item {
	type: string;
	path: string;
	size?: number;
	mtime?: string;
	linktarget?: string;
}

const types: Record<string, EntryType> = { d: 'dir', '-': 'file', l: 'link' };

/**
 * borg can only list an archive recursively, so this goes through everything below `dir` and
 * keeps its direct children. Parents of backed-up paths (e.g. `home` for `borg create /home/me`)
 * aren't items of their own and show up as plain directories.
 */
export async function listDir(
	path: string,
	password: string,
	archive: string,
	dir: string[]
): Promise<DirListing> {
	const prefix = dir.join('/');
	const children = new Map<string, Entry>();
	let truncated = false;

	await borg(
		path,
		password,
		// `--` so that neither the archive name nor the path can be taken for an option
		['--json-lines', '--', `${path}::${archive}`, ...(prefix ? [prefix] : [])],
		(line) => {
			const item = parseJson<Item>(line);
			if (!item?.path) return;
			const p = item.path.replace(/^\/+/, '');
			if (prefix && !p.startsWith(prefix + '/')) return;
			const rest = prefix ? p.slice(prefix.length + 1) : p;
			const slash = rest.indexOf('/');
			const name = slash < 0 ? rest : rest.slice(0, slash);
			if (!name) return;

			if (slash < 0) {
				children.set(name, {
					name,
					type: types[item.type] ?? 'other',
					size: item.size ?? 0,
					mtime: isoTime(item.mtime),
					...(item.linktarget ? { target: item.linktarget } : {})
				});
			} else if (!children.has(name)) {
				children.set(name, { name, type: 'dir', size: 0, mtime: null });
			}
			if (children.size > MAX_ENTRIES) {
				truncated = true;
				return false;
			}
		}
	);

	return { entries: [...children.values()].slice(0, MAX_ENTRIES), truncated };
}
