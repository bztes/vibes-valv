// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
import type { AuthLocals } from '@bztes/vibes-pwdless/server';
import type { SessionUser } from '#lib/server/auth.js';

declare global {
	namespace App {
		// `user`: the signed-in user, if any; `session`: the session cookie's session, if valid
		// eslint-disable-next-line @typescript-eslint/no-empty-object-type
		interface Locals extends AuthLocals<SessionUser> {}
	}
}

export {};
