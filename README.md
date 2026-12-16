# Valv

Self-hosted web interface for backup repositories using [Borg](https://www.borgbackup.org/) (over SSH) and [restic](https://restic.net/) (REST backend over HTTP).

> This project is vibe-coded and in beta. It is not intended for production use yet.

- Multiple users with their own repositories and keys; the first account becomes administrator
- Storage limit per user, quota and append-only mode per repository or key
- Size, last backup and connection log per repository
- Notifications via email or webhook (e.g. [ntfy](https://ntfy.sh)) for missing backups or nearly full quotas

## Quick start

Download [compose.yaml](compose.yaml) and [.env.example](.env.example) as `.env` next to it, adjust `.env` (all options are described there), then:

```sh
docker compose up -d
```

- Web interface: open `ORIGIN` and create the first account (the administrator) there
- Borg: SSH on port `2222`
- restic: `/restic/` on the web interface port

Put the web interface behind a reverse proxy with TLS that passes the original `Host` header and allows large uploads (nginx: `proxy_set_header Host $host;` and `client_max_body_size 0;`).

Valv only works under `ORIGIN`: sign-in links, notification links and repository URLs point to it, and forms sent from any other URL are rejected with `403`. If the SSH port differs from `2222`, change it under **Settings**.

## Signing in

There are no passwords. Sign in with a passkey (add one under **Account**; needs https or `localhost`) or with a sign-in link sent by email. Set up the mail server under **Settings → Email (SMTP)**; it also sends email notifications. Without one, sign-in links and confirmation codes are written to the log instead: `docker compose logs valv`.

Changing your email or adding and removing passkeys asks you to confirm it's you first, with a passkey or a code sent by email. An administrator can change a user's email, send them a sign-in link, or remove their passkeys when a device is lost.

## Connecting a client

Create a repository, then add a key (Borg: public SSH key, restic: generated credentials).

```sh
# Borg
export BORG_REPO='ssh://borg@backup.example.com:2222/./<repo>'
borg init --encryption=repokey-blake2

# restic (0.17 or later)
export RESTIC_REPOSITORY='rest:https://backup.example.com/restic/<repo>/'
export RESTIC_REST_USERNAME='<key ID>'
export RESTIC_REST_PASSWORD='<key password>'
restic init
```

## Browsing backups

The owner of a repository can look through its archives (Borg) or snapshots (restic) under **Browse**, read-only. It asks you to confirm it's you, then for the repository's password. The password is only passed to `borg`/`restic` on the server for each listing and is never stored: after leaving the tab, or after 15 minutes without use, you enter it again. Borg repositories need a repokey mode (`borg init --encryption=repokey…`), as the key of keyfile mode stays on the client.

For development, see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[AGPL-3.0-or-later](LICENSE)
