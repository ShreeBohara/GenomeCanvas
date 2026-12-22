# Security

## Supported versions

Only version 2 is maintained. Version 1 (tag `v1.0.0`, branch `legacy`) is
frozen and receives no fixes.

## Reporting a vulnerability

Please report privately through GitHub: open the repository's **Security** tab and
choose **Report a vulnerability**. Do not open a public issue for a security
problem.

If private reporting is not available, open a public issue that asks for a
private contact and contains no details of the problem.

You can expect an acknowledgement within seven days. Fixes are released as soon
as they are ready, and reporters are credited unless they ask not to be.

## Scope

GenomeCanvas is a static app, one small Worker that serves it and its data
files, and a pipeline that builds those files. It has no user accounts, no
database and no model service. Reports about these are especially welcome: what
a crafted address or data file can make the app show or run, how the Worker
handles paths and byte ranges, the workflows that publish and the secrets they
use, and any leaked secret.
