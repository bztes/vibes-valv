/**
 * Browsing the archives (borg) or snapshots (restic) of a repository. Shared with the browser;
 * the server side is `archives` and `listDir` of each backend.
 */

export interface Archive {
	/** what `listDir` takes: the archive name (borg) or the snapshot id (restic) */
	id: string;
	name: string;
	/** ISO date */
	time: string;
	hostname?: string;
	/** directories that were backed up (restic) */
	paths?: string[];
}

export type EntryType = 'dir' | 'file' | 'link' | 'other';

export interface Entry {
	name: string;
	type: EntryType;
	size: number;
	/** ISO date; null for directories that only exist as parents of backed-up paths */
	mtime: string | null;
	/** symlink target, if the backend reports it */
	target?: string;
}

export interface DirListing {
	entries: Entry[];
	/** there were more than `MAX_ENTRIES` entries */
	truncated: boolean;
}

/** Most entries of one directory sent to the browser. */
export const MAX_ENTRIES = 5000;

/** A path inside an archive as its segments, `[]` = the root. */
export const isSafeSegment = (s: string) =>
	s.length > 0 && s.length <= 4096 && s !== '.' && s !== '..' && !/[/\0]/.test(s);

const collator = new Intl.Collator(undefined, { numeric: true });

/** Directories first, then by name. */
export function sortEntries(entries: Entry[]) {
	return entries.sort(
		(a, b) =>
			Number(b.type === 'dir') - Number(a.type === 'dir') || collator.compare(a.name, b.name)
	);
}
