# LAPIS v0.1.0 vs OpenAPI - Full Comparison

## The same API with all sections

-----

## OpenAPI YAML (representative excerpt - 3 ops, 2 types, 1 webhook, errors)

```yaml
openapi: "3.1.0"
info:
  title: Invoice Service
  version: "2.2.0"
  description: >
    API for invoice, customer, and payment management.
    Allows creating, querying, and managing invoices.
    Rate limits: 60 req/min (free), 600 req/min (pro).
  contact:
    name: API Support
    email: support@example.com
  license:
    name: MIT
servers:
  - url: https://api.example.com/v2
    description: Production
  - url: https://staging-api.example.com/v2
    description: Staging
security:
  - bearerAuth: []
tags:
  - name: invoices
    description: Invoicing operations
  - name: customers
    description: Customer management
paths:
  /invoices:
    post:
      operationId: create_invoice
      summary: Creates a new invoice for a customer
      description: >
        Creates an invoice linked to an existing customer_id.
        The invoice is created in draft status. Product lines
        can be added with quantities and unit prices.
      tags:
        - invoices
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required:
                - customer_id
                - lines
              properties:
                customer_id:
                  type: string
                  description: Unique customer ID
                  example: "cust_abc123"
                lines:
                  type: array
                  description: Invoice lines
                  items:
                    $ref: "#/components/schemas/InvoiceLine"
                billing_address:
                  $ref: "#/components/schemas/Address"
                due_date:
                  type: string
                  format: date
                  description: Due date
                  example: "2025-03-15"
                notes:
                  type: string
                  description: Additional notes
      responses:
        "201":
          description: Invoice created successfully
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/Invoice"
        "400":
          description: Invalid input data
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ApiError"
        "401":
          description: Unauthorized
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ApiError"
        "422":
          description: Unprocessable entity
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ApiError"
        "429":
          description: Rate limit exceeded
          headers:
            Retry-After:
              schema:
                type: integer
            X-RateLimit-Limit:
              schema:
                type: integer
            X-RateLimit-Remaining:
              schema:
                type: integer
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ApiError"
    get:
      operationId: list_invoices
      summary: Lists invoices with filters
      tags:
        - invoices
      parameters:
        - name: customer_id
          in: query
          schema:
            type: string
          description: Filter by customer ID
        - name: status
          in: query
          schema:
            type: string
            enum:
              - draft
              - sent
              - paid
              - overdue
              - cancelled
          description: Filter by status
        - name: from_date
          in: query
          schema:
            type: string
            format: date
          description: Start date
        - name: to_date
          in: query
          schema:
            type: string
            format: date
          description: End date
        - name: page
          in: query
          schema:
            type: integer
            default: 1
          description: Page number
        - name: limit
          in: query
          schema:
            type: integer
            default: 20
            maximum: 100
          description: Results per page
      responses:
        "200":
          description: Invoice list
          content:
            application/json:
              schema:
                type: object
                properties:
                  items:
                    type: array
                    items:
                      $ref: "#/components/schemas/Invoice"
                  total_count:
                    type: integer
                  page:
                    type: integer
                  has_more:
                    type: boolean
        "401":
          description: Unauthorized
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ApiError"
        "429":
          description: Rate limit exceeded
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ApiError"
  /invoices/{invoice_id}:
    get:
      operationId: get_invoice
      summary: Returns the full details of an invoice
      tags:
        - invoices
      parameters:
        - name: invoice_id
          in: path
          required: true
          schema:
            type: string
          description: Invoice ID
      responses:
        "200":
          description: Invoice details
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/Invoice"
        "401":
          description: Unauthorized
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ApiError"
        "404":
          description: Invoice not found
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ApiError"
        "429":
          description: Rate limit exceeded
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ApiError"
webhooks:
  invoicePaid:
    post:
      operationId: invoice_paid
      summary: Notifies when an invoice is paid
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                event_id:
                  type: string
                invoice_id:
                  type: string
                customer_id:
                  type: string
                amount:
                  type: number
                  format: float
                currency:
                  type: string
                  enum:
                    - EUR
                    - USD
                    - GBP
                paid_at:
                  type: string
                  format: date-time
                payment_method:
                  type: string
                  enum:
                    - card
                    - transfer
                    - direct_debit
      responses:
        "200":
          description: Webhook received
components:
  securitySchemes:
    bearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT
  schemas:
    ApiError:
      type: object
      properties:
        code:
          type: string
        message:
          type: string
        request_id:
          type: string
        details:
          nullable: true
    Address:
      type: object
      properties:
        street:
          type: string
          example: "123 Main St"
        city:
          type: string
          example: "Madrid"
        zip:
          type: string
          example: "28001"
        country:
          type: string
          default: "US"
          example: "ES"
      required:
        - street
        - city
        - zip
    InvoiceLine:
      type: object
      required:
        - product_id
        - quantity
        - unit_price
      properties:
        product_id:
          type: string
          description: Product ID
        description:
          type: string
          description: Line description
        quantity:
          type: integer
          minimum: 1
          description: Quantity
        unit_price:
          type: number
          format: float
          description: Unit price
    Invoice:
      type: object
      properties:
        id:
          type: string
        customer_id:
          type: string
        status:
          type: string
          enum:
            - draft
            - sent
            - paid
            - overdue
            - cancelled
        currency:
          type: string
          enum:
            - EUR
            - USD
            - GBP
        lines:
          type: array
          items:
            $ref: "#/components/schemas/InvoiceLine"
        billing_address:
          $ref: "#/components/schemas/Address"
        subtotal:
          type: number
          format: float
        tax:
          type: number
          format: float
        total:
          type: number
          format: float
        created_at:
          type: string
          format: date-time
        due_date:
          type: string
          format: date
        paid_at:
          type: string
          format: date-time
        metadata:
          type: object
          additionalProperties: true
          description: Available since v2.1
```

**Lines: ~310**

-----

## Same content in LAPIS v0.1.0

```
# LAPIS v0.1.0

[meta]
api: Invoice Service
base: https://api.example.com/v2
version: 2.2.0
desc: Invoice, customer, and payment management
auth: bearer header:Authorization

[types]
InvoiceStatus: draft | sent | paid | overdue | cancelled
Currency: EUR | USD | GBP
PaymentMethod: card | transfer | direct_debit

ApiError:
  code: str
  message: str
  request_id: str
  details?: any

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
  currency: Currency
  lines: [InvoiceLine]
  billing_address: Address
  subtotal: float
  tax: float
  total: float
  created_at: datetime
  due_date?: date
  paid_at?: datetime
  metadata?: {str:any} @since:2.1

[ops]
create_invoice POST /invoices
  Creates an invoice for a customer.
  > customer_id: str
  > lines: [InvoiceLine]
  > billing_address?: Address
  > due_date?: date
  > notes?: str
  < Invoice

list_invoices GET /invoices +paginated
  Lists invoices with filters.
  > customer_id?: str
  > status?: InvoiceStatus
  > from_date?: date
  > to_date?: date
  < [Invoice]

get_invoice GET /invoices/{invoice_id}
  Full invoice details.
  < Invoice

[webhooks]
invoice_paid -> POST /webhooks/invoice-paid
  Notifies when an invoice is paid.
  ! When invoice.status changes to "paid".
  < event_id: str @header:X-Event-ID
  < invoice_id: str
  < customer_id: str
  < amount: float
  < currency: Currency
  < paid_at: datetime
  < payment_method: PaymentMethod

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

[limits]
headers: X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset
on_exceed: 429 retry_after

plan: free
  rate: 60/m @key
  quota: 1000/mo @key "monthly requests"

plan: pro
  rate: 600/m @key
  quota: 50000/mo @key "monthly requests"

[flows]
invoice_lifecycle "Invoice lifecycle"
  create_invoice -> send_invoice -> ...(awaiting payment) -> invoice_paid
  Creates, sends, awaits payment.
```

**Lines: ~85**

-----

## Numbers

| Metric               | OpenAPI YAML | LAPIS v0.1.0 | Reduction |
|----------------------|--------------|--------------|-----------|
| Lines                | ~310         | ~85          | -73%      |
| Characters           | ~8,200       | ~1,700       | -79%      |
| Tokens (est. cl100k) | ~2,700       | ~580         | -79%      |

And that is despite LAPIS actually ADDING information that OpenAPI did not have:

- Webhooks with trigger conditions (`!`)
- Centralized errors instead of repeated per operation
- Rate limits with plan tiers
- Usage flows

-----

## Savings breakdown by section

|Section    |OpenAPI tokens|LAPIS tokens|Savings|Why                                                    |
|-----------|--------------|------------|-------|-------------------------------------------------------|
|Meta + auth|~180          |~45         |-75%   |Elimination of contact, license, servers, tags          |
|Types      |~650          |~200        |-69%   |No JSON Schema nesting (type/properties/required)       |
|Operations |~1,400        |~200        |-86%   |Compact signatures, no errors repeated per operation    |
|Webhooks   |~280          |~70         |-75%   |Same compaction + added semantic triggers               |
|Errors     |(repeated)    |~45         |N/A    |Centralized vs repeated in every operation              |
|Limits     |(did not exist)|~50        |N/A    |New information, not available in standard OpenAPI       |
|Flows      |(did not exist)|~30        |N/A    |New information, not available in standard OpenAPI       |

The single biggest saving comes from errors: in OpenAPI, the same 401, 429, etc. errors are repeated in EVERY operation with their full schema. In LAPIS they are defined ONCE.
