# Security

## Reporting a vulnerability

If you find a security vulnerability in ORIONA (server, admin app, mobile app, or contracts), please report it responsibly.

**Do not** open a public GitHub issue for security-sensitive bugs.

**Do** one of the following:

- **Email** — Send details to the maintainers (add your contact email or a security alias here, e.g. `scarlettechnologyvn@gmail.com`).
- **GitHub Security Advisories** — If the repo has “Security” → “Advisory” enabled, use [GitHub’s private vulnerability reporting](https://github.com/blog/536-reporting-security-vulnerabilities) if available.

Include:

- A short description of the issue
- Steps to reproduce
- Impact (e.g. auth bypass, data exposure)
- Suggested fix if you have one

We will acknowledge receipt and work on a fix. We may coordinate disclosure after a patch is available.

## Security-related configuration

- **Secrets** — All secrets (JWT, DB, API keys, blockchain keys) must be in `.env`; never commit them. See [INTEGRATION.md](INTEGRATION.md) and each package’s `.env.example`.
- **Production** — Use a strong `JWT_SECRET`, restrict `CORS_ORIGIN`, set `ADMIN_API_KEY` and `ADMIN_QUERY_KEY` where applicable, and run the server behind HTTPS in production.
