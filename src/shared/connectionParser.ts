export function parseConnectionString(uri: string) {
  if (!uri) return null;
  
  // Try standard parsing first
  let parsedByUrl: any = null;
  try {
    const url = new URL(uri);
    // In some environments, custom protocols are not parsed hierarchically (e.g. url.hostname is empty)
    if (url.hostname) {
      parsedByUrl = url;
    }
  } catch (e) {
    // Ignore and fallback to regex
  }

  const result: any = {};
  
  // Protocol / Scheme
  const protocolMatch = uri.match(/^([^:]+):\/\//);
  if (!protocolMatch) {
    // Fallback check for SQLite file path
    if (
      uri.endsWith('.db') ||
      uri.endsWith('.sqlite') ||
      uri.endsWith('.sqlite3') ||
      uri.includes('/') ||
      uri.includes('\\')
    ) {
      return {
        type: 'SQLite',
        database: uri,
      };
    }
    return null;
  }
  
  const scheme = protocolMatch[1].toLowerCase();
  if (scheme === 'postgres' || scheme === 'postgresql') {
    result.type = 'PostgreSQL';
    result.port = 5432;
  } else if (scheme === 'mysql') {
    result.type = 'MySQL';
    result.port = 3306;
  } else if (scheme === 'mongodb' || scheme === 'mongodb+srv') {
    result.type = 'MongoDB';
    result.port = 27017;
  } else if (scheme === 'redis' || scheme === 'rediss') {
    result.type = 'Redis';
    result.port = 6379;
    if (scheme === 'rediss') {
      result.ssl = true;
    }
  } else if (scheme === 'clickhouse') {
    result.type = 'ClickHouse';
    result.port = 8123;
  } else if (scheme === 'sqlite') {
    result.type = 'SQLite';
    // For sqlite://path/to/db, path starts after sqlite://
    const path = uri.substring(9).replace(/^\/\//, '');
    result.database = path;
    return result;
  } else {
    return null;
  }

  if (parsedByUrl) {
    // If URL parser successfully retrieved the hostname/port
    result.host = parsedByUrl.hostname;
    result.user = decodeURIComponent(parsedByUrl.username || '');
    result.password = decodeURIComponent(parsedByUrl.password || '');
    
    if (parsedByUrl.port) {
      result.port = parseInt(parsedByUrl.port, 10);
    }
    
    if (parsedByUrl.pathname && parsedByUrl.pathname !== '/') {
      result.database = decodeURIComponent(parsedByUrl.pathname.substring(1));
    } else {
      result.database = '';
    }
    
    if (
      parsedByUrl.searchParams.get('ssl') === 'true' ||
      parsedByUrl.searchParams.get('sslmode') === 'require' ||
      parsedByUrl.searchParams.get('sslmode') === 'verify-full' ||
      parsedByUrl.searchParams.get('sslmode') === 'verify-ca'
    ) {
      result.ssl = true;
    }
  } else {
    // Fallback: custom robust regex parsing
    // regex pattern: scheme://[user[:password]@]host[:port][/database][?params]
    // Let's strip the scheme first
    const rest = uri.substring(protocolMatch[0].length);
    
    // Split query params first
    const qIdx = rest.indexOf('?');
    const mainPart = qIdx !== -1 ? rest.substring(0, qIdx) : rest;
    const queryStr = qIdx !== -1 ? rest.substring(qIdx + 1) : '';
    
    // Split credentials and host/db
    const atIdx = mainPart.lastIndexOf('@');
    let creds = '';
    let hostDb = mainPart;
    if (atIdx !== -1) {
      creds = mainPart.substring(0, atIdx);
      hostDb = mainPart.substring(atIdx + 1);
    }
    
    // Parse credentials
    if (creds) {
      const colonIdx = creds.indexOf(':');
      if (colonIdx !== -1) {
        result.user = decodeURIComponent(creds.substring(0, colonIdx));
        result.password = decodeURIComponent(creds.substring(colonIdx + 1));
      } else {
        result.user = decodeURIComponent(creds);
        result.password = '';
      }
    } else {
      result.user = '';
      result.password = '';
    }
    
    // Parse host and database
    const slashIdx = hostDb.indexOf('/');
    let hostPort = hostDb;
    let dbPart = '';
    if (slashIdx !== -1) {
      hostPort = hostDb.substring(0, slashIdx);
      dbPart = hostDb.substring(slashIdx + 1);
    }
    
    // Parse host and port
    const colonIdx = hostPort.lastIndexOf(':');
    if (colonIdx !== -1) {
      const portPart = hostPort.substring(colonIdx + 1);
      if (/^\d+$/.test(portPart)) {
        result.host = hostPort.substring(0, colonIdx);
        result.port = parseInt(portPart, 10);
      } else {
        result.host = hostPort;
      }
    } else {
      result.host = hostPort;
    }
    
    result.database = dbPart ? decodeURIComponent(dbPart) : '';
    
    // Parse SSL
    if (queryStr) {
      const params = new URLSearchParams(queryStr);
      if (
        params.get('ssl') === 'true' ||
        params.get('sslmode') === 'require' ||
        params.get('sslmode') === 'verify-full' ||
        params.get('sslmode') === 'verify-ca'
      ) {
        result.ssl = true;
      }
    }
  }

  return result;
}
