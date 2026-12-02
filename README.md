# HavenKey Property Management

The public homepage is `index.html`. The landlord portal uses the PHP API and a MySQL/MariaDB database that you can manage in phpMyAdmin. Do not open the HTML file directly: use the PHP server so the API and session cookies work.

## Set up MySQL in phpMyAdmin

1. Start MySQL/MariaDB and open phpMyAdmin.
2. Create a database named `havenkey` with the `utf8mb4_unicode_ci` collation.
3. Select `havenkey`, open **Import**, choose `database/schema.sql`, and import it.
4. The local PHP defaults are MySQL at `127.0.0.1:3306`, database `havenkey`, username `root`, and a blank password. For a different account/server, set `HAVENKEY_DB_HOST`, `HAVENKEY_DB_PORT`, `HAVENKEY_DB_NAME`, `HAVENKEY_DB_USER`, and `HAVENKEY_DB_PASSWORD` in the PHP process environment.

The app also ensures the tables exist when its API is first called. If MySQL reports access denied or cannot connect, check that its service is running and that the connection settings match your phpMyAdmin server.

## Run locally

Requirements: PHP 7.4 or newer with `pdo_mysql` enabled, plus a running MySQL/MariaDB server.

From this folder, run:

```powershell
php -S 127.0.0.1:8000
```

Then open `http://127.0.0.1:8000`.

## Mobile money payments

The FCFA 15,000 site visit and verification fee can be sent by MTN MoMo to `675014338` or Orange Money to `698501831`. After sending payment, the landlord enters the transaction reference in the portal. The request remains pending until an administrator checks the payment and confirms it. These are manual transfers; the site does not initiate or automatically verify mobile money payments.

## First administrator

1. Register a landlord account through the portal.
2. From this folder, promote that account using its username:

```powershell
php promote-admin.php yourusername
```

3. Sign out and sign back in. The administrator can then review payment references and verify property requests.

New public registrations are always landlord accounts. Administrators review submitted mobile money references and verify payments before landlords can send property requests.

## Database-backed features

The API persists landlord accounts, profile details, and property requests in MySQL. Passwords are stored as hashes; sessions use HTTP-only cookies and state-changing requests require a CSRF token. Mobile money payment references require administrator verification. Tenant billing, automatic payment processing, and messaging are not enabled in this backend.

The earlier `havenkey.sqlite` file is not used by the MySQL configuration. It is left in place as a backup and is not automatically migrated.
