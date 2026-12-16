import { getRequestEvent } from '$app/server';
import { ORIGIN } from '$app/env/private';

/**
 * The app's URL. From ORIGIN (required in production), never from the Host header, so sign-in
 * links can't be pointed elsewhere. `pnpm dev` without ORIGIN falls back to the request, and to
 * localhost outside of requests (e.g. the scanner).
 */
export function appOrigin() {
	if (ORIGIN) return ORIGIN;
	try {
		return getRequestEvent().url.origin;
	} catch {
		return 'http://localhost:5173';
	}
}
