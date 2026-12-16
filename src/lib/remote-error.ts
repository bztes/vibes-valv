/** The message a remote function failed with (`error(status, message)`), if any. */
export const remoteMessage = (e: unknown): string | undefined =>
	(e as { body?: { message?: string } } | null)?.body?.message;
