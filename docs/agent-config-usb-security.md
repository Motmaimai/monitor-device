# Agent configuration recovery and protected operations

## Configuration

The service repairs configuration before starting HTTP/background work. Missing, empty,
whitespace, BOM-prefixed and invalid JSON are handled explicitly. A valid machine-wide
backup is preferred; otherwise the build's DEFAULT_SERVER is used with USB management off.
Valid primary fields are retained when recovering missing server information. Malformed
primary files are copied to uniquely named `.corrupt-*` evidence files before replacement.
ACL/disk I/O errors remain visible instead of silently discarding configuration.

Writes use a unique temporary file, flush its contents, then rename it over the primary.
Only valid configuration is backed up. This reduces partial writes; it is not a guarantee
against every filesystem/power failure. The configured default server still needs to match
the deployment. A backup cannot recover identity that was never saved.

## USB management

USB management is **off unless `usbManagementEnabled` is explicitly true**. Older lockUSB
flags do not opt a machine into the new control. When off, the watcher does not start and
storage devices are not automatically denied. When on, existing per-device strict USB
approval rules remain in force; HID, hubs and other excluded devices remain outside scope.

The Agent panel switch asks for **Client Password**, stored as the existing server Setting
`client_password`. Both enable and disable require online server verification. Passwords
are not persisted in agent config or passed to command-line arguments. Failed/offline
verification leaves the previous mode unchanged. Non-admin settings clients cannot read
or alter client security password fields. `password_device` remains a separate setting.

Disabling management stops the watcher and attempts to enable only the storage instances
this version recorded disabling. Failed restores remain tracked, are retried during the
periodic sync, and show a warning in the Agent panel. Devices disabled by older versions
without ownership records or by another security product are not blindly enabled.

## Uninstall

Uninstall and upgrade no longer require Client Password or a server connection.
Standard Windows elevation requirements and service cleanup remain unchanged.
USB management mode changes still require online Client Password verification.

## Contracts and validation

- Backend `POST /api-public/agent-security/verify`: `{ password, operation }`, operations
  `usb-enable`, `usb-disable`; returns authorization only, never the password.
- Local `POST /security/authorize`: loopback clients only; server check before USB mutation.
- Config/status expose boolean USB management state and pending restoration warning.
- Desktop IPC validates sender/arguments and passes credentials only to the local service.
- Backend password attempts are throttled per IP/process; multiple instances need shared
  rate-limit infrastructure if deployed beyond the current topology.

Tests use temporary config, fake server responses and fake PnP actions.
Installer hook compilation does not execute installation or removal.
