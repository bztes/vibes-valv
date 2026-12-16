import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

/** A failure to show the user as is, e.g. a wrong password. */
export class BrowseError extends Error {}

const TIMEOUT_MS = 5 * 60_000;

interface RunOptions {
	/** `borg` or `restic`, looked up in PATH */
	command: string;
	args: string[];
	env?: Record<string, string>;
	/**
	 * The repository password and where the tool reads it: stdin (fd 0) or an extra pipe (fd 3).
	 * Never put into arguments or the environment, which other processes could read, and never
	 * logged.
	 */
	password: { fd: 0 | 3; value: string };
	/** the repository's path on the server, kept out of error messages */
	repoPath: string;
	/** Failures with a message for the user: matched against the exit code or stderr. */
	knownErrors: [match: number | RegExp, message: string][];
	/**
	 * Called for each line of stdout. Return `false` to stop the tool (e.g. enough output).
	 * Without it, the whole of stdout is returned.
	 */
	onLine?: (line: string) => boolean | void;
}

/**
 * Runs a backup tool read-only on a repository. HOME is an empty temporary directory, deleted
 * afterwards, so no cache, key or config of the tool outlives the call; the tools are also told
 * not to cache. Only PATH and the locale are passed on from the app's environment.
 *
 * Returns stdout if no `onLine` was given; throws `BrowseError` if the tool fails.
 */
export async function runTool(o: RunOptions): Promise<string> {
	const home = await mkdtemp(join(tmpdir(), 'valv-browse-'));
	let result;
	try {
		result = await spawnTool(o, home);
	} finally {
		await rm(home, { recursive: true, force: true });
	}

	const { code, stderr, stopped, output } = result;
	if (code === 0 || stopped) return output;
	for (const [match, message] of o.knownErrors) {
		if (typeof match === 'number' ? code === match : match.test(stderr)) {
			throw new BrowseError(message);
		}
	}
	console.error(`[browse] ${o.command} ${o.args[0]} failed (${code}): ${stderr}`);
	const last = stderr.split('\n').filter(Boolean).at(-1) ?? 'unknown error';
	throw new BrowseError(last.replaceAll(o.repoPath, 'the repository').replace(/^Fatal: /, ''));
}

function spawnTool(o: RunOptions, home: string) {
	return new Promise<{ code: number | null; stderr: string; stopped: boolean; output: string }>(
		(resolve, reject) => {
			const child = spawn(o.command, o.args, {
				env: {
					PATH: process.env.PATH ?? '/usr/bin:/bin',
					LANG: 'C.UTF-8',
					HOME: home,
					...o.env
				},
				stdio: [o.password.fd === 0 ? 'pipe' : 'ignore', 'pipe', 'pipe', 'pipe']
			});

			let stopped = false;
			let timedOut = false;
			let stderr = '';
			let output = '';
			const timer = setTimeout(() => {
				timedOut = stopped = true;
				child.kill('SIGTERM');
			}, TIMEOUT_MS);

			child.on('error', (e: NodeJS.ErrnoException) => {
				clearTimeout(timer);
				reject(
					e.code === 'ENOENT' ? new BrowseError(`${o.command} is not installed on the server`) : e
				);
			});

			// the password, then EOF
			const secret = child.stdio[o.password.fd] as NodeJS.WritableStream | null;
			secret?.on('error', () => {}); // the tool may exit without reading it
			secret?.end(o.password.fd === 0 ? `${o.password.value}\n` : o.password.value);
			// fd 3 is unused when the password goes to stdin
			if (o.password.fd === 0) (child.stdio[3] as NodeJS.WritableStream | null)?.end();

			child.stderr!.on('data', (chunk: Buffer) => {
				stderr = (stderr + chunk.toString()).slice(-4000);
			});

			const lines = createInterface({ input: child.stdout!, crlfDelay: Infinity });
			lines.on('line', (line) => {
				if (stopped || !line) return;
				if (!o.onLine) output += line + '\n';
				else if (o.onLine(line) === false) {
					stopped = true;
					child.kill('SIGTERM');
				}
			});

			child.on('close', (code) => {
				clearTimeout(timer);
				if (timedOut) reject(new BrowseError(`${o.command} took too long`));
				else resolve({ code, stderr: stderr.trim(), stopped, output });
			});
		}
	);
}

/** Parses JSON output, `undefined` for anything else (e.g. a log message). */
export function parseJson<T>(text: string): T | undefined {
	try {
		return JSON.parse(text) as T;
	} catch {
		return undefined;
	}
}

/** A time printed by a tool as ISO date, `null` if missing or invalid. */
export function isoTime(t: string | undefined) {
	const d = t ? new Date(t) : null;
	return d && !isNaN(d.getTime()) ? d.toISOString() : null;
}
