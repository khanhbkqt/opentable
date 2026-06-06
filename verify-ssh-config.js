const fs = require('fs');
const path = require('path');
const os = require('os');

// Copied from sshConfigParser.ts
function parseSshConfigInline(alias, configContent) {
  const result = { host: alias };
  const lines = configContent.split(/\r?\n/);
  let inMatchingHost = false;
  let hasHostName = false;

  function matchHostPattern(alias, pattern) {
    if (pattern === '*') return true;
    const regexPattern = pattern
      .replace(/\./g, '\\.')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.');
    return new RegExp(`^${regexPattern}$`).test(alias);
  }

  for (let line of lines) {
    line = line.trim();
    if (!line || line.startsWith('#')) continue;

    const parts = line.split(/\s+/);
    const directive = parts[0].toLowerCase();
    const val = parts.slice(1).join(' ').replace(/^"(.*)"$/, '$1');

    if (directive === 'host') {
      const hosts = parts.slice(1);
      inMatchingHost = hosts.some(h => matchHostPattern(alias, h));
      continue;
    }

    if (inMatchingHost) {
      if (directive === 'hostname' && !hasHostName) {
        result.host = val;
        hasHostName = true;
      }
      else if (directive === 'user' && result.username === undefined) result.username = val;
      else if (directive === 'port' && result.port === undefined) result.port = parseInt(val, 10);
      else if (directive === 'identityfile' && result.privateKeyPath === undefined) {
        result.privateKeyPath = val.startsWith('~') 
          ? path.join('/dummy/home', val.slice(1)) 
          : path.resolve(val);
      }
      else if (directive === 'proxyjump' && result.proxyJump === undefined) result.proxyJump = val;
      else if (directive === 'forwardagent' && result.forwardAgent === undefined) result.forwardAgent = val.toLowerCase() === 'yes';
    }
  }

  return result;
}

const mockSshConfig = `
Host prod-db
    HostName 10.0.0.5
    User postgres_prod
    Port 5432

Host *
    User default_dev_user
    Port 22
`;

const parsed = parseSshConfigInline('prod-db', mockSshConfig);

console.log("Mock SSH Config:\n", mockSshConfig);
console.log("Parsed result for alias 'prod-db':", parsed);

if (parsed.username === 'default_dev_user') {
  console.log("BUG CONFIRMED: The parser incorrectly let 'Host *' at the bottom override 'User postgres_prod' defined earlier under 'Host prod-db'.");
} else {
  console.log("No bug detected.");
}
