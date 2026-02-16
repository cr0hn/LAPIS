/**
 * LAPIS Syntax Highlighter
 *
 * Context-aware, line-by-line tokenizer based on the LAPIS EBNF grammar.
 * Entry point: highlightLapis(lapisText) -> htmlString
 */

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const SECTION_NAMES = new Set(['meta', 'types', 'ops', 'webhooks', 'errors', 'limits', 'flows']);
const HTTP_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);
const SCALAR_TYPES = new Set(['str', 'int', 'float', 'bool', 'date', 'datetime', 'file', 'any']);
const META_KEYS = new Set(['api', 'base', 'version', 'desc', 'auth', 'format']);
const LIMIT_KEYS = new Set(['rate', 'quota', 'max_body', 'max_upload', 'max_response', 'max_batch', 'headers', 'on_exceed', 'plan']);

// ---------------------------------------------------------------------------
// Escaping
// ---------------------------------------------------------------------------

function esc(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function span(cls, text) {
  return '<span class="' + cls + '">' + esc(text) + '</span>';
}

function spanRaw(cls, html) {
  return '<span class="' + cls + '">' + html + '</span>';
}

// ---------------------------------------------------------------------------
// Inline tokenizers
// ---------------------------------------------------------------------------

function highlightTypeExpr(expr) {
  var trimmed = expr.trim();

  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    var inner = trimmed.slice(1, -1);
    return span('lp-punct', '[') + highlightTypeExpr(inner) + span('lp-punct', ']');
  }

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    var inner2 = trimmed.slice(1, -1);
    var mapMatch = inner2.match(/^(str|int|float)\s*:\s*(.+)$/);
    if (mapMatch) {
      return span('lp-punct', '{') +
        span('lp-scalar', mapMatch[1]) +
        span('lp-punct', ':') +
        highlightTypeExpr(mapMatch[2]) +
        span('lp-punct', '}');
    }
    return span('lp-punct', '{') + highlightInlineFields(inner2) + span('lp-punct', '}');
  }

  if (trimmed.endsWith('?')) {
    return highlightTypeExpr(trimmed.slice(0, -1)) + span('lp-punct', '?');
  }

  if (trimmed.includes(' | ')) {
    var parts = trimmed.split(' | ');
    return parts.map(function(p) { return span('lp-string', p.trim()); }).join(span('lp-operator', ' | '));
  }

  if (SCALAR_TYPES.has(trimmed)) {
    return span('lp-scalar', trimmed);
  }

  if (/^[A-Z]/.test(trimmed)) {
    return span('lp-type', trimmed);
  }

  return esc(trimmed);
}

function highlightInlineFields(text) {
  var parts = [];
  var depth = 0;
  var current = '';

  for (var i = 0; i < text.length; i++) {
    var ch = text[i];
    if ((ch === '[' || ch === '{') && depth >= 0) depth++;
    if ((ch === ']' || ch === '}') && depth > 0) depth--;
    if (ch === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());

  return parts.map(function(part) {
    var m = part.match(/^(\w+)(\?)?:\s*(.+)$/);
    if (m) {
      return span('lp-field', m[1]) +
        (m[2] ? span('lp-punct', '?') : '') +
        span('lp-punct', ':') + ' ' +
        highlightTypeExpr(m[3]);
    }
    return esc(part);
  }).join(span('lp-punct', ',') + ' ');
}

function highlightPathFull(pathStr) {
  var result = '';
  var i = 0;
  while (i < pathStr.length) {
    if (pathStr[i] === '{') {
      var end = pathStr.indexOf('}', i);
      if (end !== -1) {
        result += span('lp-path-param', pathStr.slice(i, end + 1));
        i = end + 1;
      } else {
        result += esc(pathStr[i]);
        i++;
      }
    } else {
      var j = i;
      while (j < pathStr.length && pathStr[j] !== '{') j++;
      result += span('lp-path', pathStr.slice(i, j));
      i = j;
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Line highlighters by section
// ---------------------------------------------------------------------------

function highlightMetaLine(line) {
  var match = line.match(/^(\s*)(\w+)(\s*:\s*)(.*)$/);
  if (!match) return esc(line);

  var indent = match[1];
  var key = match[2];
  var colon = match[3];
  var value = match[4];
  var result = esc(indent);

  if (META_KEYS.has(key)) {
    result += span('lp-key', key);
  } else {
    result += esc(key);
  }

  result += span('lp-punct', colon);
  result += span('lp-value', value);
  return result;
}

function highlightTypeLine(line) {
  var trimmed = line.trimStart();
  var indent = line.slice(0, line.length - trimmed.length);

  // Enum definition: TypeName: val1 | val2 | val3
  if (/^[A-Z]\w*:\s+.+\|/.test(trimmed)) {
    var colonIdx = trimmed.indexOf(':');
    var name = trimmed.slice(0, colonIdx);
    var rest = trimmed.slice(colonIdx + 1).trim();
    var values = rest.split(/\s*\|\s*/);
    return esc(indent) + span('lp-type', name) + span('lp-punct', ':') + ' ' +
      values.map(function(v) { return span('lp-string', v.trim()); }).join(span('lp-operator', ' | '));
  }

  // Object type header: TypeName:
  if (/^[A-Z]\w*:$/.test(trimmed)) {
    var typeName = trimmed.slice(0, -1);
    return esc(indent) + span('lp-type', typeName) + span('lp-punct', ':');
  }

  // Field line
  if (trimmed.startsWith('  ') || indent.length >= 2) {
    return highlightFieldLine(line);
  }

  return esc(line);
}

function highlightFieldLine(line) {
  var match = line.match(/^(\s+)(\w+)(\??)(:\s*)(.+)$/);
  if (!match) return esc(line);

  var indent = match[1];
  var field = match[2];
  var opt = match[3];
  var colon = match[4];
  var rest = match[5];
  var result = esc(indent) + span('lp-field', field);
  if (opt) result += span('lp-punct', '?');
  result += span('lp-punct', colon);

  var annotations = [];
  var typeAndDefault = rest;

  var annRegex = /@(since:\d+\.\d+|deprecated(?:\s+"[^"]*")?)/g;
  var annMatch;
  while ((annMatch = annRegex.exec(rest)) !== null) {
    annotations.push(annMatch[0]);
  }
  if (annotations.length) {
    typeAndDefault = rest.slice(0, rest.indexOf(annotations[0])).trim();
  }

  var defaultMatch = typeAndDefault.match(/^(.+?)\s*=\s*(.+)$/);
  if (defaultMatch) {
    result += highlightTypeExpr(defaultMatch[1]);
    result += ' ' + span('lp-punct', '=') + ' ';
    var defVal = defaultMatch[2];
    if (defVal.startsWith('"') && defVal.endsWith('"')) {
      result += span('lp-string', defVal);
    } else {
      result += span('lp-number', defVal);
    }
  } else {
    result += highlightTypeExpr(typeAndDefault);
  }

  for (var ai = 0; ai < annotations.length; ai++) {
    result += ' ' + span('lp-annotation', annotations[ai]);
  }

  return result;
}

function highlightOpLine(line) {
  var trimmed = line.trimStart();
  var indent = line.slice(0, line.length - trimmed.length);

  // Parameter / output / error field lines
  if (trimmed.startsWith('> ') || trimmed.startsWith('< ') || trimmed.startsWith('~ ')) {
    return highlightParamOutputLine(line);
  }

  // Description line (indented, no marker)
  if (indent.length >= 2 && !trimmed.startsWith('>') && !trimmed.startsWith('<') && !trimmed.startsWith('~')) {
    return esc(indent) + span('lp-desc', trimmed);
  }

  // Operation header
  return highlightOpHeader(line);
}

function highlightOpHeader(line) {
  var match = line.match(/^(\w+)\s+(GET|POST|PUT|PATCH|DELETE)\s+(\/\S*)(.*)/);
  if (!match) return esc(line);

  var name = match[1];
  var method = match[2];
  var path = match[3];
  var rest = match[4];
  var result = span('lp-op-name', name) + ' ';
  result += span('lp-method-' + method.toLowerCase(), method) + ' ';
  result += highlightPathFull(path);

  if (rest) {
    var remaining = rest;
    remaining = remaining.replace(/\+(\w+)(?:\s+"([^"]*)")?/g, function(wholeMatch, mod, note) {
      var r = span('lp-modifier', '+' + mod);
      if (note !== undefined) r += ' ' + span('lp-string', '"' + note + '"');
      return r;
    });
    remaining = remaining.replace(/@since:(\d+\.\d+)/g, function(m) { return span('lp-annotation', m); });
    result += remaining;
  }

  return result;
}

function highlightParamOutputLine(line) {
  var match = line.match(/^(\s+)([><~!])\s+(.+)$/);
  if (!match) return esc(line);

  var indent = match[1];
  var marker = match[2];
  var rest = match[3];
  var result = esc(indent) + span('lp-operator', marker) + ' ';

  // Direct type reference: Invoice or [Invoice]
  var directRef = rest.match(/^(\[?)([A-Z]\w*)(\]?)$/);
  if (directRef) {
    if (directRef[1]) result += span('lp-punct', '[');
    result += span('lp-type', directRef[2]);
    if (directRef[3]) result += span('lp-punct', ']');
    return result;
  }

  // Bare scalar type (e.g., "< file", "< str")
  if (SCALAR_TYPES.has(rest.trim())) {
    return result + span('lp-scalar', rest.trim());
  }

  var fieldMatch = rest.match(/^(\w+)(\??)(:?\s*)(.+)$/);
  if (!fieldMatch) return result + esc(rest);

  var field = fieldMatch[1];
  var opt = fieldMatch[2];
  var colon = fieldMatch[3];
  var typeAndRest = fieldMatch[4];
  result += span('lp-field', field);
  if (opt) result += span('lp-punct', '?');
  if (colon.trim()) result += span('lp-punct', colon);

  var annotations = [];
  var typeStr = typeAndRest;
  var annRegex = /@(query|header(?::[A-Za-z0-9_-]+)?|path|body|since:\d+\.\d+|deprecated(?:\s+"[^"]*")?)/g;
  var annMatch;
  while ((annMatch = annRegex.exec(typeAndRest)) !== null) {
    annotations.push(annMatch[0]);
  }
  if (annotations.length) {
    typeStr = typeAndRest.slice(0, typeAndRest.indexOf(annotations[0])).trim();
  }

  var defaultMatch = typeStr.match(/^(.+?)\s*=\s*(.+)$/);
  if (defaultMatch) {
    result += highlightTypeExpr(defaultMatch[1]);
    result += ' ' + span('lp-punct', '=') + ' ';
    var dv = defaultMatch[2];
    if (dv.startsWith('"') && dv.endsWith('"')) {
      result += span('lp-string', dv);
    } else {
      result += span('lp-number', dv);
    }
  } else {
    result += highlightTypeExpr(typeStr);
  }

  for (var ai = 0; ai < annotations.length; ai++) {
    result += ' ' + span('lp-annotation', annotations[ai]);
  }

  return result;
}

function highlightWebhookLine(line) {
  var trimmed = line.trimStart();
  var indent = line.slice(0, line.length - trimmed.length);

  // Trigger line
  if (trimmed.startsWith('! ')) {
    return esc(indent) + span('lp-operator', '!') + ' ' + span('lp-trigger', trimmed.slice(2));
  }

  // Output fields
  if (trimmed.startsWith('< ')) {
    return highlightParamOutputLine(line);
  }

  // Webhook header: name -> METHOD /path
  var whMatch = trimmed.match(/^(\w+)\s+(->)\s+(GET|POST|PUT|PATCH|DELETE)\s+(\/\S*)(.*)/);
  if (whMatch) {
    var name = whMatch[1];
    var arrow = whMatch[2];
    var method = whMatch[3];
    var path = whMatch[4];
    var rest = whMatch[5];
    var result = esc(indent) + span('lp-op-name', name) + ' ';
    result += span('lp-flow-arrow', '->') + ' ';
    result += span('lp-method-' + method.toLowerCase(), method) + ' ';
    result += highlightPathFull(path);
    if (rest) result += esc(rest);
    return result;
  }

  // Description line
  if (indent.length >= 2 && !trimmed.startsWith('<') && !trimmed.startsWith('!')) {
    return esc(indent) + span('lp-desc', trimmed);
  }

  return esc(line);
}

function highlightErrorLine(line) {
  var trimmed = line.trimStart();
  var indent = line.slice(0, line.length - trimmed.length);

  // Error field
  if (trimmed.startsWith('~ ')) {
    return highlightParamOutputLine(line);
  }

  // Error header: CODE error_name [@ops:...]
  var headerMatch = trimmed.match(/^(\d{3})\s+(\w+)(.*)/);
  if (headerMatch) {
    var code = headerMatch[1];
    var name = headerMatch[2];
    var rest = headerMatch[3];
    var result = esc(indent) + span('lp-http-code', code) + ' ' + span('lp-op-name', name);
    if (rest) {
      result += rest.replace(/@ops?:([a-zA-Z0-9_,]+)/g, function(m) { return span('lp-annotation', m); });
    }
    return result;
  }

  // Description
  if (indent.length >= 2) {
    return esc(indent) + span('lp-desc', trimmed);
  }

  return esc(line);
}

function highlightLimitLine(line) {
  var trimmed = line.trimStart();
  var indent = line.slice(0, line.length - trimmed.length);

  var kvMatch = trimmed.match(/^(rate|quota|max_body|max_upload|max_response|max_batch|headers|on_exceed|plan)(\s*:\s*)(.+)$/);
  if (kvMatch) {
    var key = kvMatch[1];
    var colon = kvMatch[2];
    var value = kvMatch[3];
    var result = esc(indent) + span('lp-key', key) + span('lp-punct', colon);

    var val = esc(value);
    val = val.replace(/@(global|key|ip|user|op:[a-zA-Z0-9_]+)/g, function(m) {
      return '</span><span class="lp-annotation">' + m + '</span><span>';
    });
    val = val.replace(/&quot;([^&]*)&quot;/g, function(m) {
      return '</span><span class="lp-string">' + m + '</span><span>';
    });

    result += spanRaw('lp-value', val);
    return result;
  }

  return esc(line);
}

function highlightFlowLine(line) {
  var trimmed = line.trimStart();
  var indent = line.slice(0, line.length - trimmed.length);

  // Condition line
  if (trimmed.startsWith('? ')) {
    var condMatch = trimmed.match(/^\?\s+(\w+)(\s*:\s*)(.+)$/);
    if (condMatch) {
      return esc(indent) + span('lp-operator', '?') + ' ' +
        span('lp-op-name', condMatch[1]) +
        span('lp-punct', condMatch[2]) +
        span('lp-desc', condMatch[3]);
    }
    return esc(indent) + span('lp-operator', '?') + ' ' + esc(trimmed.slice(2));
  }

  // Chain line (indented, contains ->)
  if (indent.length >= 2 && trimmed.includes(' -> ')) {
    var result = esc(indent);
    var parts = trimmed.split(/(\s+->\s+|\s+\|\s+)/);
    for (var pi = 0; pi < parts.length; pi++) {
      var part = parts[pi];
      if (/^\s+->\s+$/.test(part)) {
        result += span('lp-flow-arrow', part);
      } else if (/^\s+\|\s+$/.test(part)) {
        result += span('lp-operator', part);
      } else {
        var stepMatch = part.match(/^(\w+)(?:\.(\w+))?(?:\((\w+)\))?(\*)?$/);
        if (stepMatch) {
          result += span('lp-op-name', stepMatch[1]);
          if (stepMatch[2]) result += span('lp-punct', '.') + span('lp-field', stepMatch[2]);
          if (stepMatch[3]) result += span('lp-punct', '(') + span('lp-field', stepMatch[3]) + span('lp-punct', ')');
          if (stepMatch[4]) result += span('lp-operator', '*');
        } else if (part.match(/^\.\.\.\(([^)]*)\)$/)) {
          var waitMatch = part.match(/^\.\.\.\(([^)]*)\)$/);
          result += span('lp-operator', '...(') + span('lp-desc', waitMatch[1]) + span('lp-operator', ')');
        } else {
          result += esc(part);
        }
      }
    }
    return result;
  }

  // Description line
  if (indent.length >= 2) {
    return esc(indent) + span('lp-desc', trimmed);
  }

  // Flow header: name "description"
  var headerMatch = trimmed.match(/^(\w+)\s+(".*")$/);
  if (headerMatch) {
    return esc(indent) + span('lp-op-name', headerMatch[1]) + ' ' + span('lp-string', headerMatch[2]);
  }

  return esc(line);
}

// ---------------------------------------------------------------------------
// Main highlighter
// ---------------------------------------------------------------------------

function highlightLapis(text) {
  var lines = text.split('\n');
  var currentSection = null;
  var highlighted = [];

  for (var li = 0; li < lines.length; li++) {
    var line = lines[li];

    if (line.trim() === '') {
      highlighted.push('');
      continue;
    }

    // Full-line comment
    if (line.trimStart().startsWith('#')) {
      highlighted.push(span('lp-comment', line));
      continue;
    }

    // Check for inline comments
    var commentIdx = findCommentStart(line);
    var codePart = commentIdx >= 0 ? line.slice(0, commentIdx) : line;
    var commentPart = commentIdx >= 0 ? line.slice(commentIdx) : '';

    // Section header
    var sectionMatch = codePart.trim().match(/^\[(\w+)\]$/);
    if (sectionMatch && SECTION_NAMES.has(sectionMatch[1])) {
      currentSection = sectionMatch[1];
      highlighted.push(span('lp-section', codePart.trim()) +
        (commentPart ? ' ' + span('lp-comment', commentPart) : ''));
      continue;
    }

    var result;
    switch (currentSection) {
      case 'meta':
        result = highlightMetaLine(codePart);
        break;
      case 'types':
        result = highlightTypeLine(codePart);
        break;
      case 'ops':
        result = highlightOpLine(codePart);
        break;
      case 'webhooks':
        result = highlightWebhookLine(codePart);
        break;
      case 'errors':
        result = highlightErrorLine(codePart);
        break;
      case 'limits':
        result = highlightLimitLine(codePart);
        break;
      case 'flows':
        result = highlightFlowLine(codePart);
        break;
      default:
        result = esc(codePart);
    }

    if (commentPart) {
      result += ' ' + span('lp-comment', commentPart);
    }

    highlighted.push(result);
  }

  return highlighted.join('\n');
}

function findCommentStart(line) {
  var inString = false;
  for (var i = 0; i < line.length; i++) {
    if (line[i] === '"') inString = !inString;
    if (line[i] === '#' && !inString) {
      if (i === 0 || line[i - 1] === ' ' || line[i - 1] === '\t') {
        return i;
      }
    }
  }
  return -1;
}
