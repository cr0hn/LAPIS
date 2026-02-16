# LAPIS Language Support for Visual Studio Code

Syntax highlighting for [LAPIS](https://github.com/cr0hn/lapis) (Lightweight API Specification for Intelligent Systems) — a token-minimal, LLM-native API description format.

## What is LAPIS?

LAPIS is an API description format designed to be consumed by LLMs as context. It is not JSON, YAML, or XML. It is an indentation-based, semi-structured text format with a function-signature syntax that LLMs process naturally, achieving 70-80% fewer tokens than equivalent OpenAPI YAML.

LAPIS documents use the `.lapis` file extension.

## Features

This extension provides full syntax highlighting for all LAPIS constructs:

- **Section headers** — `[meta]`, `[types]`, `[ops]`, `[webhooks]`, `[errors]`, `[limits]`, `[flows]`
- **Meta keys** — `api`, `base`, `version`, `desc`, `auth`, `format` with auth type highlighting
- **Type definitions** — object types, enumerations, field definitions with optional markers
- **Scalar types** — `str`, `int`, `float`, `bool`, `date`, `datetime`, `file`, `any`
- **Operations** — operation names, HTTP methods (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`), URL paths with path parameters
- **Modifiers** — `+paginated`, `+deprecated`, `+idempotent`, `+stream`
- **I/O markers** — input (`>`), output (`<`), trigger (`!`), error field (`~`), condition (`?`)
- **Webhooks** — event names, `->` arrow, trigger conditions
- **Errors** — HTTP status codes, error names, `@ops:` annotations
- **Limits** — `rate:`, `quota:`, `max_body:`, `plan:` blocks, scopes (`@key`, `@global`, etc.)
- **Flows** — chain arrows (`->`), branches (`|`), loops (`*`), waits (`...()`), data flow notation
- **Annotations** — `@since:X.Y`, `@deprecated`, `@query`, `@header`, `@path`, `@body`
- **Comments** — line comments with `#`
- **Strings** — double-quoted strings
- **Bracket matching** and **auto-closing pairs**
- **Code folding** by section

## Installation

### From the VS Code Marketplace

1. Open VS Code.
2. Go to the Extensions view (`Ctrl+Shift+X` / `Cmd+Shift+X`).
3. Search for **"LAPIS"**.
4. Click **Install**.

### From a VSIX file

If you have a `.vsix` package:

1. Open VS Code.
2. Go to the Extensions view (`Ctrl+Shift+X` / `Cmd+Shift+X`).
3. Click the `...` menu (top-right) and select **Install from VSIX...**.
4. Select the `.vsix` file.

### Development mode (from source)

1. Clone the repository:

   ```bash
   git clone https://github.com/cr0hn/lapis.git
   cd lapis/tools/ides/vscode
   ```

2. Open the extension folder in VS Code:

   ```bash
   code .
   ```

3. Press `F5` to launch a new VS Code window with the extension loaded (Extension Development Host).

4. Open any `.lapis` file in the new window to see syntax highlighting in action.

## Building the VSIX package

To package the extension for distribution:

1. Install `vsce` (Visual Studio Code Extension CLI):

   ```bash
   npm install -g @vscode/vsce
   ```

2. Package the extension:

   ```bash
   cd tools/ides/vscode
   vsce package
   ```

   This generates a `lapis-lang-0.1.0.vsix` file.

3. Share the `.vsix` file or publish it to the VS Code Marketplace.

## File associations

The extension automatically associates `.lapis` files with the LAPIS language mode. Once installed, any file with the `.lapis` extension will be highlighted automatically.

To manually set the language mode for a file:

1. Click the language indicator in the bottom-right corner of VS Code (e.g., "Plain Text").
2. Search for **LAPIS** and select it.

## Example

Here is how a LAPIS document looks with syntax highlighting enabled:

```lapis
[meta]
api: Invoice Service
base: https://api.example.com/v2
version: 2.2.0
desc: Invoice, customer, and payment management
auth: bearer header:Authorization

[types]
InvoiceStatus: draft | sent | paid | overdue | cancelled
Currency: EUR | USD | GBP

Invoice:
  id: str
  customer_id: str
  status: InvoiceStatus
  total: float
  created_at: datetime
  metadata?: {str:any} @since:2.1

[ops]
create_invoice POST /invoices
  Creates an invoice for a customer.
  > customer_id: str
  > lines: [InvoiceLine]
  > due_date?: date
  < Invoice

get_invoice GET /invoices/{invoice_id}
  Full invoice details.
  < Invoice

list_invoices GET /invoices +paginated
  Lists invoices with filters.
  > status?: InvoiceStatus
  < [Invoice]

[webhooks]
invoice_paid -> POST /webhooks/invoice-paid
  ! When invoice.status changes to "paid".
  < invoice_id: str
  < amount: float

[errors]
400 validation_error
  Invalid input data.

404 not_found
  Resource not found.

[limits]
rate: 60/m @key
max_body: 5MB

[flows]
invoice_lifecycle "Full invoice lifecycle"
  create_invoice -> update_invoice* -> send_invoice -> ...(awaiting payment) -> invoice_paid | invoice_overdue
  ? invoice_paid: the customer pays before the due date
  ? invoice_overdue: becomes past due without payment
```

## LAPIS specification

For the complete LAPIS language specification, including the formal grammar, see the [LAPIS spec](https://github.com/cr0hn/lapis).

## License

This extension is released under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), the same license as the LAPIS specification.
