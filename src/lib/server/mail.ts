/**
 * Emails from Valv: notifications and secrets (sign-in links, confirmation codes), sent through
 * the mail server set under Settings. Without one, or when sending fails, secrets go to the log
 * so an admin can always get in.
 */
import { createTransport, type Transporter } from 'nodemailer';
import { getSetting, type SmtpSettings } from './settings.js';

type Recipient = { email: string; name: string };

const smtpOptions = (c: SmtpSettings) => ({
	host: c.host,
	port: c.port,
	secure: c.secure,
	// with a login, STARTTLS is a must: the password never goes out in clear text
	requireTLS: !c.secure && !!c.username,
	auth: c.username ? { user: c.username, pass: c.password } : undefined,
	connectionTimeout: 15_000
});

/** A readable message for a failed connection or delivery. */
export function smtpError(e: unknown): string {
	// connection errors to several addresses come as an AggregateError without a message
	if (e instanceof AggregateError && !e.message && e.errors.length) return smtpError(e.errors[0]);
	const err = e as { code?: string; responseCode?: number; response?: string; message?: string };
	if (err.code === 'EAUTH') return 'The mail server rejected the login';
	if (err.code === 'ECONNECTION' || err.code === 'ETIMEDOUT' || err.code === 'ESOCKET')
		return `Could not reach the mail server (${err.message})`;
	if (err.responseCode && err.response) return `The mail server refused: ${err.response}`;
	return err.message ?? 'Sending failed';
}

/** A one-off connection, e.g. to test settings before saving them. */
export const smtpTransport = (c: SmtpSettings) => createTransport(smtpOptions(c));

/** The mail server for Valv's emails, or null: secrets then go to the log. */
export const mailServer = () => getSetting('smtp');

/** Reused while the settings stay the same, so the connection is too. */
let pooled: { key: string; transport: Transporter } | undefined;

function transportFor(c: SmtpSettings) {
	const key = JSON.stringify(c);
	if (pooled?.key !== key) {
		pooled?.transport.close();
		pooled = { key, transport: createTransport({ ...smtpOptions(c), pool: true }) };
	}
	return pooled.transport;
}

/** Sends an email through the configured mail server. Throws when there is none or it fails. */
export async function sendMail(
	to: string,
	subject: string,
	text: string,
	server?: SmtpSettings | null
) {
	const c = server === undefined ? await mailServer() : server;
	if (!c) throw new Error('No mail server configured (Settings → Email)');
	await transportFor(c).sendMail({
		from: c.from,
		to,
		subject: `[Valv] ${subject}`,
		text
	});
}

async function send(to: Recipient, subject: string, text: string, server?: SmtpSettings | null) {
	try {
		await sendMail(to.email, subject, `Hi ${to.name},\n\n${text}\n\n— Valv`, server);
		return true;
	} catch (e) {
		console.error('Could not send email:', e instanceof Error ? e.message : e);
		return false;
	}
}

/**
 * Emails a user a secret. Without a mail server or when sending fails, `logLine` goes to the log.
 * Pass `server` when the caller already read it.
 */
export async function mailSecret(
	to: Recipient,
	subject: string,
	text: string,
	logLine: string,
	server?: SmtpSettings | null
): Promise<'email' | 'log'> {
	const c = server === undefined ? await mailServer() : server;
	if (c && (await send(to, subject, text, c))) return 'email';
	console.log(logLine);
	return 'log';
}

/** Tells the old address that the account's email was changed (best effort). */
export async function mailEmailChanged(to: Recipient, newEmail: string) {
	const c = await mailServer();
	if (!c) return;
	await send(
		to,
		'Your email address was changed',
		`the email address of your Valv account was changed to ${newEmail}. Sign-in links now go there.\n\nIf this wasn't you, ask an administrator to check your account.`,
		c
	);
}
