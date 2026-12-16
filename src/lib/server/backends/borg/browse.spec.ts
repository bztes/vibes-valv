import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { archives, listDir } from './browse.js';

const hasBorg = (() => {
	try {
		execFileSync('borg', ['--version']);
		return true;
	} catch {
		return false;
	}
})();

// needs borg; runs in the container image and wherever borg is installed
describe.skipIf(!hasBorg)('browsing a borg repository', () => {
	const password = 'correct horse';
	let dir: string;
	let repo: string;

	beforeAll(async () => {
		dir = await mkdtemp(join(tmpdir(), 'valv-borg-test-'));
		repo = join(dir, 'repo');
		await mkdir(join(dir, 'src/docs/deep'), { recursive: true });
		await writeFile(join(dir, 'src/docs/deep/note.txt'), 'hello');
		await writeFile(join(dir, 'src/top.txt'), 'top level');
		await symlink('top.txt', join(dir, 'src/link'));
		const env = { ...process.env, BORG_BASE_DIR: join(dir, 'base'), BORG_PASSPHRASE: password };
		execFileSync('borg', ['init', '-e', 'repokey-blake2', repo], { env, stdio: 'ignore' });
		// only src/docs/deep is backed up, so "src" and "src/docs" are implicit parents
		execFileSync('borg', ['create', `${repo}::first`, 'src/docs/deep', 'src/top.txt', 'src/link'], {
			cwd: dir,
			env,
			stdio: 'ignore'
		});
	}, 60_000);

	afterAll(() => rm(dir, { recursive: true, force: true }));

	it('lists archives', async () => {
		const list = await archives(repo, password);
		expect(list.map((a) => a.name)).toEqual(['first']);
		expect(new Date(list[0].time).getTime()).not.toBeNaN();
	});

	it('rejects a wrong password', async () => {
		await expect(archives(repo, 'wrong')).rejects.toThrow('Wrong password');
	});

	it('lists one directory level, including implicit parents', async () => {
		const root = await listDir(repo, password, 'first', []);
		expect(root.entries).toEqual([{ name: 'src', type: 'dir', size: 0, mtime: null }]);

		const src = await listDir(repo, password, 'first', ['src']);
		const byName = Object.fromEntries(src.entries.map((e) => [e.name, e]));
		expect(Object.keys(byName).sort()).toEqual(['docs', 'link', 'top.txt']);
		expect(byName['top.txt']).toMatchObject({ type: 'file', size: 9 });
		expect(byName.link).toMatchObject({ type: 'link', target: 'top.txt' });
		expect(byName.docs.type).toBe('dir');

		const deep = await listDir(repo, password, 'first', ['src', 'docs', 'deep']);
		expect(deep.entries.map((e) => e.name)).toEqual(['note.txt']);
	});

	it('reports a missing archive', async () => {
		await expect(listDir(repo, password, 'nope', [])).rejects.toThrow(/does not exist/);
	});
});
