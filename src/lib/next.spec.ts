import { describe, expect, it } from 'vitest';
import { safeNext, withNext } from './next.js';

describe('safeNext', () => {
	it('keeps paths of this app', () => {
		expect(safeNext('/repos/abc?tab=keys')).toBe('/repos/abc?tab=keys');
	});

	it.each([null, undefined, '', 'https://evil.test', '//evil.test', '/\\evil.test', 'repos'])(
		'falls back to / for %s',
		(to) => {
			expect(safeNext(to)).toBe('/');
		}
	);
});

describe('withNext', () => {
	it('leaves out the start page', () => {
		expect(withNext('/login', '/')).toBe('/login');
	});

	it('carries other pages along', () => {
		expect(withNext('/login', '/admin/users?x=1')).toBe('/login?to=%2Fadmin%2Fusers%3Fx%3D1');
	});
});
