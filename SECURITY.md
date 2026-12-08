# Security and privacy

Umi Storeroom stores information about physical possessions. Depending on what you enter, that data can reveal medications, food habits, residence patterns, and other private details.

## Deployment

The default web and MCP listeners bind to loopback. If you expose them beyond the local machine:

- put them behind HTTPS;
- require authentication at the reverse proxy and/or MCP layer;
- use a high-entropy MCP bearer token;
- restrict network access where practical;
- keep `instance/`, photo storage, database files, `.env`, and secret files outside version control.

The optional secret-path MCP endpoint exists for clients that cannot send an Authorization header. Treat the path secret as a credential; it is not a substitute for TLS or sensible network access controls.

## Reporting

If you find a security issue, open a GitHub security advisory for the repository rather than posting credentials or sensitive reproduction data in a public issue.
