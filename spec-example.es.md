# LAPIS v0.1.0 vs OpenAPI - Comparativa completa

## La misma API con todas las secciones

-----

## OpenAPI YAML (fragmento representativo - 3 ops, 2 tipos, 1 webhook, errores)

```yaml
openapi: "3.1.0"
info:
  title: Invoice Service
  version: "2.2.0"
  description: >
    API para gestion de facturas, clientes y pagos.
    Permite crear, consultar y gestionar facturas.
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
    description: Operaciones de facturacion
  - name: customers
    description: Gestion de clientes
paths:
  /invoices:
    post:
      operationId: create_invoice
      summary: Crea una nueva factura para un cliente
      description: >
        Crea una factura asociada a un customer_id existente.
        La factura se crea en estado draft. Se pueden anadir
        lineas de producto con cantidades y precios unitarios.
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
                  description: ID unico del cliente
                  example: "cust_abc123"
                lines:
                  type: array
                  description: Lineas de la factura
                  items:
                    $ref: "#/components/schemas/InvoiceLine"
                billing_address:
                  $ref: "#/components/schemas/Address"
                due_date:
                  type: string
                  format: date
                  description: Fecha de vencimiento
                  example: "2025-03-15"
                notes:
                  type: string
                  description: Notas adicionales
      responses:
        "201":
          description: Factura creada correctamente
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/Invoice"
        "400":
          description: Datos de entrada invalidos
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ApiError"
        "401":
          description: No autorizado
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ApiError"
        "422":
          description: Entidad no procesable
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ApiError"
        "429":
          description: Rate limit excedido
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
      summary: Lista facturas con filtros
      tags:
        - invoices
      parameters:
        - name: customer_id
          in: query
          schema:
            type: string
          description: Filtrar por ID de cliente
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
          description: Filtrar por estado
        - name: from_date
          in: query
          schema:
            type: string
            format: date
          description: Fecha desde
        - name: to_date
          in: query
          schema:
            type: string
            format: date
          description: Fecha hasta
        - name: page
          in: query
          schema:
            type: integer
            default: 1
          description: Numero de pagina
        - name: limit
          in: query
          schema:
            type: integer
            default: 20
            maximum: 100
          description: Resultados por pagina
      responses:
        "200":
          description: Lista de facturas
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
          description: No autorizado
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ApiError"
        "429":
          description: Rate limit excedido
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ApiError"
  /invoices/{invoice_id}:
    get:
      operationId: get_invoice
      summary: Devuelve los detalles completos de una factura
      tags:
        - invoices
      parameters:
        - name: invoice_id
          in: path
          required: true
          schema:
            type: string
          description: ID de la factura
      responses:
        "200":
          description: Detalle de la factura
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/Invoice"
        "401":
          description: No autorizado
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ApiError"
        "404":
          description: Factura no encontrada
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ApiError"
        "429":
          description: Rate limit excedido
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ApiError"
webhooks:
  invoicePaid:
    post:
      operationId: invoice_paid
      summary: Notifica cuando una factura se paga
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
          description: Webhook recibido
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
          description: ID del producto
        description:
          type: string
          description: Descripcion de la linea
        quantity:
          type: integer
          minimum: 1
          description: Cantidad
        unit_price:
          type: number
          format: float
          description: Precio unitario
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
          description: Disponible desde v2.1
```

**Lineas: ~310**

-----

## Mismo contenido en LAPIS v0.1.0

```
# LAPIS v0.1.0

[meta]
api: Invoice Service
base: https://api.example.com/v2
version: 2.2.0
desc: Gestion de facturas, clientes y pagos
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
  Crea factura para un cliente.
  > customer_id: str
  > lines: [InvoiceLine]
  > billing_address?: Address
  > due_date?: date
  > notes?: str
  < Invoice

list_invoices GET /invoices +paginated
  Lista facturas con filtros.
  > customer_id?: str
  > status?: InvoiceStatus
  > from_date?: date
  > to_date?: date
  < [Invoice]

get_invoice GET /invoices/{invoice_id}
  Detalle completo de factura.
  < Invoice

[webhooks]
invoice_paid -> POST /webhooks/invoice-paid
  Notifica cuando una factura se paga.
  ! Cuando invoice.status cambia a "paid".
  < event_id: str @header:X-Event-ID
  < invoice_id: str
  < customer_id: str
  < amount: float
  < currency: Currency
  < paid_at: datetime
  < payment_method: PaymentMethod

[errors]
# Estructura base: ApiError
400 validation_error
  Datos de entrada invalidos.
401 unauthorized
  Token ausente, expirado o invalido.
404 not_found
  Recurso no encontrado.
429 rate_limited
  Limite de peticiones excedido.
  ~ retry_after: int

[limits]
headers: X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset
on_exceed: 429 retry_after

plan: free
  rate: 60/m @key
  quota: 1000/mo @key "peticiones mensuales"

plan: pro
  rate: 600/m @key
  quota: 50000/mo @key "peticiones mensuales"

[flows]
invoice_lifecycle "Ciclo de vida de factura"
  create_invoice -> send_invoice -> ...(espera pago) -> invoice_paid
  Crea, envia, espera pago.
```

**Lineas: ~85**

-----

## Numeros

| Metrica              | OpenAPI YAML | LAPIS v0.1.0 | Reduccion |
|----------------------|--------------|--------------|-----------|
| Lineas               | ~310         | ~85          | -73%      |
| Caracteres           | ~8,200       | ~1,700       | -79%      |
| Tokens (est. cl100k) | ~2,700       | ~580         | -79%      |

Y eso que en LAPIS se ha ANADIDO informacion que OpenAPI no tenia:

- Webhooks con trigger conditions (`!`)
- Errores centralizados en vez de repetidos por operacion
- Rate limits con planes
- Flujos de uso

-----

## Detalle de ahorro por seccion

|Seccion    |Tokens OpenAPI|Tokens LAPIS|Ahorro|Por que                                              |
|-----------|--------------|------------|------|-----------------------------------------------------|
|Meta + auth|~180          |~45         |-75%  |Eliminacion de contact, license, servers, tags       |
|Tipos      |~650          |~200        |-69%  |Sin JSON Schema nesting (type/properties/required)   |
|Operaciones|~1,400        |~200        |-86%  |Firmas compactas, sin errores repetidos por operacion|
|Webhooks   |~280          |~70         |-75%  |Misma compactacion + triggers semanticos anadidos    |
|Errores    |(repetidos)   |~45         |N/A   |Centralizados vs repetidos en cada operacion         |
|Limits     |(no existia)  |~50         |N/A   |Informacion nueva, no disponible en OpenAPI estandar |
|Flows      |(no existia)  |~30         |N/A   |Informacion nueva, no disponible en OpenAPI estandar |

El mayor ahorro individual viene de los errores: en OpenAPI, los mismos errores 401, 429, etc. se repiten en CADA operacion con su schema completo. En LAPIS se definen UNA vez.