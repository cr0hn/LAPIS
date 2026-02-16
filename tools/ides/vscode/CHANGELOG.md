# Changelog

All notable changes to the "LAPIS" VS Code extension will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.1.0] - 2025-02-16

### Added

- Initial release.
- Syntax highlighting for all LAPIS sections: `[meta]`, `[types]`, `[ops]`, `[webhooks]`, `[errors]`, `[limits]`, `[flows]`.
- Highlighting for HTTP methods (GET, POST, PUT, PATCH, DELETE).
- Highlighting for scalar types (str, int, float, bool, date, datetime, file, any).
- Highlighting for annotations (@since, @deprecated, @ops, @query, @header, @path, @body).
- Highlighting for operation modifiers (+paginated, +deprecated, +idempotent, +stream).
- Highlighting for input (`>`), output (`<`), trigger (`!`), error field (`~`), and condition (`?`) markers.
- Highlighting for inline objects, enum definitions, and type references.
- Highlighting for flow chains with arrows (`->`), branches (`|`), loops (`*`), and waits (`...`).
- Highlighting for rate limits, quotas, size limits, scopes, and plan blocks.
- Comment support (`#`).
- Language configuration with bracket matching, auto-closing pairs, and folding.
- File association for `.lapis` extension.
