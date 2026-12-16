import { eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { setting } from './db/schema.js';
import { sanitizePermissions, type Permission } from '#lib/permissions.js';

/** Mail server for notifications and Valv's own emails (sign-in links, confirmation codes). */
export interface SmtpSettings {
	host: string;
	port: number;
	/** TLS from the start (port 465); otherwise STARTTLS (port 587) */
	secure: boolean;
	username: string;
	password: string;
	from: string;
}

export interface Settings {
	signupEnabled: boolean;
	/** permissions granted to self-registered accounts, and the default when creating users */
	defaultPermissions: Permission[];
	/** how often repositories are scanned for size / last backup and alerts are evaluated */
	scanIntervalMinutes: number;
	/** borg: public SSH port (host side of the container's port mapping); the host is the web UI's */
	sshPort: number;
	/** none: email notifications fail, sign-in links and confirmation codes go to the server log */
	smtp: SmtpSettings | null;
}

export const defaults: Settings = {
	signupEnabled: true,
	defaultPermissions: ['repo:create'],
	scanIntervalMinutes: 5,
	sshPort: 2222,
	smtp: null
};

export async function getSettings(): Promise<Settings> {
	const rows = await db.select().from(setting);
	const result: Settings = { ...defaults };
	for (const row of rows) {
		if (!(row.key in defaults)) continue;
		(result as unknown as Record<string, unknown>)[row.key] = JSON.parse(row.value);
	}
	result.defaultPermissions = sanitizePermissions(result.defaultPermissions);
	return result;
}

export async function getSetting<K extends keyof Settings>(key: K): Promise<Settings[K]> {
	const [row] = await db.select().from(setting).where(eq(setting.key, key));
	return row ? JSON.parse(row.value) : defaults[key];
}

export async function updateSettings(values: Partial<Settings>) {
	for (const [key, value] of Object.entries(values)) {
		if (value === undefined) continue;
		if (value === null) {
			await db.delete(setting).where(eq(setting.key, key));
			continue;
		}
		const json = JSON.stringify(value);
		await db
			.insert(setting)
			.values({ key, value: json })
			.onConflictDoUpdate({ target: setting.key, set: { value: json } });
	}
}
