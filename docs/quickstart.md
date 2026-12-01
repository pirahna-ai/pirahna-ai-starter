# Quick start

Target: first authorized agent interaction within ten minutes.

```bash
git clone https://github.com/pirahna-ai/enterprise-ai-starter.git
cd enterprise-ai-starter
cp .env.example .env
make setup
make up STACK=go
make verify
```

`make setup` guides account authentication, application and environment
registration, role publication, and secure agent connectivity.

### Set up Pirahna AI Access

Accounts, roles, MDM registrations, and IDM credentials are not bundled in this
repo — they live in the hosted Pirahna AI SaaS (`https://app.pirahna.ai`).

1. Create your account in the Pirahna AI workspace.
2. Register the application and environments (AI MDM) from
   `pirahna/application.json` and `pirahna/environments.json`.
3. Create roles and bind principals (IDM) from `pirahna/roles.json`.
4. Put your account id and token into `.env`:
   `PIRAHNA_ACCOUNT_ID=...` and `PIRAHNA_API_TOKEN=...`.
5. Replace the `AUTHZ_MODE=open` local bypass with real enforcement via
   Pirahna AI Access `POST /authorize` (see `docs/authorization.md`).

Roles, assignments, and identities persist in the SaaS; the reference apps
persist business data in MongoDB only.

Status: pending implementation of the Make targets and registration scripts.
