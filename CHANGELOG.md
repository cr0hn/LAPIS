# Changelog

All notable changes to the LAPIS project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-02-16

### Added

- **Core Specification**: Initial draft of the LAPIS v0.1.0 specification.
  - Defined `[meta]`, `[types]`, `[ops]`, `[webhooks]`, `[errors]`, `[limits]`, and `[flows]` sections.
  - Established token-minimal syntax for function signatures and types.
  - Defined EBNF grammar for the format.
- **Comparisons**: Detailed comparison with OpenAPI showing ~80% token reduction.
- **Examples**: Full examples of the "Invoice Service" API in both OpenAPI and LAPIS.
- **Conversion Rules**: Heuristic and deterministic rules for converting OpenAPI 3.x to LAPIS.
- **Documentation**: English (`spec.en.md`) and Spanish (`spec.es.md`) versions of the spec.
