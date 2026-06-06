/**
 * Clean up a SQL query by removing trailing comments (line and block comments)
 * and trailing semicolons. This avoids syntax errors when wrapping the query
 * in subqueries (e.g. for count or LIMIT/OFFSET pagination).
 */
export function cleanSqlQuery(sql: string): string {
  let result = '';
  let i = 0;
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inBacktick = false;
  let inLineComment = false; // -- or #
  let inBlockComment = false; // /* */

  while (i < sql.length) {
    const char = sql[i];
    const nextChar = sql[i + 1] || '';

    if (inLineComment) {
      if (char === '\n' || char === '\r') {
        inLineComment = false;
        result += char;
      }
      i++;
      continue;
    }

    if (inBlockComment) {
      if (char === '*' && nextChar === '/') {
        inBlockComment = false;
        i += 2;
      } else {
        i++;
      }
      continue;
    }

    if (inSingleQuote) {
      if (char === '\\') {
        result += char + nextChar;
        i += 2;
        continue;
      }
      if (char === "'") {
        // Double single quotes in SQL is an escape for a single quote
        if (nextChar === "'") {
          result += "''";
          i += 2;
          continue;
        }
        inSingleQuote = false;
      }
      result += char;
      i++;
      continue;
    }

    if (inDoubleQuote) {
      if (char === '\\') {
        result += char + nextChar;
        i += 2;
        continue;
      }
      if (char === '"') {
        inDoubleQuote = false;
      }
      result += char;
      i++;
      continue;
    }

    if (inBacktick) {
      if (char === '\\') {
        result += char + nextChar;
        i += 2;
        continue;
      }
      if (char === '`') {
        inBacktick = false;
      }
      result += char;
      i++;
      continue;
    }

    // Check for comment starts
    if (char === '/' && nextChar === '*') {
      inBlockComment = true;
      i += 2;
      continue;
    }
    if ((char === '-' && nextChar === '-') || char === '#') {
      inLineComment = true;
      i += (char === '-' ? 2 : 1);
      continue;
    }

    // Check for quote starts
    if (char === "'") {
      inSingleQuote = true;
    } else if (char === '"') {
      inDoubleQuote = true;
    } else if (char === '`') {
      inBacktick = true;
    }

    result += char;
    i++;
  }

  return result.trim().replace(/;+$/, '').trim();
}

export function formatSql(sql: string): string {
  const keywords = [
    'SELECT', 'FROM', 'WHERE', 'AND', 'OR', 'JOIN', 'LEFT JOIN', 'RIGHT JOIN', 
    'INNER JOIN', 'OUTER JOIN', 'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT', 
    'INSERT INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE FROM'
  ];
  let formatted = sql.replace(/\s+/g, ' ').trim();
  keywords.forEach(kw => {
    const regex = new RegExp(`\\b${kw}\\b`, 'gi');
    formatted = formatted.replace(regex, `\n${kw.toUpperCase()}`);
  });
  return formatted.split('\n').map(l => l.trim()).filter(Boolean).join('\n').replace(/\s*,\s*/g, ', ');
}

export function extractNamedParams(sql: string): string[] {
  const params = new Set<string>();
  let i = 0;
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inBacktick = false;
  let inLineComment = false;
  let inBlockComment = false;

  while (i < sql.length) {
    const char = sql[i];
    const nextChar = sql[i + 1] || '';

    if (inLineComment) {
      if (char === '\n' || char === '\r') inLineComment = false;
      i++;
      continue;
    }
    if (inBlockComment) {
      if (char === '*' && nextChar === '/') {
        inBlockComment = false;
        i += 2;
      } else {
        i++;
      }
      continue;
    }
    if (inSingleQuote) {
      if (char === '\\') { i += 2; continue; }
      if (char === "'") {
        if (nextChar === "'") { i += 2; continue; }
        inSingleQuote = false;
      }
      i++;
      continue;
    }
    if (inDoubleQuote) {
      if (char === '\\') { i += 2; continue; }
      if (char === '"') inDoubleQuote = false;
      i++;
      continue;
    }
    if (inBacktick) {
      if (char === '\\') { i += 2; continue; }
      if (char === '`') inBacktick = false;
      i++;
      continue;
    }

    // Comment starts
    if (char === '/' && nextChar === '*') {
      inBlockComment = true;
      i += 2;
      continue;
    }
    if ((char === '-' && nextChar === '-') || char === '#') {
      inLineComment = true;
      i += (char === '-' ? 2 : 1);
      continue;
    }

    // Quotes
    if (char === "'") { inSingleQuote = true; i++; continue; }
    if (char === '"') { inDoubleQuote = true; i++; continue; }
    if (char === '`') { inBacktick = true; i++; continue; }

    // Check for named parameter starting with ':'
    if (char === ':') {
      // Ignore Postgres cast ::
      if (nextChar === ':') {
        i += 2;
        continue;
      }
      // Check if followed by valid identifier start [a-zA-Z_]
      const match = sql.slice(i).match(/^:([a-zA-Z_][a-zA-Z0-9_]*)/);
      if (match) {
        params.add(match[1]);
        i += match[0].length;
        continue;
      }
    }

    i++;
  }
  return Array.from(params);
}

export function substituteParams(sql: string, values: Record<string, string>): string {
  let result = '';
  let i = 0;
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inBacktick = false;
  let inLineComment = false;
  let inBlockComment = false;

  while (i < sql.length) {
    const char = sql[i];
    const nextChar = sql[i + 1] || '';

    if (inLineComment) {
      result += char;
      if (char === '\n' || char === '\r') inLineComment = false;
      i++;
      continue;
    }
    if (inBlockComment) {
      result += char;
      if (char === '*' && nextChar === '/') {
        inBlockComment = false;
        result += '/';
        i += 2;
      } else {
        i++;
      }
      continue;
    }
    if (inSingleQuote) {
      if (char === '\\') {
        result += char + nextChar;
        i += 2;
        continue;
      }
      result += char;
      if (char === "'") {
        if (nextChar === "'") { result += "'"; i += 2; continue; }
        inSingleQuote = false;
      }
      i++;
      continue;
    }
    if (inDoubleQuote) {
      if (char === '\\') {
        result += char + nextChar;
        i += 2;
        continue;
      }
      result += char;
      if (char === '"') inDoubleQuote = false;
      i++;
      continue;
    }
    if (inBacktick) {
      if (char === '\\') {
        result += char + nextChar;
        i += 2;
        continue;
      }
      result += char;
      if (char === '`') inBacktick = false;
      i++;
      continue;
    }

    // Comment starts
    if (char === '/' && nextChar === '*') {
      inBlockComment = true;
      result += '/*';
      i += 2;
      continue;
    }
    if ((char === '-' && nextChar === '-') || char === '#') {
      inLineComment = true;
      result += char === '-' ? '--' : '#';
      i += (char === '-' ? 2 : 1);
      continue;
    }

    // Quotes
    if (char === "'") { inSingleQuote = true; result += char; i++; continue; }
    if (char === '"') { inDoubleQuote = true; result += char; i++; continue; }
    if (char === '`') { inBacktick = true; result += char; i++; continue; }

    // Check for named parameter starting with ':'
    if (char === ':') {
      if (nextChar === ':') {
        result += '::';
        i += 2;
        continue;
      }
      const match = sql.slice(i).match(/^:([a-zA-Z_][a-zA-Z0-9_]*)/);
      if (match) {
        const paramName = match[1];
        if (values[paramName] !== undefined) {
          result += values[paramName];
        } else {
          result += match[0];
        }
        i += match[0].length;
        continue;
      }
    }

    result += char;
    i++;
  }
  return result;
}

export function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let currentStmt = '';
  let i = 0;
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inBacktick = false;
  let inLineComment = false;
  let inBlockComment = false;

  while (i < sql.length) {
    const char = sql[i];
    const nextChar = sql[i + 1] || '';

    if (inLineComment) {
      currentStmt += char;
      if (char === '\n' || char === '\r') inLineComment = false;
      i++;
      continue;
    }
    if (inBlockComment) {
      currentStmt += char;
      if (char === '*' && nextChar === '/') {
        inBlockComment = false;
        currentStmt += '/';
        i += 2;
      } else {
        i++;
      }
      continue;
    }
    if (inSingleQuote) {
      if (char === '\\') {
        currentStmt += char + nextChar;
        i += 2;
        continue;
      }
      currentStmt += char;
      if (char === "'") {
        if (nextChar === "'") { currentStmt += "'"; i += 2; continue; }
        inSingleQuote = false;
      }
      i++;
      continue;
    }
    if (inDoubleQuote) {
      if (char === '\\') {
        currentStmt += char + nextChar;
        i += 2;
        continue;
      }
      currentStmt += char;
      if (char === '"') inDoubleQuote = false;
      i++;
      continue;
    }
    if (inBacktick) {
      if (char === '\\') {
        currentStmt += char + nextChar;
        i += 2;
        continue;
      }
      currentStmt += char;
      if (char === '`') inBacktick = false;
      i++;
      continue;
    }

    // Comment starts
    if (char === '/' && nextChar === '*') {
      inBlockComment = true;
      currentStmt += '/*';
      i += 2;
      continue;
    }
    if ((char === '-' && nextChar === '-') || char === '#') {
      inLineComment = true;
      currentStmt += char === '-' ? '--' : '#';
      i += (char === '-' ? 2 : 1);
      continue;
    }

    // Quotes
    if (char === "'") { inSingleQuote = true; currentStmt += char; i++; continue; }
    if (char === '"') { inDoubleQuote = true; currentStmt += char; i++; continue; }
    if (char === '`') { inBacktick = true; currentStmt += char; i++; continue; }

    // Semicolon check
    if (char === ';') {
      statements.push(currentStmt.trim());
      currentStmt = '';
      i++;
      continue;
    }

    currentStmt += char;
    i++;
  }

  if (currentStmt.trim()) {
    statements.push(currentStmt.trim());
  }

  return statements.filter(Boolean);
}

export function compileWhereClause(
  rules: { id: string; column: string; operator: string; value: string; value2?: string }[],
  conjunction: 'AND' | 'OR',
  isRaw: boolean,
  rawSql: string,
  columns: { name: string; type: string }[]
): string {
  if (isRaw) return rawSql.trim();
  if (rules.length === 0) return '';

  const conditions = rules
    .map((rule) => {
      if (!rule.column || !rule.operator) return '';
      const col = columns.find((c) => c.name === rule.column);
      const type = col?.type || 'text';
      
      // Escape helper
      const escape = (val: string) => val.replace(/'/g, "''");
      const formatValue = (val: string) => {
        const cleanType = type.toLowerCase();
        const isNumeric = cleanType.includes('int') || cleanType.includes('num') || cleanType.includes('double') || cleanType.includes('float') || cleanType.includes('decimal') || cleanType.includes('real');
        if (isNumeric) return isNaN(Number(val)) ? 'NULL' : val;
        return `'${escape(val)}'`;
      };

      const val1 = formatValue(rule.value);
      const val2 = rule.value2 !== undefined ? formatValue(rule.value2) : 'NULL';

      switch (rule.operator) {
        case '=': return `"${rule.column}" = ${val1}`;
        case '!=': return `"${rule.column}" != ${val1}`;
        case '>': return `"${rule.column}" > ${val1}`;
        case '>=': return `"${rule.column}" >= ${val1}`;
        case '<': return `"${rule.column}" < ${val1}`;
        case '<=': return `"${rule.column}" <= ${val1}`;
        case 'LIKE': return `"${rule.column}" LIKE '%${escape(rule.value)}%'`;
        case 'NOT LIKE': return `"${rule.column}" NOT LIKE '%${escape(rule.value)}%'`;
        case 'STARTS WITH': return `"${rule.column}" LIKE '${escape(rule.value)}%'`;
        case 'ENDS WITH': return `"${rule.column}" LIKE '%${escape(rule.value)}'`;
        case 'IS NULL': return `"${rule.column}" IS NULL`;
        case 'IS NOT NULL': return `"${rule.column}" IS NOT NULL`;
        case 'IN': {
          const list = rule.value.split(',').map(v => formatValue(v.trim())).join(', ');
          return `"${rule.column}" IN (${list})`;
        }
        case 'NOT IN': {
          const list = rule.value.split(',').map(v => formatValue(v.trim())).join(', ');
          return `"${rule.column}" NOT IN (${list})`;
        }
        case 'BETWEEN': return `"${rule.column}" BETWEEN ${val1} AND ${val2}`;
        case 'NOT BETWEEN': return `"${rule.column}" NOT BETWEEN ${val1} AND ${val2}`;
        case 'IS EMPTY': return `("${rule.column}" IS NULL OR "${rule.column}" = '')`;
        case 'IS NOT EMPTY': return `("${rule.column}" IS NOT NULL AND "${rule.column}" != '')`;
        default: return '';
      }
    })
    .filter(Boolean);

  if (conditions.length === 0) return '';
  return conditions.join(` ${conjunction} `);
}

export function extractTableNameFromSelect(sql: string): string | null {
  const statements = splitSqlStatements(sql);
  for (const stmt of statements) {
    const clean = cleanSqlQuery(stmt);
    if (/^\s*(select|with)\b/i.test(clean)) {
      const match = clean.match(/\bfrom\s+["`]?([a-zA-Z_][a-zA-Z0-9_]*)["`]?/i);
      if (match) return match[1];
    }
  }
  return null;
}

export function hasWhereClause(sql: string): boolean {
  let i = 0;
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inBacktick = false;
  let inLineComment = false;
  let inBlockComment = false;

  const len = sql.length;
  while (i < len) {
    const char = sql[i];
    const nextChar = sql[i + 1] || '';

    if (inLineComment) {
      if (char === '\n' || char === '\r') inLineComment = false;
      i++;
      continue;
    }
    if (inBlockComment) {
      if (char === '*' && nextChar === '/') {
        inBlockComment = false;
        i += 2;
      } else {
        i++;
      }
      continue;
    }
    if (inSingleQuote) {
      if (char === '\\') { i += 2; continue; }
      if (char === "'") {
        if (nextChar === "'") { i += 2; continue; }
        inSingleQuote = false;
      }
      i++;
      continue;
    }
    if (inDoubleQuote) {
      if (char === '\\') { i += 2; continue; }
      if (char === '"') inDoubleQuote = false;
      i++;
      continue;
    }
    if (inBacktick) {
      if (char === '\\') { i += 2; continue; }
      if (char === '`') inBacktick = false;
      i++;
      continue;
    }

    // Comment starts
    if (char === '/' && nextChar === '*') {
      inBlockComment = true;
      i += 2;
      continue;
    }
    if ((char === '-' && nextChar === '-') || char === '#') {
      inLineComment = true;
      i += (char === '-' ? 2 : 1);
      continue;
    }

    // Quotes
    if (char === "'") { inSingleQuote = true; i++; continue; }
    if (char === '"') { inDoubleQuote = true; i++; continue; }
    if (char === '`') { inBacktick = true; i++; continue; }

    // Case-insensitive match for word "WHERE"
    if (char.toLowerCase() === 'w') {
      const match = sql.slice(i).match(/^where\b/i);
      if (match) {
        return true;
      }
    }

    i++;
  }
  return false;
}

export function isWriteQuery(sql: string): boolean {
  const statements = splitSqlStatements(sql);
  for (const stmt of statements) {
    const clean = cleanSqlQuery(stmt).trim();
    if (!clean) continue;
    const isReadOnly = /^\s*(select|explain|with|show|describe|pragma|keys|get)\b/i.test(clean);
    if (!isReadOnly) {
      return true;
    }
  }
  return false;
}

export function isDestructiveQuery(sql: string): boolean {
  const statements = splitSqlStatements(sql);
  for (const stmt of statements) {
    const clean = cleanSqlQuery(stmt).trim();
    if (!clean) continue;
    if (/^\s*(drop|truncate)\b/i.test(clean)) {
      return true;
    }
    if (/^\s*(delete|update)\b/i.test(clean)) {
      if (!hasWhereClause(clean)) {
        return true;
      }
    }
  }
  return false;
}

