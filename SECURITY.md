# Security Policy

## Reporting a vulnerability

Do not open a public issue for security-sensitive findings. Report them
privately to the maintainers via the contact listed on the Pirahna AI security
page. Include reproduction steps, affected component, and impact where possible.

## Scope

- The reference starter code in this repository.
- Integration and configuration interfaces under `agent-runtime/`.

Out of scope (handled by the Pirahna AI SaaS security program):

- The Pirahna AI SaaS platform.
- The internally managed agent-runtime engine.
- SaaS account, model, and data-boundary controls.

## Expectations

- Never commit secrets, tokens, or credentials.
- Authorization is enforced server-side; roles and resource ownership supplied
  by a client or agent are never trusted.
- Report data-boundary concerns (what leaves the customer environment) in the
  same way as vulnerabilities.
