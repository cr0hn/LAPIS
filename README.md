<p align="center">
  <img src="assets/lapis.png" alt="LAPIS Logo" width="200">
</p>

<h1 align="center">LAPIS</h1>
<p align="center"><strong>Lightweight API Specification for Intelligent Systems</strong></p>
<p align="center">
  Give your LLM full API knowledge at a fraction of the token cost.
</p>

<p align="center">
  <a href="#why-lapis">Why LAPIS</a> &bull;
  <a href="#at-a-glance">At a Glance</a> &bull;
  <a href="#quick-example">Quick Example</a> &bull;
  <a href="#try-it-online">Try it Online</a> &bull;
  <a href="#specification">Specification</a> &bull;
  <a href="#getting-started">Getting Started</a> &bull;
  <a href="#editor-support">Editor Support</a> &bull;
  <a href="#contributing">Contributing</a>
</p>

<p align="center">
  <a href="https://creativecommons.org/licenses/by/4.0/"><img src="https://img.shields.io/badge/License-CC%20BY%204.0-lightgrey.svg" alt="License: CC BY 4.0"></a>
  <img src="https://img.shields.io/badge/version-0.1.0-blue.svg" alt="Version 0.1.0">
  <img src="https://img.shields.io/badge/status-draft-orange.svg" alt="Status: Draft">
  <a href="https://pypi.org/project/lapis-spec/"><img src="https://img.shields.io/pypi/v/lapis-spec.svg" alt="PyPI"></a>
  <a href="https://cr0hn.github.io/LAPIS/"><img src="https://img.shields.io/badge/Try%20it-Online%20Converter-4f46e5.svg" alt="Online Converter"></a>
</p>


## The Problem

Every time an LLM needs to work with your API, it consumes your OpenAPI spec as context. That spec was designed for code generators and documentation tools, not for language models.

The result:

- **Wasted tokens.** A typical OpenAPI YAML file burns through thousands of tokens on JSON Schema nesting, repeated error definitions, metadata no LLM will ever use (`contact`, `license`, `x-*` extensions), and verbose structural overhead.
- **Wasted money.** Those tokens cost real dollars on every single API call to your LLM provider, whether it is an AI coding assistant, an agent, or a chatbot.
- **Wasted context window.** Tokens spent on boilerplate are tokens *not* spent on your actual prompt, conversation history, or reasoning. The context window is finite, and you are filling it with noise.
- **Worse results.** LLMs reason better with concise, well-structured input. Burying the important information inside deeply nested YAML or JSON makes the model work harder for the same answer.

This is not a theoretical concern. For a mid-size API (11 endpoints, 8 types, webhooks, errors), an OpenAPI YAML spec consumes **~6,500 tokens**. Every time. Whether the LLM is generating a client, debugging a call, or planning a multi-step integration.

## The Solution

LAPIS is a compact, LLM-native API description format. It carries the same semantic information as OpenAPI, but uses **up to 80% fewer tokens**.

| Format              | Estimated Tokens | Ratio vs OpenAPI |
|---------------------|------------------|------------------|
| OpenAPI YAML        | ~6,500           | 1x (baseline)    |
| OpenAPI JSON        | ~8,400           | 1.3x             |
| OpenAPI minified    | ~3,900           | 0.6x             |
| **LAPIS**           | **~1,500**       | **0.23x**        |

LAPIS does not replace OpenAPI. It is the format you **convert to** when the consumer is an LLM. Keep your OpenAPI spec as the source of truth for documentation, code generation, and testing. Use LAPIS when you need an LLM to understand your API quickly and cheaply.

-----

## Why LAPIS

### Spend less, get more

An 80% reduction in tokens means the same API context costs you roughly **one-fifth** of what it costs today. For applications making thousands of LLM calls per day with API context, the savings are substantial.

### Better LLM comprehension

LAPIS is not just smaller. It is **designed for how LLMs read**. The syntax resembles function signatures, the format humans naturally use to describe APIs on whiteboards and in documentation. LLMs parse it faster and reason about it more accurately than deeply nested JSON/YAML schemas.

### More room for what matters

Every token you save on API description is a token you can spend on richer prompts, longer conversation history, or more complex reasoning chains. In a world where context windows are precious, efficiency is not optional.

### Information OpenAPI does not carry

LAPIS actually **adds** context that standard OpenAPI lacks:

- **Workflow flows** that show how operations chain together
- **Trigger conditions** for webhooks (not just the payload shape)
- **Centralized error definitions** instead of duplicates in every operation
- **Rate limits and quotas** as first-class structured data

Your LLM gets a more complete picture of the API in fewer tokens.

-----

## At a Glance

A LAPIS document has up to seven sections:

| Section      | Purpose                                    | Required |
|--------------|--------------------------------------------|----------|
| `[meta]`     | API name, base URL, auth                   | Yes      |
| `[types]`    | Reusable type definitions                  | No       |
| `[ops]`      | API operations (the core)                  | Yes      |
| `[webhooks]` | Push events with trigger conditions        | No       |
| `[errors]`   | Error definitions, declared once           | No       |
| `[limits]`   | Rate limits, quotas, size constraints      | No       |
| `[flows]`    | Multi-step workflow descriptions           | No       |

### Design principles

- **Token-minimal.** Every character earns its place. Target: 70-80% fewer tokens than equivalent OpenAPI YAML.
- **LLM-native.** Designed around how LLMs process text, not for formal parsers.
- **Fully convertible.** OpenAPI 3.x to LAPIS is 100% automatable.
- **Human-readable.** You can read and write it without documentation.
- **No semantic loss.** All information an LLM needs to reason about the API is preserved.

-----

## Quick Example

Here is a real API described in both formats. Same information, different token cost.

### OpenAPI YAML (~310 lines, ~2,700 tokens)

```yaml
openapi: "3.1.0"
info:
  title: Invoice Service
  version: "2.2.0"
  description: >
    API for invoice, customer, and payment management.
  contact:
    name: API Support
    email: support@example.com
  license:
    name: MIT
servers:
  - url: https://api.example.com/v2
security:
  - bearerAuth: []
paths:
  /invoices:
    post:
      operationId: create_invoice
      summary: Creates a new invoice for a customer
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [customer_id, lines]
              properties:
                customer_id:
                  type: string
                lines:
                  type: array
                  items:
                    $ref: "#/components/schemas/InvoiceLine"
                # ... more fields ...
      responses:
        "201":
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/Invoice"
        "400":
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ApiError"
        "401":
          # ... repeated in every operation ...
        "429":
          # ... repeated in every operation ...
# ... hundreds more lines of schemas, errors, parameters ...
```

### LAPIS (~85 lines, ~580 tokens)

```
[meta]
api: Invoice Service
base: https://api.example.com/v2
version: 2.2.0
desc: Invoice, customer, and payment management
auth: bearer header:Authorization

[types]
InvoiceStatus: draft | sent | paid | overdue | cancelled
Currency: EUR | USD | GBP

Address:
  street: str
  city: str
  zip: str
  country: str = "US"

InvoiceLine:
  product_id: str
  description?: str
  quantity: int
  unit_price: float

Invoice:
  id: str
  customer_id: str
  status: InvoiceStatus
  lines: [InvoiceLine]
  billing_address: Address
  total: float
  created_at: datetime
  due_date?: date
  metadata?: {str:any} @since:2.1

[ops]
create_invoice POST /invoices
  Creates an invoice for a customer.
  > customer_id: str
  > lines: [InvoiceLine]
  > billing_address?: Address
  > due_date?: date
  < Invoice

list_invoices GET /invoices +paginated
  Lists invoices with filters.
  > customer_id?: str
  > status?: InvoiceStatus
  < [Invoice]

get_invoice GET /invoices/{invoice_id}
  Full invoice details.
  < Invoice

[webhooks]
invoice_paid -> POST /webhooks/invoice-paid
  ! When invoice.status changes to "paid".
  < event_id: str @header:X-Event-ID
  < invoice_id: str
  < amount: float
  < paid_at: datetime

[errors]
# Base structure: ApiError
400 validation_error
  Invalid input data.
401 unauthorized
  Token is missing, expired, or invalid.
404 not_found
  Resource not found.
429 rate_limited
  Rate limit exceeded.
  ~ retry_after: int

[flows]
invoice_lifecycle "Invoice lifecycle"
  create_invoice -> send_invoice -> ...(awaiting payment) -> invoice_paid
```

**Same API. 79% fewer tokens. More information.**

-----

## Try it Online

Don't want to install anything? Use the **[online converter](https://cr0hn.github.io/LAPIS/)** to convert any OpenAPI 3.x spec to LAPIS directly in your browser:

> **[cr0hn.github.io/LAPIS](https://cr0hn.github.io/LAPIS/)**

- Drag and drop your OpenAPI file (JSON or YAML) or paste the spec text directly.
- The LAPIS output appears instantly with full syntax highlighting.
- Copy to clipboard or download as a `.lapis` file.
- Everything runs client-side. Your spec never leaves your browser.

-----

## Specification

The full LAPIS specification is available in multiple languages:

| Language | Document |
|----------|----------|
| English  | [spec.en.md](spec.en.md) |
| Spanish  | [spec.es.md](spec.es.md) |

For a detailed side-by-side comparison with OpenAPI, including token counts and savings breakdown by section:

| Language | Document |
|----------|----------|
| English  | [spec-example.en.md](spec-example.en.md) |
| Spanish  | [spec-example.es.md](spec-example.es.md) |

### Spec highlights

The specification covers:

- **Syntax and grammar** - Complete EBNF grammar for tooling authors
- **All seven sections** - `[meta]`, `[types]`, `[ops]`, `[webhooks]`, `[errors]`, `[limits]`, `[flows]`
- **Type system** - Scalars, objects, enums, arrays, maps, optional fields, default values
- **Versioning** - Field and operation versioning with `@since`, deprecation with `@deprecated`
- **Operation modifiers** - `+paginated`, `+deprecated`, `+idempotent`, `+stream`
- **OpenAPI conversion rules** - Step-by-step mapping from OpenAPI 3.x to LAPIS


## Getting Started

### Option 1: Online converter (no install)

Open **[cr0hn.github.io/LAPIS](https://cr0hn.github.io/LAPIS/)**, drop your OpenAPI file, and get LAPIS output instantly. Nothing to install, runs entirely in your browser.

### Option 2: CLI converter

Install the CLI converter from PyPI:

```bash
pip install lapis-spec
```

Convert any OpenAPI 3.0/3.1 file (JSON or YAML):

```bash
lapis -i openapi.yaml -o api.lapis
```

That's it. Use `--no-validate` to skip strict OpenAPI validation (useful for partial or non-standard specs):

```bash
lapis -i openapi.yaml -o api.lapis --no-validate
```

See `lapis --help` for all options. Source and docs: [`tools/python/`](tools/python/).

### For API providers

1. **Start from your OpenAPI spec.** LAPIS is designed as a conversion target, not a replacement.
2. **Convert to LAPIS.** Run `lapis -i your-spec.yaml -o your-spec.lapis`.
3. **Ship both formats.** Provide your OpenAPI spec for documentation and tooling. Provide your `.lapis` file for LLM consumption.

### For LLM application developers

1. **Include the `.lapis` file as context** instead of the full OpenAPI spec when prompting your LLM about an API.
2. **Save tokens and money** while giving the model a clearer, more structured understanding of the API.

### For tooling authors

1. **Read the formal grammar** (section 16 of the spec) to build parsers and converters.
2. **Follow the conversion rules** (section 14) for OpenAPI-to-LAPIS tooling.

### File conventions

- LAPIS documents use the `.lapis` extension
- Suggested MIME type: `text/lapis`
- Encoding: UTF-8 without BOM

## Editor Support

### Visual Studio Code / Cursor

A VS Code extension is available that provides full syntax highlighting for `.lapis` files.

**Install from VSIX:**

1. Download the latest `.vsix` file from [`tools/ides/vscode/`](tools/ides/vscode/).
2. In VS Code, open the Extensions view (`Ctrl+Shift+X` / `Cmd+Shift+X`).
3. Click the `...` menu (top-right) and select **Install from VSIX...**.
4. Select the downloaded `.vsix` file.

**Install from source (development mode):**

```bash
cd tools/ides/vscode
code .
# Press F5 to launch the Extension Development Host
```

**Build the VSIX yourself:**

```bash
npm install -g @vscode/vsce
cd tools/ides/vscode
vsce package
```

For more details, see the [extension README](tools/ides/vscode/README.md).

## Token Savings Breakdown

Where do the savings come from?

| Source                                         | Savings |
|------------------------------------------------|---------|
| Elimination of LLM-irrelevant metadata         | ~30%    |
| Signature syntax vs nested structure           | ~25%    |
| No JSON/YAML key repetition                    | ~15%    |
| Single-line descriptions vs paragraphs         | ~10%    |
| Centralized errors vs repeated per operation   | ~10%    |
| Flows as narrative text vs formal links        | ~5%     |

The single largest saving comes from **error centralization**: in OpenAPI, the same 401, 429, and other error schemas are duplicated in every operation. In LAPIS, they are defined once.

## Roadmap

LAPIS is at **v0.1.0** (draft). The specification is stable enough for experimentation and early adoption, but breaking changes are possible before v1.0.

Planned work:

- [x] Reference converter: OpenAPI 3.x to LAPIS (CLI tool) — [`lapis-spec` on PyPI](https://pypi.org/project/lapis-spec/)
- [x] Online web converter — [cr0hn.github.io/LAPIS](https://cr0hn.github.io/LAPIS/)
- [x] Syntax highlighting for VS Code / Cursor
- [ ] Validation tooling
- [ ] Benchmarks across real-world API specs
- [ ] Community feedback and iteration toward v1.0

## Contributing

Contributions are welcome. Whether it is a bug report, a feature suggestion, a spec translation, or a converter implementation, we appreciate the help.

Please read [CONTRIBUTING.md](CONTRIBUTING.md) before submitting a pull request.

## License

Copyright (c) 2025-2026 **Daniel Alfocea (cr0hn)**.

The LAPIS specification is released under [Creative Commons Attribution 4.0 International (CC BY 4.0)](LICENSE).

You are free to share, adapt, and build upon the specification for any purpose, including commercial use, as long as you provide appropriate attribution to the original author.

<p align="center">
  <sub>LAPIS v0.1.0 &mdash; Created by <a href="https://github.com/cr0hn">Daniel Alfocea (cr0hn)</a>. Because your LLM deserves a spec that respects its context window.</sub>
</p>
