// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
import type { User } from '#lib/server/db/schema.js';
import type { CurrentSession } from '#lib/server/auth.js';

declare global {
	namespace App {
		interface Locals {
			/** the signed-in user, if any */
			user: User | null;
			/** the session cookie's session, if valid */
			session: CurrentSession | null;
		}
	}
}

export {};
