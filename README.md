# PolyLink

A university networking application for graduates and lecturers, built with Java 25, Spring Boot and vanilla JavaScript. It supports registry-based enrollment, encrypted direct/group messaging, a career forum, announcements with comments, account settings and email-based recovery. Encryption-key setup is automatic. The interface supports Armenian and English; user-generated content stays in its original language.

Profile editing, education, certificates and managed images are available in HTTP mode; see the [profile API](docs/profile_implementation.md). Messenger, forum, announcement and comment APIs are enabled by default; see the [posts implementation and rollout procedure](docs/posts_implementation.md). See the [documentation index](docs/README.md) for current capabilities and limitations.

## Requirements — Linux and macOS

Install **GNU Make**, a **full JDK 25**, **Python 3.10+**, **OpenSSL/LibreSSL**, and **Docker with Compose**. Have your existing SQL Server database and credentials available. Node.js 22+ and npm are needed only for automated tests.

Run the commands from the project root on Linux or macOS. Use `make help` to list the targets. Setup finds JDK 25 in `JAVA_HOME`, the system path, common Linux/macOS locations or `/usr/libexec/java_home` on macOS. If it cannot find one, install a full JDK 25 or set `JAVA_HOME` and rerun it.

## Run the real application

### 1. Prepare local configuration

```sh
make setup
```

Open the generated **`$HOME/.config/polylink/local.env`** and fill in your existing SQL credentials if they were not discovered. Targets load the configuration when needed. For manual commands, `make env` opens a Bash session with the environment loaded. Run `exit` to return, or use `source tools/local/env.sh` to load it directly in your current Bash or Zsh session.

Setup generates missing HMAC/replay secrets, prepares local TLS files and imports the OpenBao certificate into a JVM truststore while retaining normal Java trust roots. It preserves existing secrets and keeps all private state outside Git. Repeat it safely after switching worktrees; it does not start services or migrate the database.

### 2. Start local encryption infrastructure and email capture

```sh
make infra
make openbao-token
```

The provisioning script initializes **only a fresh local development instance**, unseals it using its saved local operator state, configures Transit, and creates/renews the narrow backend token. Existing Transit keys and data are preserved. Its operator credentials are stored separately in `$HOME/.config/polylink-operator`, never in the application environment.

If the existing `openbao-init.json` is stored elsewhere, use `make openbao-token OPERATOR_DIR=/path/to/operator-state`. An existing instance without saved local operator state may require its three unseal shares. See the [operator runbook](infra/openbao/README.md).

Mail is captured at [http://localhost:8025](http://localhost:8025), not sent to external inboxes.

### 3. Apply migrations explicitly

Run `make db-health` to check the SQL connection with the backend credentials. The migration targets use `DB_USERNAME` and `DB_PASSWORD` from the local configuration by default. Set `MIGRATION_DB_USERNAME` and `MIGRATION_DB_PASSWORD` in your private environment if migrations use a separate SQL account. The selected account needs permissions for the requested operation. Back up your database and stop any old backend before upgrading.

```sh
make migrate-inventory
make migrate-upgrade
```

For an already-created **empty** database, open `make env` and run `./backend/mvnw -f backend/pom.xml compile exec:java -Dexec.mainClass=am.polylink.database.SchemaCommand -Dexec.args=fresh`. An existing database must pass the baseline guard. Upgrade applies and validates all available migrations by default. If historical forum topics or replies exist, run `make migrate-upgrade MIGRATION_TARGET=12` and complete the [reviewed category/timezone backfill](docs/forum_implementation.md#existing-database-upgrade). For historical announcements or comments, stop at `MIGRATION_TARGET=18` for the [reviewed timestamp backfill](docs/posts_implementation.md#existing-database-upgrade-and-historical-review). Application startup never migrates a database. See [schema details](docs/messenger/schema-and-migrations.md).

### 4. Check registry eligibility

Registration accepts email addresses from any domain. Graduates must match their diploma number, first and last names, specialization and study years. Lecturers must sign up with the address recorded in the lecturer registry, match their official names and department, and select a profession. Both roles verify the sign-up address by email. Reference choices load from the database. Import verified lecturer names before enabling real lecturer enrollment. Invitations are retired. Existing admitted accounts keep access.

For synthetic users, use the disposable acceptance suite below; it seeds its own registry data. See [enrollment and operator guidance](docs/registry_enrollment.md) for the API, expiry, recovery and rollout rules.

### 5. Start the app in two terminals

In one terminal at the checkout root, run:

```sh
make backend
```

In another terminal, run:

```sh
make frontend
```

Check [backend health](http://localhost:3004/actuator/health), then open [registration](http://localhost:8001/register.html). `js/config.js` already selects `http` and `http://localhost:3004`. No frontend install/build is needed for manual use; Axios/fonts/styles can still require internet access.

For OpenBao, token or Java TLS errors, follow [local troubleshooting](tools/local/README.md#recovery-reports-service-unavailable).

Use **`localhost` consistently**, rather than mixing it with `127.0.0.1`. Keep the default ports unless you also update the allowed frontend origin and API URL. Stop older app servers occupying ports 3004/8001 so you test this checkout.

## Automated tests

The test script handles dependency installation, a private Python virtual environment, contract/client tests and Maven verification:

```sh
make test
```

For focused SQL/mail/browser acceptance, run `make test-forum`, `make test-posts` or `make test-profile`. For registration/recovery mail diagnostics and the Docker DNS regression, see [SMTP troubleshooting](tools/local/README.md#smtp-timeouts-in-disposable-acceptance-tests).

For the complete disposable SQL/OpenBao/mail/browser acceptance suite:

```sh
make test-full
```

The full and focused acceptance suites need running Docker and SQL credentials allowed to create/drop **disposable** databases. The runner uses `DB_TEST_ADMIN_USERNAME`/`DB_TEST_ADMIN_PASSWORD` when supplied, otherwise your configured migration/runtime credentials. It creates its own temporary services and never migrates the working database. On Linux, Playwright may also request missing system browser libraries; follow its reported dependency instructions.

Use `make test-backend` for Maven verification or `make test-local` for the local tooling unit tests.

## Worktrees and restarting

Each worktree uses its own source code and the same private local configuration. Rerun `make setup` to reconcile paths and certificates. To use a separate local configuration, export `POLYLINK_LOCAL_DIR` to a directory **outside the checkout** before setup.

Stop app servers with Ctrl+C. Keep the database, OpenBao volumes and private local state for the next start. The backend renews its service token while running. After a long shutdown, run `make infra` if the containers are stopped, then `make openbao-token` to renew or replace the token before starting the backend. Existing infrastructure without saved local operator credentials requires an operator-issued replacement.

## Frontend-only demo

To explore the independent mock UI without a backend, set `dataMode: 'mock'` in `js/config.js`, then run `python3 server.py --port 8001` and open [Profile](http://localhost:8001/profile.html). After demo logout, use `demo.alumni@polytechnic.am` or `demo.lecturer@polytechnic.am` with `DemoPass123!`; the fictional verification code is `123456`.

[Developer controls](http://localhost:8001/dev-tools.html) reset the mock dataset and inject demo events. For a new demo enrollment, use `new.graduate@example.com`, names `Demo` / `Graduate`, diploma `DEMO-2025`, the first specialization and years 2021–2025. A lecturer demo uses `new.lecturer@polytechnic.am`, names `Demo` / `Lecturer`, and the first department/profession. Both use code `123456`.

Mock accounts/codes do not authenticate against the real backend. Restore `dataMode: 'http'` before following the real-app instructions.

To check the messenger UI with the static server running, use:

```sh
npm ci --prefix tools/m1
M1_FRONTEND=http://localhost:8001 node tools/m1/messenger-ui.mjs
```

The browser check uses isolated mock data without editing `js/config.js`. It covers group controls, sending, drafts, search, emoji, attachments, themes, sender contrast and mobile layouts. Install Chromium with `npx --prefix tools/m1 playwright install chromium` if needed. Set `M1_ARTIFACT_DIR` to save screenshots.

## Further documentation

Use the [documentation index](docs/README.md) for architecture, API contracts and operator runbooks. Start with [manual checks](docs/manual-checks.md) or [local tooling](tools/local/README.md) for setup troubleshooting.
