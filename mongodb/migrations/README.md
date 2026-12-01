# Migrations

Ordered schema migrations applied by `make setup`. Use sequential, immutable
files, e.g. `001_init.js`, `002_add_index.js`.

Migrations run against the `workflow` database (see `MONGO_URI`). Keep them
idempotent.
