# Contributing to LAPIS

Thank you for your interest in contributing to LAPIS. This document provides guidelines and information to help you get started.

## Table of Contents

- [How Can I Contribute?](#how-can-i-contribute)
- [Reporting Issues](#reporting-issues)
- [Suggesting Enhancements](#suggesting-enhancements)
- [Submitting Changes](#submitting-changes)
- [Spec Change Process](#spec-change-process)
- [Translations](#translations)
- [Style Guide](#style-guide)
- [Code of Conduct](#code-of-conduct)

## How Can I Contribute?

There are several ways to contribute to LAPIS, regardless of your background:

- **Report bugs or inconsistencies** in the specification
- **Suggest enhancements** to the format or new sections
- **Translate** the specification into additional languages
- **Build tooling** (converters, validators, syntax highlighters)
- **Write about LAPIS** or create educational content
- **Review pull requests** and provide feedback

## Reporting Issues

Before creating an issue, please check if a similar issue already exists.

When reporting a bug or inconsistency in the specification:

1. Use a clear, descriptive title.
2. Describe the issue in detail, referencing the specific section of the spec.
3. If applicable, provide an example showing the problem.
4. Suggest a fix if you have one in mind.

## Suggesting Enhancements

Enhancement suggestions are welcome. When proposing a change:

1. Explain the **problem** the enhancement solves, not just the solution.
2. Describe the **use case** that motivated the suggestion.
3. Consider the **trade-offs**, especially regarding token efficiency. LAPIS is token-minimal by design; any addition must justify its cost.
4. If possible, provide a before/after example showing the impact.

## Submitting Changes

### For spec changes

1. Fork the repository.
2. Create a branch from `main` (`git checkout -b spec/your-change`).
3. Make your changes to the relevant spec files.
4. If the change affects both language versions, update all of them.
5. Open a pull request with a clear description of the change and its rationale.

### For tooling contributions

1. Fork the repository.
2. Create a branch from `main` (`git checkout -b tool/your-tool`).
3. Include tests and documentation.
4. Open a pull request.

### Pull request guidelines

- Keep PRs focused. One logical change per PR.
- Write a clear description explaining **what** changed and **why**.
- Reference any related issues.
- Be responsive to review feedback.

## Spec Change Process

Changes to the LAPIS specification follow a structured process:

1. **Proposal.** Open an issue describing the change, its motivation, and its impact on token counts.
2. **Discussion.** The community discusses the proposal. Feedback is incorporated.
3. **Draft PR.** A pull request with the actual spec changes is submitted.
4. **Review.** The PR is reviewed for correctness, consistency, and adherence to LAPIS design principles.
5. **Merge.** Once approved, the change is merged and the spec version is updated accordingly.

### Design principles to keep in mind

Every spec change is evaluated against these principles:

- **Does it reduce or maintain token count?** Changes that increase token usage need a strong justification.
- **Is it LLM-friendly?** The format must remain natural for LLMs to parse.
- **Is it human-readable?** A human should understand it without consulting documentation.
- **Is it convertible from OpenAPI?** Automatic conversion must remain feasible.
- **Does it avoid semantic loss?** All information an LLM needs must be preserved.

## Translations

Translating the specification into new languages helps LAPIS reach a broader audience. If you want to contribute a translation:

1. Use `spec.en.md` as the source of truth.
2. Name the file `spec.<lang>.md` (e.g., `spec.fr.md`, `spec.de.md`).
3. Translate using equivalent idiomatic expressions, not word-for-word translations.
4. Keep all code examples, syntax definitions, and EBNF grammar untranslated.
5. Open a PR referencing the English version you translated from.

## Style Guide

### Specification documents

- Use clear, concise language.
- One sentence per concept where possible.
- Code examples should be self-explanatory.
- Tables for structured information, prose for explanations.
- Maintain consistent terminology throughout.

### Commit messages

- Use the imperative mood ("Add section" not "Added section").
- Keep the first line under 72 characters.
- Reference issues when relevant (`Fixes #12`).

## Code of Conduct

This project follows the [Contributor Covenant Code of Conduct](CODE_OF_CONDUCT.md). By participating, you are expected to uphold this code. Please report unacceptable behavior by opening an issue.

---

Thank you for helping make LAPIS better.
