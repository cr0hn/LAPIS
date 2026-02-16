# LAPIS v0.1.0

## Lightweight API Specification for Intelligent Systems

-----

### 1. Abstract

LAPIS es un formato de descripcion de APIs disenado para ser consumido por LLMs como contexto. No reemplaza OpenAPI; es un formato de representacion compacto al que se convierte una spec OpenAPI cuando el objetivo es que un LLM entienda y razone sobre una API usando el minimo de tokens posible.

LAPIS no es JSON, YAML ni XML. Es texto semiestructurado basado en indentacion, con una sintaxis de firmas de funciones que los LLMs procesan de forma natural, porque se parece a como un humano describiria una API en una pizarra.

### 2. Objetivos

- **Token-minimal**: Cada caracter debe justificar su existencia. Objetivo: 70-80% menos tokens que OpenAPI YAML equivalente.
- **LLM-nativo**: Disenado para como los LLMs procesan texto, no para parsers formales.
- **Convertible**: OpenAPI 3.x -> LAPIS debe ser automatizable al 100%.
- **Legible**: Un humano debe poder leerlo y escribirlo sin documentacion.
- **Sin perdida semantica**: Toda la informacion que un LLM necesita para razonar sobre la API debe estar presente.

### 3. No-objetivos

- No es un formato de ejecucion. No sustituye a function calling ni a MCP.
- No es bidireccional. No se pretende reconstruir un OpenAPI completo desde LAPIS.
- No define transporte, autenticacion detallada ni flujos OAuth completos.
- No incluye ejemplos extensos ni headers de respuesta detallados.

-----

### 4. Estructura del documento

Un documento LAPIS tiene las siguientes secciones, siempre en este orden:

```
[meta]          # obligatoria
[types]         # opcional
[ops]           # obligatoria
[webhooks]      # opcional
[errors]        # opcional
[limits]        # opcional
[flows]         # opcional
```

Las secciones se declaran con `[nombre]` en linea propia. Solo `[meta]` y `[ops]` son obligatorias. El resto pueden omitirse si no aplican.

-----

### 5. Seccion [meta]

Contiene metadatos de la API en formato `clave: valor`, una por linea.

#### Claves obligatorias

|Clave |Descripcion                  |
|------|-----------------------------|
|`api` |Nombre de la API             |
|`base`|URL base (sin trailing slash)|

#### Claves opcionales

|Clave    |Descripcion                                          |
|---------|-----------------------------------------------------|
|`version`|Version de la API                                    |
|`desc`   |Descripcion breve (una linea)                        |
|`auth`   |Metodo de autenticacion (ver 5.1)                    |
|`format` |Formato de datos por defecto: `json` (default), `xml`|

#### 5.1 Formato de auth

La clave `auth` usa una sintaxis compacta:

```
auth: bearer header:Authorization
auth: apikey header:X-API-Key
auth: apikey query:api_key
auth: basic
auth: oauth2 <token_url>
auth: none
```

Formato: `<tipo> [ubicacion:nombre]`

#### 5.2 Ejemplo completo de [meta]

```
[meta]
api: Invoice Service
base: https://api.example.com/v2
version: 2.1.0
desc: Gestion de facturas, pagos y clientes
auth: bearer header:Authorization
```

-----

### 6. Seccion [types]

Define tipos reutilizables que se referencian en operaciones, webhooks y flows.

#### 6.1 Tipos escalares nativos

|Tipo      |Descripcion                |
|----------|---------------------------|
|`str`     |Cadena de texto            |
|`int`     |Entero                     |
|`float`   |Numero decimal             |
|`bool`    |Booleano                   |
|`date`    |Fecha ISO 8601 (YYYY-MM-DD)|
|`datetime`|Fecha y hora ISO 8601      |
|`file`    |Contenido binario          |
|`any`     |Cualquier tipo             |

#### 6.2 Modificadores de tipo

|Sintaxis   |Significado                   |
|-----------|------------------------------|
|`[T]`      |Array de T                    |
|`{str:T}`  |Mapa/diccionario de string a T|
|`T?`       |T o null                      |
|`T = valor`|Valor por defecto             |

#### 6.3 Definicion de objetos

```
NombreTipo:
  campo: tipo
  campo?: tipo
  campo: tipo = valorDefecto
  campo: [OtroTipo]
```

- El nombre del tipo va seguido de `:` y los campos se indentan con 2 espacios.
- `?` tras el nombre del campo indica que es opcional.
- Los campos sin `?` son obligatorios.

#### 6.4 Enumeraciones

```
NombreEnum: val1 | val2 | val3
```

Enumeraciones en una linea, valores separados por `|`.

#### 6.5 Versionado de campos

Cuando un campo fue anadido en una version posterior de la API, se anota con `@since:X.Y`:

```
Invoice:
  id: str
  customer_id: str
  total: float
  metadata?: {str:any} @since:2.1
  refund_policy?: str @since:2.2
```

Esto indica al LLM que `metadata` solo esta disponible desde la version 2.1 de la API, y `refund_policy` desde la 2.2. Si la version de la API en `[meta]` es anterior, el LLM sabe que esos campos no existen.

Reglas:

- `@since:X.Y` se coloca al final de la linea de campo, despues del tipo y valor por defecto.
- Si no hay `@since`, el campo existe desde la primera version de la API.
- El valor de `@since` debe ser una version semver parcial (major.minor).

#### 6.6 Deprecacion de campos

Cuando un campo esta deprecado, se anota con `@deprecated` opcionalmente seguido de una nota:

```
Invoice:
  id: str
  legacy_id?: str @deprecated "Usar id en su lugar"
  tax_code?: str @deprecated
```

Reglas:

- `@deprecated` va al final de la linea, despues de `@since` si ambos coexisten.
- El texto entre comillas es opcional y describe la alternativa.

#### 6.7 Ejemplo completo de [types]

```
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
  refund_policy?: str @since:2.2 @deprecated "Movido a Customer.refund_policy"

Customer:
  id: str
  name: str
  email: str
  company?: str
  address?: Address
  refund_policy?: str @since:2.2
```

-----

### 7. Seccion [ops]

Define las operaciones de la API. Esta es la seccion principal.

#### 7.1 Formato de una operacion

```
NOMBRE_OPERACION METODO /ruta/{param}
  Descripcion breve de la operacion.
  > campo: tipo                  # input obligatorio
  > campo?: tipo                 # input opcional
  > campo: tipo @ubicacion       # input con ubicacion explicita
  < campo: tipo                  # output
```

#### 7.2 Reglas de sintaxis

**Linea de cabecera:**

```
nombre_operacion METODO /ruta/{parametro}
```

- `nombre_operacion`: Identificador de la operacion. snake_case.
- `METODO`: GET, POST, PUT, PATCH, DELETE. Siempre en mayusculas.
- `/ruta/{param}`: Ruta relativa a `base`. Los path params van entre `{}`.

**Linea de descripcion:**
Inmediatamente despues de la cabecera, indentada con 2 espacios. Una sola linea. Si no hay descripcion, se omite.

**Parametros de entrada (`>`):**

```
  > campo: tipo                  # body (default en POST/PUT/PATCH)
  > campo?: tipo                 # opcional
  > campo: tipo = 20             # con valor por defecto
  > campo: tipo @query           # query parameter
  > campo: tipo @header          # header parameter
  > campo: tipo @path            # path parameter (inferible de la ruta)
```

Reglas de ubicacion por defecto (si no se especifica `@`):

- Los parametros que aparecen en la ruta `{}` son `@path`.
- En GET y DELETE: `@query`.
- En POST, PUT y PATCH: `@body`.

**Campos de salida (`<`):**

```
  < campo: tipo
  < [Tipo]
```

Los campos de salida describen la estructura del cuerpo de respuesta exitosa (2xx). No se detallan respuestas de error en esta seccion (ver seccion 10 `[errors]`).

#### 7.3 Objetos inline

Cuando un tipo se usa solo en una operacion, puede definirse inline:

```
  > lines: [{product_id: str, quantity: int}]
  < pagination: {page: int, total: int, has_more: bool}
```

#### 7.4 Modificadores de operacion

Los modificadores se anaden tras la ruta con el prefijo `+`:

|Modificador  |Significado                                              |
|-------------|---------------------------------------------------------|
|`+paginated` |Respuesta paginada. Acepta params de paginacion estandar.|
|`+deprecated`|Operacion deprecada. Puede incluir nota entre comillas.  |
|`+idempotent`|La operacion es idempotente (seguro reintentar).         |
|`+stream`    |La respuesta es un stream (SSE, chunked, etc.).          |

Se pueden combinar multiples modificadores:

```
list_invoices GET /invoices +paginated +stream
```

#### 7.5 Versionado de operaciones

Igual que los campos, las operaciones pueden anotarse con `@since:X.Y`:

```
bulk_create_invoices POST /invoices/bulk @since:2.1
  Crea multiples facturas en una sola llamada.
  > invoices: [CreateInvoiceInput]
  < [Invoice]
```

#### 7.6 Operaciones sin cuerpo

Si una operacion no tiene inputs o no tiene outputs, se omite la seccion correspondiente:

```
delete_invoice DELETE /invoices/{invoice_id}
  Elimina una factura por ID.
```

#### 7.7 Referencia de salida directa

Cuando el output es exactamente un tipo definido en `[types]`, se referencia directamente:

```
  < Invoice          # retorna el tipo Invoice completo
  < [Invoice]        # retorna un array de Invoice
```

#### 7.8 Separacion

Las operaciones se separan por una linea en blanco.

#### 7.9 Ejemplo completo de [ops]

```
[ops]
create_invoice POST /invoices
  Crea factura para un cliente.
  > customer_id: str
  > currency?: Currency
  > lines: [InvoiceLine]
  > billing_address?: Address
  > due_date?: date
  > notes?: str
  < Invoice

get_invoice GET /invoices/{invoice_id}
  Detalle completo de factura.
  < Invoice

list_invoices GET /invoices +paginated
  Lista facturas con filtros.
  > customer_id?: str
  > status?: InvoiceStatus
  > from_date?: date
  > to_date?: date
  > min_total?: float
  < [Invoice]

update_invoice PATCH /invoices/{invoice_id}
  Actualiza factura existente. Solo en estado draft.
  > status?: InvoiceStatus
  > due_date?: date
  > notes?: str
  > lines?: [InvoiceLine]
  < Invoice

delete_invoice DELETE /invoices/{invoice_id}
  Elimina factura. Solo en estado draft.

send_invoice POST /invoices/{invoice_id}/send +idempotent
  Envia factura al cliente por email. Cambia status a sent.
  > email_to?: str
  > cc?: [str]
  < sent_at: datetime
  < status: InvoiceStatus

bulk_create_invoices POST /invoices/bulk @since:2.1
  Crea multiples facturas en una sola llamada.
  > invoices: [{customer_id: str, lines: [InvoiceLine], due_date?: date}]
  < [Invoice]

export_invoices GET /invoices/export +stream +deprecated "Usar /invoices con Accept: text/csv"
  Exporta facturas en CSV via streaming.
  > status?: InvoiceStatus
  > from_date?: date
  < file

get_customer GET /customers/{customer_id}
  Detalle de cliente.
  < Customer

list_customers GET /customers +paginated
  Lista todos los clientes.
  > search?: str
  > sort?: str = "name"
  < [Customer]

create_customer POST /customers
  Crea nuevo cliente.
  > name: str
  > email: str
  > company?: str
  > address?: Address
  < Customer
```

-----

### 8. Seccion [webhooks]

Define eventos que la API envia proactivamente a endpoints del consumidor (push).

#### 8.1 Formato de un webhook

```
NOMBRE_EVENTO -> METODO /ruta_sugerida
  Descripcion del evento.
  ! condicion que dispara el evento
  < campo: tipo
```

#### 8.2 Reglas de sintaxis

**Linea de cabecera:**

```
nombre_evento -> METODO /ruta
```

- `->` distingue webhooks de operaciones regulares.
- `METODO` es el metodo HTTP que la API usara para llamar al endpoint del consumidor. Normalmente POST.
- `/ruta` es la ruta sugerida para el endpoint receptor. Es informativa, no prescriptiva.

**Trigger (`!`):**
Linea indentada con `!` que describe la condicion que dispara el webhook. Puede haber multiples triggers:

```
  ! Cuando una factura pasa a estado "paid"
  ! Cuando se recibe un pago parcial
```

**Campos de payload (`<`):**
Igual que en las operaciones, describe los campos que la API envia en el cuerpo del webhook.

#### 8.3 Headers de webhook

Si el webhook incluye headers especificos (firmas, identificadores), se anotan con `@header`:

```
invoice_paid -> POST /webhooks/invoice-paid
  ! Cuando una factura se marca como pagada.
  < event_id: str @header:X-Event-ID
  < signature: str @header:X-Webhook-Signature
  < invoice_id: str
  < amount: float
  < paid_at: datetime
  < payment_method: str
```

#### 8.4 Formato de suscripcion

Si la API tiene un mecanismo de suscripcion a webhooks, se describe como una operacion normal en `[ops]` (ej: `subscribe_webhook POST /webhooks`). La seccion `[webhooks]` solo describe los eventos y sus payloads.

#### 8.5 Ejemplo completo de [webhooks]

```
[webhooks]
invoice_paid -> POST /webhooks/invoice-paid
  Notifica cuando una factura se marca como pagada.
  ! Cuando invoice.status cambia a "paid".
  < event_id: str @header:X-Event-ID
  < signature: str @header:X-Webhook-Signature
  < invoice_id: str
  < customer_id: str
  < amount: float
  < currency: Currency
  < paid_at: datetime
  < payment_method: str

invoice_overdue -> POST /webhooks/invoice-overdue
  Notifica cuando una factura vence sin pago.
  ! Cuando due_date pasa y status != "paid".
  < event_id: str @header:X-Event-ID
  < invoice_id: str
  < customer_id: str
  < amount_due: float
  < due_date: date
  < days_overdue: int

payment_failed -> POST /webhooks/payment-failed
  Notifica cuando un intento de cobro falla.
  ! Cuando un cargo automatico es rechazado por el procesador de pagos.
  < event_id: str @header:X-Event-ID
  < invoice_id: str
  < attempt_number: int
  < failure_reason: str
  < next_retry_at?: datetime
```

-----

### 9. Seccion [errors]

Define los errores comunes que la API puede devolver. Se describe una vez y aplica globalmente. El objetivo no es replicar cada codigo HTTP posible, sino dar al LLM contexto sobre los errores que el consumidor puede encontrar y como interpretarlos.

#### 9.1 Formato de un error

```
CODIGO nombre_error
  Descripcion de cuando ocurre.
  ~ campo: tipo
```

#### 9.2 Reglas de sintaxis

**Linea de cabecera:**

```
CODIGO nombre_error
```

- `CODIGO`: Codigo HTTP numerico (400, 401, 404, etc.).
- `nombre_error`: Identificador legible del error. snake_case.

**Descripcion:**
Linea indentada con 2 espacios. Describe cuando y por que ocurre el error.

**Campos del body de error (`~`):**
Si la API devuelve un cuerpo estructurado en los errores, se describe con `~`:

```
  ~ campo: tipo
```

El prefijo `~` distingue los campos de error de los de entrada (`>`) y salida (`<`).

#### 9.3 Errores vinculados a operaciones

Si un error es especifico de una operacion (no global), se puede vincular con `@ops`:

```
409 invoice_already_sent @ops:send_invoice
  La factura ya fue enviada. No se puede reenviar.
  ~ invoice_id: str
  ~ sent_at: datetime
```

Se pueden vincular multiples operaciones separadas por comas:

```
422 insufficient_stock @ops:create_invoice,bulk_create_invoices
  Stock insuficiente para alguna linea del pedido.
  ~ product_id: str
  ~ available: int
  ~ requested: int
```

Si no hay `@ops`, el error se considera global (puede ocurrir en cualquier operacion).

#### 9.4 Estructura de error comun

Si todos los errores comparten una estructura base, se puede definir un tipo en `[types]` y referenciarlo:

```
[types]
ApiError:
  code: str
  message: str
  request_id: str
  details?: any
```

Y luego en `[errors]` solo se describe la semantica, sin repetir campos:

```
[errors]
# Estructura base de todos los errores: ApiError

400 validation_error
  Datos de entrada invalidos. details contiene los campos con error.

401 unauthorized
  Token ausente, expirado o invalido.

403 forbidden
  Token valido pero sin permisos para esta operacion.

404 not_found
  Recurso no encontrado.

429 rate_limited
  Demasiadas peticiones. Ver seccion [limits].
```

#### 9.5 Ejemplo completo de [errors]

```
[errors]
# Estructura base: ApiError

400 validation_error
  Datos de entrada invalidos. details contiene campos con error.

401 unauthorized
  Token ausente, expirado o invalido.

403 forbidden
  Token valido pero sin permisos suficientes.

404 not_found
  Recurso no encontrado.

409 invoice_already_sent @ops:send_invoice
  La factura ya fue enviada previamente.

409 duplicate_customer @ops:create_customer
  Ya existe un cliente con ese email.
  ~ existing_customer_id: str

422 invalid_state_transition @ops:update_invoice,send_invoice
  Transicion de estado no permitida (ej: de paid a draft).
  ~ current_status: InvoiceStatus
  ~ attempted_status: InvoiceStatus
  ~ allowed_transitions: [InvoiceStatus]

429 rate_limited
  Limite de peticiones excedido. Reintentar tras Retry-After.
  ~ retry_after: int

503 service_unavailable
  Servicio temporalmente no disponible.
  ~ estimated_recovery: datetime?
```

-----

### 10. Seccion [limits]

Define las restricciones de uso de la API: rate limiting, quotas y limites de tamano.

#### 10.1 Rate limits

Los rate limits se definen con la sintaxis:

```
rate: <cantidad>/<ventana> [scope]
```

Donde:

- `cantidad`: Numero maximo de peticiones.
- `ventana`: Periodo de tiempo. Valores: `s` (segundo), `m` (minuto), `h` (hora), `d` (dia).
- `scope` (opcional): A que aplica el limite.

Scopes posibles:

|Scope       |Significado                                  |
|------------|---------------------------------------------|
|`@global`   |Total de la API, compartido entre todos      |
|`@key`      |Por API key / token (default si no se indica)|
|`@ip`       |Por IP de origen                             |
|`@user`     |Por usuario autenticado                      |
|`@op:nombre`|Solo aplica a una operacion especifica       |

#### 10.2 Quotas

Las quotas son limites acumulativos (no ventanas deslizantes):

```
quota: <cantidad>/<periodo> [scope] "descripcion"
```

Periodos: `d` (dia), `w` (semana), `mo` (mes), `y` (ano).

#### 10.3 Limites de tamano

```
max_body: <tamano>
max_upload: <tamano>
max_response: <tamano>
max_batch: <cantidad>
```

Tamanos en formato: `1KB`, `5MB`, `1GB`.

#### 10.4 Headers de rate limit

Si la API comunica el estado del rate limit via headers, se anotan:

```
headers: X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset
```

#### 10.5 Comportamiento al exceder

```
on_exceed: 429 retry_after
```

Indica que la API devuelve 429 con header Retry-After cuando se excede el limite.

#### 10.6 Planes/tiers

Si los limites varian por plan, se agrupan con `plan:`:

```
plan: free
  rate: 100/h @key
  quota: 1000/mo @key "llamadas mensuales"
  max_batch: 10

plan: pro
  rate: 1000/h @key
  quota: 50000/mo @key "llamadas mensuales"
  max_batch: 100

plan: enterprise
  rate: 10000/h @key
  quota: unlimited
  max_batch: 1000
```

Si no hay planes, los limites se definen directamente sin `plan:`.

#### 10.7 Ejemplo completo de [limits]

```
[limits]
headers: X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset
on_exceed: 429 retry_after
max_body: 5MB
max_upload: 25MB

plan: free
  rate: 60/m @key
  rate: 10/m @op:bulk_create_invoices
  quota: 1000/mo @key "peticiones mensuales"
  quota: 100/mo @key "facturas creadas"
  max_batch: 10

plan: pro
  rate: 600/m @key
  rate: 60/m @op:bulk_create_invoices
  quota: 50000/mo @key "peticiones mensuales"
  quota: 10000/mo @key "facturas creadas"
  max_batch: 100

plan: enterprise
  rate: 6000/m @key
  rate: 300/m @op:bulk_create_invoices
  quota: unlimited
  max_batch: 1000
```

-----

### 11. Seccion [flows]

Describe secuencias de operaciones que forman flujos de trabajo comunes. El objetivo es que el LLM entienda como se usan las operaciones juntas, no solo de forma individual.

#### 11.1 Formato de un flow

```
NOMBRE_FLOW "Descripcion del flujo"
  paso1_operacion -> paso2_operacion -> paso3_operacion
  Explicacion del flujo completo.
```

#### 11.2 Reglas de sintaxis

**Linea de cabecera:**

```
nombre_flow "Descripcion corta"
```

**Cadena de operaciones:**
Linea indentada con los nombres de las operaciones conectadas por `->`:

```
  op1 -> op2 -> op3
```

**Bifurcaciones (condicionales):**
Cuando un flujo se bifurca segun el resultado, se usa `|`:

```
  op1 -> op2 -> op3 | op4
```

Esto significa: despues de `op2`, se sigue con `op3` O con `op4` dependiendo de la condicion.

Para describir las condiciones, se anaden lineas con `?`:

```
  op1 -> op2 -> op3 | op4
  ? op3: si el pago es exitoso
  ? op4: si el pago falla
```

**Bucles:**
Cuando un paso puede repetirse, se anota con `*`:

```
  op1 -> op2* -> op3
```

Esto significa que `op2` puede ejecutarse multiples veces antes de pasar a `op3`.

**Descripcion extendida:**
Despues de la cadena (y las condiciones, si las hay), se puede anadir una descripcion narrativa del flujo. Lineas indentadas con 2 espacios, texto libre.

#### 11.3 Flujos con datos entre pasos

Cuando es importante indicar que datos fluyen entre operaciones, se usa la notacion `.campo`:

```
  create_customer.id -> create_invoice(customer_id) -> send_invoice
```

Esto indica que el `id` devuelto por `create_customer` se usa como `customer_id` en `create_invoice`.

#### 11.4 Flujos con espera

Cuando un flujo incluye esperar un evento externo (webhook, accion del usuario, tiempo), se usa `...`:

```
  send_invoice -> ... -> invoice_paid
```

Los `...` representan una pausa. Se puede anotar:

```
  send_invoice -> ...(espera pago) -> invoice_paid
```

#### 11.5 Ejemplo completo de [flows]

```
[flows]
onboard_customer "Alta de cliente y primera factura"
  create_customer.id -> create_invoice(customer_id) -> send_invoice
  Flujo tipico de onboarding: se crea el cliente, se genera su primera
  factura y se envia por email automaticamente.

invoice_lifecycle "Ciclo de vida completo de una factura"
  create_invoice -> update_invoice* -> send_invoice -> ...(espera pago) -> invoice_paid | invoice_overdue
  ? invoice_paid: el cliente paga antes del vencimiento
  ? invoice_overdue: la fecha de vencimiento pasa sin pago
  Una factura se crea en draft, puede editarse multiples veces,
  se envia al cliente y queda en espera de pago. Si no se paga
  a tiempo, se marca como overdue y se dispara el webhook correspondiente.

retry_failed_payment "Reintentos de cobro fallido"
  payment_failed -> ...(espera retry_after) -> send_invoice -> payment_failed | invoice_paid
  ? payment_failed: el reintento falla de nuevo (max 3 intentos)
  ? invoice_paid: el reintento es exitoso
  Cuando un cobro automatico falla, se espera el tiempo indicado
  en el webhook y se reintenta. Maximo 3 reintentos antes de
  marcar como overdue.

bulk_import "Importacion masiva de facturas"
  list_customers -> bulk_create_invoices* -> list_invoices
  Para importaciones masivas: primero se obtienen los IDs de
  clientes existentes, luego se crean facturas en lotes usando
  el endpoint bulk, y finalmente se verifica el resultado.
```

-----

### 12. Comentarios

Los comentarios se introducen con `#` y se ignoran al procesar:

```
# Esto es un comentario
create_invoice POST /invoices  # comentario inline
```

-----

### 13. Documento LAPIS completo de ejemplo

```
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
  refund_policy?: str @since:2.2 @deprecated "Movido a Customer"

Customer:
  id: str
  name: str
  email: str
  company?: str
  address?: Address
  refund_policy?: str @since:2.2

[ops]
create_invoice POST /invoices
  Crea factura para un cliente.
  > customer_id: str
  > currency?: Currency
  > lines: [InvoiceLine]
  > billing_address?: Address
  > due_date?: date
  > notes?: str
  < Invoice

get_invoice GET /invoices/{invoice_id}
  Detalle completo de factura.
  < Invoice

list_invoices GET /invoices +paginated
  Lista facturas con filtros.
  > customer_id?: str
  > status?: InvoiceStatus
  > from_date?: date
  > to_date?: date
  > min_total?: float
  < [Invoice]

update_invoice PATCH /invoices/{invoice_id}
  Actualiza factura. Solo en estado draft.
  > status?: InvoiceStatus
  > due_date?: date
  > notes?: str
  > lines?: [InvoiceLine]
  < Invoice

delete_invoice DELETE /invoices/{invoice_id}
  Elimina factura. Solo en estado draft.

send_invoice POST /invoices/{invoice_id}/send +idempotent
  Envia factura al cliente por email.
  > email_to?: str
  > cc?: [str]
  < sent_at: datetime
  < status: InvoiceStatus

bulk_create_invoices POST /invoices/bulk @since:2.1
  Crea multiples facturas en una llamada.
  > invoices: [{customer_id: str, lines: [InvoiceLine], due_date?: date}]
  < [Invoice]

export_invoices GET /invoices/export +stream +deprecated "Usar /invoices con Accept: text/csv"
  Exporta facturas en CSV via streaming.
  > status?: InvoiceStatus
  > from_date?: date
  < file

get_customer GET /customers/{customer_id}
  Detalle de cliente.
  < Customer

list_customers GET /customers +paginated
  Lista clientes.
  > search?: str
  > sort?: str = "name"
  < [Customer]

create_customer POST /customers
  Crea nuevo cliente.
  > name: str
  > email: str
  > company?: str
  > address?: Address
  < Customer

[webhooks]
invoice_paid -> POST /webhooks/invoice-paid
  Notifica cuando una factura se paga.
  ! Cuando invoice.status cambia a "paid".
  < event_id: str @header:X-Event-ID
  < signature: str @header:X-Webhook-Signature
  < invoice_id: str
  < customer_id: str
  < amount: float
  < currency: Currency
  < paid_at: datetime
  < payment_method: PaymentMethod

invoice_overdue -> POST /webhooks/invoice-overdue
  Notifica cuando una factura vence sin pago.
  ! Cuando due_date pasa y status != "paid".
  < event_id: str @header:X-Event-ID
  < invoice_id: str
  < customer_id: str
  < amount_due: float
  < days_overdue: int

payment_failed -> POST /webhooks/payment-failed
  Notifica cuando un cobro automatico falla.
  ! Cuando un cargo es rechazado por el procesador.
  < event_id: str @header:X-Event-ID
  < invoice_id: str
  < attempt_number: int
  < failure_reason: str
  < next_retry_at?: datetime

[errors]
# Estructura base de todos los errores: ApiError

400 validation_error
  Datos de entrada invalidos.

401 unauthorized
  Token ausente, expirado o invalido.

403 forbidden
  Token valido pero sin permisos suficientes.

404 not_found
  Recurso no encontrado.

409 invoice_already_sent @ops:send_invoice
  La factura ya fue enviada previamente.

409 duplicate_customer @ops:create_customer
  Ya existe un cliente con ese email.
  ~ existing_customer_id: str

422 invalid_state_transition @ops:update_invoice,send_invoice
  Transicion de estado no permitida.
  ~ current_status: InvoiceStatus
  ~ attempted_status: InvoiceStatus
  ~ allowed_transitions: [InvoiceStatus]

429 rate_limited
  Limite de peticiones excedido.
  ~ retry_after: int

503 service_unavailable
  Servicio temporalmente no disponible.
  ~ estimated_recovery: datetime?

[limits]
headers: X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset
on_exceed: 429 retry_after
max_body: 5MB
max_upload: 25MB

plan: free
  rate: 60/m @key
  rate: 10/m @op:bulk_create_invoices
  quota: 1000/mo @key "peticiones mensuales"
  max_batch: 10

plan: pro
  rate: 600/m @key
  rate: 60/m @op:bulk_create_invoices
  quota: 50000/mo @key "peticiones mensuales"
  max_batch: 100

plan: enterprise
  rate: 6000/m @key
  quota: unlimited
  max_batch: 1000

[flows]
onboard_customer "Alta de cliente y primera factura"
  create_customer.id -> create_invoice(customer_id) -> send_invoice
  Crea cliente, genera su primera factura y la envia por email.

invoice_lifecycle "Ciclo de vida de una factura"
  create_invoice -> update_invoice* -> send_invoice -> ...(espera pago) -> invoice_paid | invoice_overdue
  ? invoice_paid: el cliente paga antes del vencimiento
  ? invoice_overdue: vence sin pago
  Factura se crea draft, se edita, se envia y queda pendiente de pago.

retry_failed_payment "Reintentos de cobro"
  payment_failed -> ...(espera next_retry_at) -> send_invoice -> payment_failed | invoice_paid
  ? payment_failed: reintento falla (max 3)
  ? invoice_paid: reintento exitoso
  Reintento automatico tras fallo de cobro.

bulk_import "Importacion masiva"
  list_customers -> bulk_create_invoices* -> list_invoices
  Obtiene clientes, crea facturas en lotes, verifica resultado.
```

-----

### 14. Reglas de conversion desde OpenAPI

Para generar un documento LAPIS desde OpenAPI 3.x:

1. **[meta]**
- `api` <- `info.title`
- `version` <- `info.version`
- `base` <- `servers[0].url`
- `desc` <- `info.description` (truncar a una linea)
- `auth` <- interpretar `securitySchemes`
1. **[types]**
- Cada esquema en `components.schemas` que se referencia mas de una vez se convierte en un tipo LAPIS.
- Los esquemas referenciados una sola vez se inlinean en la operacion.
- Los `enum` se convierten a la sintaxis `val1 | val2 | val3`.
- Se descartan: `example`, `externalDocs`, `xml`, `discriminator`, `x-*`.
- Los `allOf`/`oneOf`/`anyOf` se resuelven (flatten) antes de convertir.
- Las extensiones `x-since` se mapean a `@since:X.Y`.
- Las extensiones `x-deprecated` o el flag `deprecated` se mapean a `@deprecated`.
1. **[ops]**
- Cada `operationId` se convierte en el nombre de la operacion. Si no existe `operationId`, se genera desde el metodo + ruta en snake_case.
- `summary` o `description` (el mas corto) se usa como descripcion. Maximo una linea.
- Los parametros path, query y header se mapean con su `@ubicacion`.
- El `requestBody` se descompone en campos `>`.
- El esquema de `responses.2xx.content.application/json.schema` se descompone en campos `<`.
- Se descartan: `tags`, `callbacks`, `security` a nivel de operacion, `servers`.
- Operaciones con `deprecated: true` se marcan con `+deprecated`.
- Si la extension `x-paginated` o similar existe, se marca con `+paginated`.
- Si la extension `x-idempotent` existe, se marca con `+idempotent`.
1. **[webhooks]**
- OpenAPI 3.1 soporta webhooks nativamente en `webhooks:`. Cada webhook se convierte a la sintaxis LAPIS.
- Para OpenAPI 3.0, los webhooks pueden estar en `x-webhooks` o en paths especificos (a criterio del conversor).
1. **[errors]**
- Se recolectan todos los esquemas de respuesta 4xx/5xx unicos de todas las operaciones.
- Se agrupan por codigo + esquema identico.
- Si un error aparece en todas las operaciones, se marca como global.
- Si aparece en operaciones especificas, se vincula con `@ops`.
- Los esquemas de error comunes (usados en multiples respuestas) se extraen como tipo en `[types]`.
1. **[limits]**
- No hay mapping directo desde OpenAPI estandar.
- Se pueden extraer de extensiones `x-rateLimit`, `x-quota`, etc. si existen.
- O del campo `info.description` si contiene informacion de rate limiting.
1. **[flows]**
- No hay mapping directo desde OpenAPI.
- Se pueden generar con heuristicas (analisis de dependencias entre schemas) o con asistencia de un LLM.
- Los `links` de OpenAPI 3.x (`responses.*.links`) son la fuente de informacion mas cercana.
1. **Descarte general**
   Se eliminan: `openapi` version, `info.contact`, `info.license`, `info.termsOfService`, `externalDocs`, `tags` definitions, `paths.*.servers`, todos los `x-*` no reconocidos.

-----

### 15. Comparativa de tokens

Estimacion para una API con 11 operaciones, 8 tipos, 3 webhooks, 10 errores, limits y 4 flows:

|Formato           |Tokens estimados|Ratio vs OpenAPI|
|------------------|----------------|----------------|
|OpenAPI YAML      |~6,500          |1x (baseline)   |
|OpenAPI JSON      |~8,400          |1.3x            |
|OpenAPI minificado|~3,900          |0.6x            |
|LAPIS             |~1,500          |0.23x           |

La reduccion principal viene de:

- Eliminacion de metadatos irrelevantes para LLMs (~30%).
- Sintaxis de firmas vs estructura anidada (~25%).
- Sin repeticion de claves JSON/YAML (~15%).
- Descripciones de una linea vs parrafos (~10%).
- Errores agrupados vs repetidos por operacion (~10%).
- Flows como texto narrativo vs links formales (~5%).

-----

### 16. Gramatica formal (EBNF simplificada)

```ebnf
document        = meta_section types_section? ops_section
                  webhooks_section? errors_section?
                  limits_section? flows_section?

(* === META === *)
meta_section    = "[meta]" NL (meta_line NL)+
meta_line       = key ":" SP value

(* === TYPES === *)
types_section   = "[types]" NL (type_def NL)*
type_def        = enum_def | object_def
enum_def        = IDENT ":" SP enum_value (SP "|" SP enum_value)*
object_def      = IDENT ":" NL (field_line NL)+
field_line      = SP SP IDENT "?"? ":" SP type_expr
                  (SP "=" SP default_value)?
                  (SP annotation)*
annotation      = "@since:" VERSION
                | "@deprecated" (SP QUOTED_STRING)?

(* === OPS === *)
ops_section     = "[ops]" NL (operation NL)*
operation       = op_header NL op_desc? (param_line NL)* (output_line NL)*
op_header       = IDENT SP METHOD SP path (SP modifier)* (SP "@since:" VERSION)?
modifier        = "+" IDENT (SP QUOTED_STRING)?
op_desc         = SP SP text NL
param_line      = SP SP ">" SP IDENT "?"? ":" SP type_expr
                  (SP "=" SP default_value)? (SP "@" location)?
output_line     = SP SP "<" SP (IDENT ":" SP type_expr | type_ref)
                  (SP "@header:" IDENT)?
location        = "query" | "header" | "path" | "body"

(* === WEBHOOKS === *)
webhooks_section = "[webhooks]" NL (webhook NL)*
webhook         = webhook_header NL wh_desc? (trigger_line NL)* (wh_output NL)*
webhook_header  = IDENT SP "->" SP METHOD SP path
wh_desc         = SP SP text NL
trigger_line    = SP SP "!" SP text NL
wh_output       = SP SP "<" SP IDENT "?"? ":" SP type_expr
                  (SP "@header:" IDENT)?

(* === ERRORS === *)
errors_section  = "[errors]" NL (comment NL)* (error_def NL)*
error_def       = error_header NL error_desc? (error_field NL)*
error_header    = HTTP_CODE SP IDENT (SP "@ops:" IDENT ("," IDENT)*)?
error_desc      = SP SP text NL
error_field     = SP SP "~" SP IDENT "?"? ":" SP type_expr

(* === LIMITS === *)
limits_section  = "[limits]" NL (limit_line NL | plan_block NL)*
limit_line      = limit_directive
plan_block      = "plan:" SP IDENT NL (SP SP limit_directive NL)+
limit_directive = rate_limit | quota_limit | size_limit | config_line
rate_limit      = "rate:" SP NUMBER "/" WINDOW (SP scope)?
quota_limit     = "quota:" SP (NUMBER "/" PERIOD | "unlimited") (SP scope)? (SP QUOTED_STRING)?
size_limit      = ("max_body" | "max_upload" | "max_response" | "max_batch")
                  ":" SP SIZE_OR_NUMBER
config_line     = ("headers" | "on_exceed") ":" SP text
scope           = "@global" | "@key" | "@ip" | "@user"
                | "@op:" IDENT

(* === FLOWS === *)
flows_section   = "[flows]" NL (flow NL)*
flow            = flow_header NL flow_chain NL flow_conditions? flow_desc?
flow_header     = IDENT SP QUOTED_STRING
flow_chain      = SP SP flow_step (SP "->" SP flow_step)*
flow_step       = IDENT ("." IDENT)? ("(" IDENT ")")? "*"?
                | "...(" text ")"
                | flow_step SP "|" SP flow_step
flow_conditions = (SP SP "?" SP IDENT ":" SP text NL)*
flow_desc       = (SP SP text NL)+

(* === COMMON === *)
type_expr       = scalar | IDENT | "[" type_expr "]" | "{" field_list "}"
                | "{" scalar ":" type_expr "}"
scalar          = "str" | "int" | "float" | "bool" | "date" | "datetime"
                | "file" | "any"
type_ref        = IDENT | "[" IDENT "]"
field_list      = inline_field ("," SP inline_field)*
inline_field    = IDENT "?"? ":" SP type_expr
comment         = "#" text

METHOD          = "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
HTTP_CODE       = DIGIT DIGIT DIGIT
path            = "/" (segment ("/" segment)*)?
segment         = text | "{" IDENT "}"
IDENT           = [a-zA-Z_][a-zA-Z0-9_]*
VERSION         = DIGIT+ "." DIGIT+
WINDOW          = "s" | "m" | "h" | "d"
PERIOD          = "d" | "w" | "mo" | "y"
SIZE_OR_NUMBER  = NUMBER UNIT?
UNIT            = "KB" | "MB" | "GB"
QUOTED_STRING   = '"' [^"]* '"'
NUMBER          = DIGIT+
NL              = newline
SP              = " "
```

-----

### 17. Notas de implementacion

Un conversor OpenAPI -> LAPIS deberia:

1. Resolver todos los `$ref` antes de procesar.
2. Aplanar `allOf` combinando propiedades.
3. Para `oneOf`/`anyOf`, elegir la variante mas comun o usar `any` si la union es compleja.
4. Truncar descripciones a 80 caracteres maximo.
5. Omitir operaciones marcadas como `deprecated` si se configura asi (por defecto: incluir con `+deprecated`).
6. Generar nombres de operacion desde `operationId`, o sintetizar como `metodo_recurso`.
7. Recolectar errores de todas las operaciones, deduplicar por codigo+esquema, y generar `[errors]`.
8. Generar `[webhooks]` desde OpenAPI 3.1 `webhooks:` o extensiones `x-webhooks`.
9. Inferir `[flows]` desde `links` si existen, o dejar la seccion vacia para rellenar manualmente.
10. Generar `[limits]` desde extensiones `x-rateLimit` o similar, o dejar vacia.

-----

### 18. Extensiones de archivo

- Los documentos LAPIS usan la extension `.lapis`.
- El MIME type sugerido es `text/lapis` (no registrado formalmente).
- La codificacion debe ser siempre UTF-8 sin BOM.

-----

### 19. Versionado de la spec

La version de la especificacion LAPIS se indica en la primera linea del documento como comentario:

```
# LAPIS v0.1.0
```

Esto no es obligatorio, pero se recomienda para que herramientas y LLMs identifiquen la version de la sintaxis.

-----

### 20. Licencia

LAPIS specification v0.1.0 - Released under CC BY 4.0.