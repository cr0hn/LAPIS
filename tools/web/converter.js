/**
 * OpenAPI 3.x -> LAPIS v0.1.0 Converter
 *
 * Implements conversion rules from the LAPIS specification, section 14.
 * Entry point: convertOpenApiToLapis(openapiObject) -> string
 */

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function truncate(text, max) {
  if (!text) return '';
  const single = text.replace(/\s+/g, ' ').trim();
  if (single.length <= max) return single;
  return single.slice(0, max - 3).trimEnd() + '...';
}

function toSnakeCase(str) {
  return str
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/([a-z])([A-Z])/g, '$1_$2')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .toLowerCase();
}

function isPascalCase(str) {
  return /^[A-Z][a-zA-Z0-9]*$/.test(str);
}

// ---------------------------------------------------------------------------
// $ref resolution
// ---------------------------------------------------------------------------

function resolveRef(ref, root) {
  if (!ref || !ref.startsWith('#/')) return null;
  const parts = ref.replace('#/', '').split('/');
  let node = root;
  for (const p of parts) {
    const decoded = p.replace(/~1/g, '/').replace(/~0/g, '~');
    node = node?.[decoded];
    if (node === undefined) return null;
  }
  return node;
}

/**
 * Resolve $ref pointers in an object tree.
 *
 * Strategy: references to known schema names (components/schemas/*) are NOT
 * fully expanded -- they are replaced with a lightweight stub containing only
 * `_refName` (and the original schema metadata). This avoids the exponential
 * blow-up that occurs with large, deeply-interconnected specs.
 *
 * Non-schema refs (parameters, requestBodies, responses, etc.) ARE expanded
 * inline, but with a depth cap to prevent infinite recursion.
 */
function resolveAllRefs(obj, root, knownSchemas, depth, ancestors) {
  if (!obj || typeof obj !== 'object') return obj;
  if (depth === undefined) depth = 0;
  if (!ancestors) ancestors = new Set();

  var MAX_DEPTH = 64;
  if (depth > MAX_DEPTH) return obj;

  if (Array.isArray(obj)) {
    return obj.map(function (item) {
      return resolveAllRefs(item, root, knownSchemas, depth, ancestors);
    });
  }

  if (obj.$ref) {
    var refPath = obj.$ref;
    var refName = refPath.split('/').pop();

    // If it points to a known schema, return a lightweight stub
    if (refPath.startsWith('#/components/schemas/') && knownSchemas) {
      return { _refName: refName, $ref: refPath };
    }

    // Circular guard
    if (ancestors.has(refPath)) {
      return { _refName: refName, _circular: true };
    }

    var resolved = resolveRef(refPath, root);
    if (!resolved) return obj;

    var newAncestors = new Set(ancestors);
    newAncestors.add(refPath);

    var result = resolveAllRefs(resolved, root, knownSchemas, depth + 1, newAncestors);
    if (result && typeof result === 'object' && !Array.isArray(result)) {
      result._refName = refName;
    }
    return result;
  }

  var out = {};
  for (var key in obj) {
    if (!obj.hasOwnProperty(key)) continue;
    out[key] = resolveAllRefs(obj[key], root, knownSchemas, depth + 1, ancestors);
  }
  return out;
}

/**
 * Resolve $ref pointers within a single schema definition (for [types]).
 * Only goes one level deep for properties -- nested schema refs become stubs.
 */
function resolveSchemaRefs(schema, root, knownSchemas, depth, ancestors) {
  if (!schema || typeof schema !== 'object') return schema;
  if (depth === undefined) depth = 0;
  if (!ancestors) ancestors = new Set();

  if (depth > 16) return schema;

  if (Array.isArray(schema)) {
    return schema.map(function (item) {
      return resolveSchemaRefs(item, root, knownSchemas, depth + 1, ancestors);
    });
  }

  if (schema.$ref) {
    var refPath = schema.$ref;
    var refName = refPath.split('/').pop();

    if (knownSchemas && knownSchemas.has(refName)) {
      return { _refName: refName };
    }

    if (ancestors.has(refPath)) {
      return { _refName: refName, _circular: true };
    }

    var resolved = resolveRef(refPath, root);
    if (!resolved) return schema;

    var newAnc = new Set(ancestors);
    newAnc.add(refPath);
    var result = resolveSchemaRefs(resolved, root, knownSchemas, depth + 1, newAnc);
    if (result && typeof result === 'object' && !Array.isArray(result)) {
      result._refName = refName;
    }
    return result;
  }

  var out = {};
  for (var key in schema) {
    if (!schema.hasOwnProperty(key)) continue;
    out[key] = resolveSchemaRefs(schema[key], root, knownSchemas, depth + 1, ancestors);
  }
  return out;
}

// ---------------------------------------------------------------------------
// allOf / oneOf / anyOf flattening
// ---------------------------------------------------------------------------

function flattenCompositions(schema, depth) {
  if (!schema || typeof schema !== 'object') return schema;
  depth = depth || 0;
  if (depth > 20) return schema;

  // Don't flatten stubs (schema refs resolved to stubs)
  if (schema._refName && !schema.properties && !schema.allOf && !schema.oneOf && !schema.anyOf) {
    return schema;
  }

  if (schema.allOf) {
    let merged = {};
    let mergedProps = {};
    let mergedRequired = [];
    for (const sub of schema.allOf) {
      const flat = flattenCompositions(sub, depth + 1);
      if (flat.properties) {
        Object.assign(mergedProps, flat.properties);
      }
      if (flat.required) {
        mergedRequired = mergedRequired.concat(flat.required);
      }
      for (const [k, v] of Object.entries(flat)) {
        if (k !== 'properties' && k !== 'required' && k !== 'allOf') {
          merged[k] = v;
        }
      }
    }
    merged.properties = mergedProps;
    if (mergedRequired.length) merged.required = [...new Set(mergedRequired)];
    const { allOf, ...rest } = schema;
    for (const [k, v] of Object.entries(rest)) {
      if (k !== 'properties' && k !== 'required') {
        merged[k] = v;
      } else if (k === 'properties') {
        Object.assign(merged.properties, v);
      } else if (k === 'required') {
        merged.required = [...new Set([...(merged.required || []), ...v])];
      }
    }
    return flattenCompositions(merged, depth + 1);
  }

  if (schema.oneOf || schema.anyOf) {
    const variants = schema.oneOf || schema.anyOf;
    if (variants.length === 1) return flattenCompositions(variants[0], depth + 1);
    return { type: 'any', _note: 'union' };
  }

  if (schema.properties) {
    const newProps = {};
    for (const [k, v] of Object.entries(schema.properties)) {
      newProps[k] = flattenCompositions(v, depth + 1);
    }
    schema.properties = newProps;
  }

  if (schema.items) {
    schema.items = flattenCompositions(schema.items, depth + 1);
  }

  if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
    schema.additionalProperties = flattenCompositions(schema.additionalProperties, depth + 1);
  }

  return schema;
}

// ---------------------------------------------------------------------------
// Reference counting
// ---------------------------------------------------------------------------

function countRefs(obj) {
  const counts = {};
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (node.$ref) {
      const name = node.$ref.split('/').pop();
      counts[name] = (counts[name] || 0) + 1;
    }
    for (const v of Object.values(node)) walk(v);
  };
  walk(obj);
  return counts;
}

// ---------------------------------------------------------------------------
// Type mapping (OpenAPI -> LAPIS)
// ---------------------------------------------------------------------------

function mapType(schema, typeNames, inline) {
  if (!schema) return 'any';

  if (schema._refName && typeNames.has(schema._refName)) {
    return schema._refName;
  }

  if (schema.enum) {
    if (schema._refName && typeNames.has(schema._refName)) return schema._refName;
    return schema.enum.join(' | ');
  }

  const nullable = schema.nullable ||
    (Array.isArray(schema.type) && schema.type.includes('null'));
  let baseType = Array.isArray(schema.type)
    ? schema.type.find(t => t !== 'null') || 'any'
    : schema.type;

  if (baseType === 'any' && schema._note === 'union') return 'any';

  const typeMap = {
    string: () => {
      if (schema.format === 'date') return 'date';
      if (schema.format === 'date-time') return 'datetime';
      if (schema.format === 'binary') return 'file';
      return 'str';
    },
    integer: () => 'int',
    number: () => 'float',
    boolean: () => 'bool',
    array: () => {
      const itemType = mapType(schema.items, typeNames, true);
      return `[${itemType}]`;
    },
    object: () => {
      if (schema.additionalProperties === true ||
        (schema.additionalProperties && typeof schema.additionalProperties === 'object' && !schema.properties)) {
        const valType = schema.additionalProperties === true
          ? 'any'
          : mapType(schema.additionalProperties, typeNames, true);
        return `{str:${valType}}`;
      }
      if (schema.properties && inline) {
        return formatInlineObject(schema, typeNames);
      }
      if (schema._refName) return schema._refName;
      return 'any';
    }
  };

  let result = (typeMap[baseType] || (() => baseType || 'any'))();
  if (nullable && !result.endsWith('?')) result += '?';
  return result;
}

function formatInlineObject(schema, typeNames) {
  const required = new Set(schema.required || []);
  const fields = Object.entries(schema.properties || {}).map(([name, prop]) => {
    const opt = required.has(name) ? '' : '?';
    const t = mapType(prop, typeNames, true);
    return `${name}${opt}: ${t}`;
  });
  return `{${fields.join(', ')}}`;
}

// ---------------------------------------------------------------------------
// [meta] generation
// ---------------------------------------------------------------------------

function generateMeta(spec) {
  const lines = ['[meta]'];
  const info = spec.info || {};

  lines.push(`api: ${info.title || 'Untitled API'}`);

  if (spec.servers && spec.servers.length > 0) {
    let base = spec.servers[0].url || '';
    base = base.replace(/\/$/, '');
    lines.push(`base: ${base}`);
  }

  if (info.version) lines.push(`version: ${info.version}`);
  if (info.description) lines.push(`desc: ${truncate(info.description, 80)}`);

  const auth = interpretAuth(spec);
  if (auth) lines.push(`auth: ${auth}`);

  return lines.join('\n');
}

function interpretAuth(spec) {
  const schemes = spec.components?.securitySchemes;
  if (!schemes) return null;

  for (const [, scheme] of Object.entries(schemes)) {
    if (scheme.type === 'http') {
      if (scheme.scheme === 'bearer') return 'bearer header:Authorization';
      if (scheme.scheme === 'basic') return 'basic';
    }
    if (scheme.type === 'apiKey') {
      const loc = scheme.in === 'header' ? 'header' : 'query';
      return `apikey ${loc}:${scheme.name}`;
    }
    if (scheme.type === 'oauth2') {
      const flows = scheme.flows || {};
      const tokenUrl = flows.clientCredentials?.tokenUrl ||
        flows.authorizationCode?.tokenUrl ||
        flows.password?.tokenUrl || '';
      return `oauth2 ${tokenUrl}`;
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// [types] generation
// ---------------------------------------------------------------------------

function generateTypes(schemas, typeNames, refCounts) {
  if (!schemas || Object.keys(schemas).length === 0) return '';

  const lines = ['[types]'];
  const sortedNames = Object.keys(schemas).sort((a, b) => {
    const aIsEnum = !!schemas[a].enum;
    const bIsEnum = !!schemas[b].enum;
    if (aIsEnum && !bIsEnum) return -1;
    if (!aIsEnum && bIsEnum) return 1;
    return 0;
  });

  let prevWasEnum = true;
  let objectCount = 0;
  for (const name of sortedNames) {
    const schema = schemas[name];
    const isEnum = !!schema.enum;

    if (isEnum) {
      lines.push(`${name}: ${schema.enum.join(' | ')}`);
      prevWasEnum = true;
    } else if (schema.type === 'object' || schema.properties) {
      if (lines.length > 1) lines.push('');
      lines.push(...formatObjectType(name, schema, typeNames));
      prevWasEnum = false;
      objectCount++;
    }
  }

  return lines.join('\n');
}

function formatObjectType(name, schema, typeNames) {
  const lines = [`${name}:`];
  const required = new Set(schema.required || []);
  const props = schema.properties || {};

  for (const [field, prop] of Object.entries(props)) {
    const opt = required.has(field) ? '' : '?';
    const t = mapType(prop, typeNames, false);
    let line = `  ${field}${opt}: ${t}`;

    if (prop.default !== undefined) {
      const defVal = typeof prop.default === 'string'
        ? `"${prop.default}"`
        : String(prop.default);
      line += ` = ${defVal}`;
    }

    const annotations = [];
    if (prop['x-since']) annotations.push(`@since:${prop['x-since']}`);
    if (prop.deprecated || prop['x-deprecated']) {
      let note = '@deprecated';
      const msg = typeof prop['x-deprecated'] === 'string' ? prop['x-deprecated'] : '';
      if (msg) note += ` "${msg}"`;
      annotations.push(note);
    }
    if (annotations.length) line += ' ' + annotations.join(' ');

    lines.push(line);
  }

  return lines;
}

// ---------------------------------------------------------------------------
// [ops] generation
// ---------------------------------------------------------------------------

function generateOps(spec, typeNames) {
  const paths = spec.paths;
  if (!paths) return '';

  const ops = [];
  const methods = ['get', 'post', 'put', 'patch', 'delete'];

  for (const [path, pathItem] of Object.entries(paths)) {
    for (const method of methods) {
      const op = pathItem[method];
      if (!op) continue;
      ops.push(formatOperation(op, method, path, spec, typeNames));
    }
  }

  if (ops.length === 0) return '';
  return '[ops]\n' + ops.join('\n\n');
}

function formatOperation(op, method, path, spec, typeNames) {
  const lines = [];

  const name = op.operationId || synthesizeOpName(method, path);
  const methodUpper = method.toUpperCase();

  let header = `${name} ${methodUpper} ${path}`;

  const modifiers = [];
  if (op.deprecated) modifiers.push('+deprecated');
  if (op['x-paginated']) modifiers.push('+paginated');
  if (op['x-idempotent']) modifiers.push('+idempotent');
  if (op['x-stream']) modifiers.push('+stream');
  if (modifiers.length) header += ' ' + modifiers.join(' ');

  if (op['x-since']) header += ` @since:${op['x-since']}`;

  lines.push(header);

  const desc = truncate(
    (op.summary && op.description)
      ? (op.summary.length <= op.description.length ? op.summary : op.description)
      : (op.summary || op.description || ''),
    80
  );
  if (desc) lines.push(`  ${desc}`);

  const params = formatInputParams(op, method, path, typeNames);
  lines.push(...params);

  const output = formatOutputFields(op, typeNames);
  lines.push(...output);

  return lines.join('\n');
}

function synthesizeOpName(method, path) {
  const clean = path.replace(/\{[^}]+\}/g, '').replace(/^\/|\/$/g, '');
  const parts = clean.split('/').filter(Boolean);
  const resource = parts[parts.length - 1] || 'resource';

  const prefixes = {
    get: parts.length > 1 || path.includes('{') ? 'get' : 'list',
    post: 'create',
    put: 'update',
    patch: 'update',
    delete: 'delete'
  };

  return toSnakeCase(`${prefixes[method]}_${resource}`);
}

function formatInputParams(op, method, path, typeNames) {
  const lines = [];
  const pathParams = new Set((path.match(/\{([^}]+)\}/g) || []).map(p => p.slice(1, -1)));
  const bodyMethods = new Set(['post', 'put', 'patch']);

  if (op.parameters) {
    for (const param of op.parameters) {
      const paramSchema = param.schema || { type: 'string' };
      const t = mapType(paramSchema, typeNames, true);
      const opt = param.required ? '' : '?';
      let line = `  > ${param.name}${opt}: ${t}`;

      if (param.schema?.default !== undefined) {
        const defVal = typeof param.schema.default === 'string'
          ? `"${param.schema.default}"`
          : String(param.schema.default);
        line += ` = ${defVal}`;
      }

      const isInPath = pathParams.has(param.name);
      if (!isInPath && param.in === 'header') {
        line += ' @header';
      }

      lines.push(line);
    }
  }

  if (op.requestBody) {
    const content = op.requestBody.content;
    const jsonContent = content?.['application/json'] || content?.['*/*'];
    if (jsonContent?.schema) {
      const schema = jsonContent.schema;
      if (schema.properties) {
        const required = new Set(schema.required || []);
        for (const [field, prop] of Object.entries(schema.properties)) {
          const opt = required.has(field) ? '' : '?';
          const t = mapType(prop, typeNames, true);
          let line = `  > ${field}${opt}: ${t}`;

          if (prop.default !== undefined) {
            const defVal = typeof prop.default === 'string'
              ? `"${prop.default}"`
              : String(prop.default);
            line += ` = ${defVal}`;
          }

          lines.push(line);
        }
      } else if (schema._refName && typeNames.has(schema._refName)) {
        lines.push(`  > ${toSnakeCase(schema._refName)}: ${schema._refName}`);
      }
    }

    const formContent = content?.['multipart/form-data'];
    if (formContent?.schema?.properties) {
      const required = new Set(formContent.schema.required || []);
      for (const [field, prop] of Object.entries(formContent.schema.properties)) {
        const opt = required.has(field) ? '' : '?';
        const t = mapType(prop, typeNames, true);
        lines.push(`  > ${field}${opt}: ${t}`);
      }
    }
  }

  return lines;
}

function formatOutputFields(op, typeNames) {
  const lines = [];
  const responses = op.responses || {};

  const successCode = Object.keys(responses).find(c => c.startsWith('2')) || '200';
  const successResp = responses[successCode];
  if (!successResp) return lines;

  const content = successResp.content;
  const jsonContent = content?.['application/json'] || content?.['*/*'];
  if (!jsonContent?.schema) return lines;

  const schema = jsonContent.schema;

  if (schema._refName && typeNames.has(schema._refName)) {
    lines.push(`  < ${schema._refName}`);
    return lines;
  }

  if (schema.type === 'array' && schema.items) {
    if (schema.items._refName && typeNames.has(schema.items._refName)) {
      lines.push(`  < [${schema.items._refName}]`);
    } else {
      const t = mapType(schema.items, typeNames, true);
      lines.push(`  < [${t}]`);
    }
    return lines;
  }

  if (schema.properties) {
    const paginationFields = new Set(['page', 'total_count', 'has_more', 'total', 'per_page', 'limit', 'offset', 'next', 'previous']);
    const nonPaginationProps = Object.entries(schema.properties)
      .filter(([k]) => !paginationFields.has(k));

    if (nonPaginationProps.length === 1) {
      const [, prop] = nonPaginationProps[0];
      if (prop.type === 'array' && prop.items?._refName && typeNames.has(prop.items._refName)) {
        lines.push(`  < [${prop.items._refName}]`);
        return lines;
      }
    }

    for (const [field, prop] of Object.entries(schema.properties)) {
      if (paginationFields.has(field)) continue;
      const t = mapType(prop, typeNames, true);
      lines.push(`  < ${field}: ${t}`);
    }
  }

  return lines;
}

// ---------------------------------------------------------------------------
// [webhooks] generation
// ---------------------------------------------------------------------------

function generateWebhooks(spec, typeNames) {
  const webhooks = spec.webhooks || spec['x-webhooks'];
  if (!webhooks || Object.keys(webhooks).length === 0) return '';

  const lines = ['[webhooks]'];
  const entries = Object.entries(webhooks);

  for (let i = 0; i < entries.length; i++) {
    const [name, hook] = entries[i];
    if (i > 0) lines.push('');

    const method = Object.keys(hook).find(k => ['get', 'post', 'put', 'patch', 'delete'].includes(k)) || 'post';
    const op = hook[method] || {};
    const eventName = op.operationId || toSnakeCase(name);
    const suggestedPath = `/webhooks/${name.replace(/_/g, '-')}`;

    lines.push(`${eventName} -> ${method.toUpperCase()} ${suggestedPath}`);

    const desc = truncate(op.summary || op.description || '', 80);
    if (desc) lines.push(`  ${desc}`);

    if (op['x-triggers']) {
      const triggers = Array.isArray(op['x-triggers']) ? op['x-triggers'] : [op['x-triggers']];
      for (const t of triggers) {
        lines.push(`  ! ${t}`);
      }
    }

    const schema = op.requestBody?.content?.['application/json']?.schema;
    if (schema?.properties) {
      for (const [field, prop] of Object.entries(schema.properties)) {
        const t = mapType(prop, typeNames, true);
        let line = `  < ${field}: ${t}`;
        if (prop['x-header']) line += ` @header:${prop['x-header']}`;
        lines.push(line);
      }
    }
  }

  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// [errors] generation
// ---------------------------------------------------------------------------

function generateErrors(spec, typeNames) {
  const paths = spec.paths || {};
  const errorMap = {};
  const errorOps = {};

  const allOps = [];
  for (const [, pathItem] of Object.entries(paths)) {
    for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
      if (pathItem[method]) {
        allOps.push(pathItem[method]);
      }
    }
  }

  for (const op of allOps) {
    const opName = op.operationId || 'unknown';
    const responses = op.responses || {};

    for (const [code, resp] of Object.entries(responses)) {
      const codeNum = parseInt(code, 10);
      if (isNaN(codeNum) || codeNum < 400) continue;

      const desc = truncate(resp.description || '', 80);
      const schema = resp.content?.['application/json']?.schema;
      const fingerprint = `${code}_${desc}`;

      if (!errorMap[fingerprint]) {
        errorMap[fingerprint] = { code: codeNum, desc, schema, ops: new Set() };
      }
      errorMap[fingerprint].ops.add(opName);
    }
  }

  if (Object.keys(errorMap).length === 0) return '';

  const totalOps = allOps.length;
  const lines = ['[errors]'];

  const hasCommonErrorType = typeNames.has('ApiError') || typeNames.has('Error');
  const errorTypeName = typeNames.has('ApiError') ? 'ApiError' : (typeNames.has('Error') ? 'Error' : null);
  if (errorTypeName) {
    lines.push(`# Base structure: ${errorTypeName}`);
    lines.push('');
  }

  const errors = Object.values(errorMap).sort((a, b) => a.code - b.code);
  let prevCode = null;

  for (const err of errors) {
    if (prevCode !== null && prevCode !== err.code) lines.push('');
    prevCode = err.code;

    const isGlobal = err.ops.size >= totalOps * 0.7;
    const errorName = guessErrorName(err.code, err.desc);
    let header = `${err.code} ${errorName}`;

    if (!isGlobal && err.ops.size > 0) {
      header += ` @ops:${[...err.ops].join(',')}`;
    }

    lines.push(header);
    if (err.desc) lines.push(`  ${err.desc}`);

    if (err.schema?.properties && !errorTypeName) {
      for (const [field, prop] of Object.entries(err.schema.properties)) {
        const t = mapType(prop, typeNames, true);
        lines.push(`  ~ ${field}: ${t}`);
      }
    }
  }

  return lines.join('\n');
}

function guessErrorName(code, desc) {
  const descLower = (desc || '').toLowerCase();

  const codeNames = {
    400: 'validation_error',
    401: 'unauthorized',
    403: 'forbidden',
    404: 'not_found',
    405: 'method_not_allowed',
    409: 'conflict',
    410: 'gone',
    415: 'unsupported_media_type',
    422: 'unprocessable_entity',
    429: 'rate_limited',
    500: 'internal_error',
    502: 'bad_gateway',
    503: 'service_unavailable',
    504: 'gateway_timeout',
  };

  if (descLower.includes('rate limit')) return 'rate_limited';
  if (descLower.includes('unauthorized') || descLower.includes('authentication')) return 'unauthorized';
  if (descLower.includes('forbidden') || descLower.includes('permission')) return 'forbidden';
  if (descLower.includes('not found')) return 'not_found';
  if (descLower.includes('conflict')) return 'conflict';
  if (descLower.includes('validation') || descLower.includes('invalid')) return 'validation_error';

  return codeNames[code] || `error_${code}`;
}

// ---------------------------------------------------------------------------
// [limits] generation
// ---------------------------------------------------------------------------

function generateLimits(spec) {
  const limits = spec['x-rateLimit'] || spec['x-rate-limit'] || spec['x-limits'];
  if (!limits) return '';

  const lines = ['[limits]'];

  if (limits.headers) {
    const hdrs = Array.isArray(limits.headers) ? limits.headers.join(', ') : limits.headers;
    lines.push(`headers: ${hdrs}`);
  }

  if (limits.onExceed || limits.on_exceed) {
    lines.push(`on_exceed: ${limits.onExceed || limits.on_exceed}`);
  }

  if (limits.maxBody || limits.max_body) {
    lines.push(`max_body: ${limits.maxBody || limits.max_body}`);
  }

  if (limits.plans) {
    for (const [planName, plan] of Object.entries(limits.plans)) {
      lines.push('');
      lines.push(`plan: ${planName}`);
      if (plan.rate) lines.push(`  rate: ${plan.rate}`);
      if (plan.quota) lines.push(`  quota: ${plan.quota}`);
      if (plan.maxBatch || plan.max_batch) {
        lines.push(`  max_batch: ${plan.maxBatch || plan.max_batch}`);
      }
    }
  } else {
    if (limits.rate) lines.push(`rate: ${limits.rate}`);
    if (limits.quota) lines.push(`quota: ${limits.quota}`);
  }

  return lines.length > 1 ? lines.join('\n') : '';
}

// ---------------------------------------------------------------------------
// [flows] generation
// ---------------------------------------------------------------------------

function generateFlows(spec) {
  const links = collectLinks(spec);
  if (links.length === 0) return '';

  const lines = ['[flows]'];
  for (const chain of links) {
    const name = toSnakeCase(chain[0]) + '_flow';
    const chainStr = chain.join(' -> ');
    lines.push(`${name} "${chain[0]} flow"`);
    lines.push(`  ${chainStr}`);
  }
  return lines.join('\n');
}

function collectLinks(spec) {
  const chains = [];
  const paths = spec.paths || {};

  for (const [, pathItem] of Object.entries(paths)) {
    for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
      const op = pathItem[method];
      if (!op?.responses) continue;
      for (const [, resp] of Object.entries(op.responses)) {
        if (!resp.links) continue;
        for (const [, link] of Object.entries(resp.links)) {
          const target = link.operationId;
          if (target && op.operationId) {
            chains.push([op.operationId, target]);
          }
        }
      }
    }
  }
  return chains;
}

// ---------------------------------------------------------------------------
// Main converter
// ---------------------------------------------------------------------------

function convertOpenApiToLapis(spec) {
  if (!spec || typeof spec !== 'object') {
    throw new Error('Invalid OpenAPI specification: expected an object.');
  }

  if (!spec.openapi && !spec.swagger) {
    throw new Error('Not a valid OpenAPI document (missing "openapi" or "swagger" field).');
  }

  const root = deepClone(spec);
  const refCounts = countRefs(root);

  // Determine which schemas become named LAPIS types
  const typeNames = new Set();
  const schemas = root.components?.schemas || {};
  for (const name of Object.keys(schemas)) {
    if (refCounts[name] >= 1 || Object.keys(schemas).length <= 20) {
      typeNames.add(name);
    }
  }

  // Resolve schemas individually (shallow: nested schema refs become stubs)
  const resolvedSchemas = {};
  for (const name of Object.keys(schemas)) {
    let s = resolveSchemaRefs(schemas[name], root, typeNames, 0, new Set());
    s = flattenCompositions(s);
    resolvedSchemas[name] = s;
  }

  // Resolve the rest of the spec (paths, webhooks, etc.) with schema-aware stubs
  const resolved = resolveAllRefs(root, root, typeNames, 0, new Set());

  const filteredSchemas = {};
  for (const name of typeNames) {
    if (resolvedSchemas[name]) {
      filteredSchemas[name] = resolvedSchemas[name];
    }
  }

  const sections = [];

  sections.push(generateMeta(resolved));

  const typesSection = generateTypes(filteredSchemas, typeNames, refCounts);
  if (typesSection) sections.push(typesSection);

  const opsSection = generateOps(resolved, typeNames);
  if (opsSection) sections.push(opsSection);

  const webhooksSection = generateWebhooks(resolved, typeNames);
  if (webhooksSection) sections.push(webhooksSection);

  const errorsSection = generateErrors(resolved, typeNames);
  if (errorsSection) sections.push(errorsSection);

  const limitsSection = generateLimits(resolved);
  if (limitsSection) sections.push(limitsSection);

  const flowsSection = generateFlows(resolved);
  if (flowsSection) sections.push(flowsSection);

  return sections.join('\n\n');
}

// ---------------------------------------------------------------------------
// Token estimation
// ---------------------------------------------------------------------------

function estimateTokens(text) {
  return Math.ceil(text.length / 4);
}
