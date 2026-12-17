# Security policy

## Scope

This policy covers FOSSIL V1 on Gno.land, its web client, and the build and
verification tools in this repository. Please identify the exact commit or
deployed realm involved. Reports about older releases are useful if the issue
still affects V1 or the current default branch.

The mainnet package is in `mainnet/`. The `realm/` directory is the local
test variant. The web client is read-only on mainnet and Onyx. That restriction
does not prevent direct calls to a public realm.

## Report a vulnerability privately

Open [Security](https://github.com/mistersuika/fossil-gno/security) and choose
**Report a vulnerability**. If the private reporting option is unavailable,
open a public issue asking only for a private contact channel. Wait for a
private channel before sending technical details.

Do not disclose a suspected vulnerability in a public issue, pull request,
discussion, commit, or screenshot. Never send private keys, seed phrases,
wallet exports, reveal files, vote salts, passphrases, session cookies, or
access tokens. Use synthetic values and redact identifying information.

A useful report includes the following details.

- Affected component, commit, network and realm, where applicable
- Expected and observed behavior, prerequisites and potential impact
- Minimal reproduction using a local environment and fictional accounts
- Relevant browser, wallet, Node.js or Gno versions
- Sanitized evidence and any suggested mitigation

Flag suspected loss of funds, unauthorized signatures, disclosure of sealed
votes or compromised release artifacts as urgent. If a credential was exposed,
revoke or rotate it with its issuer immediately. Removing a file from Git does
not invalidate the credential.

## Safe testing

Use the Design Lab for simulated web flows and an isolated local Gno
environment for contract tests. Use only accounts you control and fictional
funds. Do not send transactions on public networks for testing, access other
people's data, disrupt services or test third-party infrastructure without
authorization. Stop if a test reveals real user data.

## Coordinated disclosure

Please allow time for private triage and remediation before publishing details.
Maintainers should acknowledge the report privately, assess affected versions
and user risk, and coordinate a fix or mitigation and disclosure with the
reporter. A source change alone does not update a deployed realm. Any advisory
should distinguish the live deployment from fixes available in source.

## Before contributing

Review the staged diff and scan for credentials before pushing. Ignore rules
only cover untracked files. Keep local settings, browser captures, wallet
material and generated builds outside commits. Run the checks in the
[README](README.md) for the components you change.
