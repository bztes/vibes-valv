/** Where to go after signing in: carried along as `?to=`. */

/** Only paths of this app, so `?to=` can't send anyone elsewhere. */
export const safeNext = (to: string | null | undefined) =>
	to && to.startsWith('/') && !to.startsWith('//') && !to.startsWith('/\\') ? to : '/';

/** `path`, carrying `next` along as `?to=` unless that is just the start page. */
export const withNext = (path: string, next: string) =>
	next === '/' ? path : `${path}?to=${encodeURIComponent(next)}`;
