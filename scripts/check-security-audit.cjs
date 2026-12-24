const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');

function loadTsModule(relativePath) {
  const fullPath = path.join(ROOT, relativePath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: fullPath,
  });
  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', transpiled.outputText);
  fn(require, mod, mod.exports);
  return mod.exports;
}

const curlUtils = loadTsModule('src/components/ApiStudio/curlUtils.ts');
const sanitizeMarkup = loadTsModule('src/utils/sanitizeMarkup.ts');
const fileUtils = loadTsModule('src/utils/fileUtils.ts');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

// 1. POSIX shell quoting & cURL command injection protection
test('shellQuote escapes single quotes and strips null bytes', () => {
  assert.equal(curlUtils.shellQuote("a'b"), "'a'\\''b'");
  assert.equal(curlUtils.shellQuote("$(id); rm -rf /"), "'$(id); rm -rf /'");
  assert.equal(curlUtils.shellQuote("val\0ue"), "'value'");
});

test('generateCurlCommand safely quotes injection payloads and includes API key auth', () => {
  const cmd = curlUtils.generateCurlCommand({
    id: 't1',
    name: 'Test',
    method: 'POST',
    url: "https://example.com/api?existing=1",
    params: [{ id: 'p1', key: 'q', value: "x'$(whoami)", enabled: true }],
    headers: [{ id: 'h1', key: 'X-Evil\r\nInjected', value: "val\r\n'$(id)", enabled: true }],
    bodyType: 'json',
    bodyContent: `{"k":"a'b';id"}`,
    authType: 'apikey',
    authApiKeyName: 'X-Api-Key',
    authApiKeyValue: "secret'key",
    authApiKeyLocation: 'header',
  });
  assert.ok(!cmd.includes('\r') && !cmd.includes('\n'), 'CRLF must be stripped');
  assert.ok(cmd.includes("X-Api-Key: secret'\\''key"), 'API key header must be POSIX-quoted');
  assert.ok(cmd.includes("existing=1"), 'Existing query param preserved');
  assert.ok(cmd.includes("q=x%27%24%28whoami%29"), 'Additional query param safely merged');
  assert.ok(cmd.includes("'{\"k\":\"a'\\''b'\\'';id\"}'"), 'Body single quotes POSIX-escaped');
});

test('generateCurlCommand and mergeUrlQueryParams support query-location API key', () => {
  const merged = curlUtils.mergeUrlQueryParams(
    'https://example.com/v1/items?page=2#top',
    [{ key: 'limit', value: '10', enabled: true }],
    [{ key: 'api_key', value: 'demo123' }]
  );
  assert.equal(merged, 'https://example.com/v1/items?page=2&limit=10&api_key=demo123#top');
});

// 2. URL scheme validation
test('validateHttpUrl allows http/https and blocks dangerous schemes', () => {
  assert.equal(curlUtils.validateHttpUrl('https://example.com/test').ok, true);
  assert.equal(curlUtils.validateHttpUrl('http://localhost:8080/api').ok, true);
  assert.equal(curlUtils.validateHttpUrl('javascript:alert(1)').ok, false);
  assert.equal(curlUtils.validateHttpUrl('file:///etc/passwd').ok, false);
  assert.equal(curlUtils.validateHttpUrl('data:text/html,<script>alert(1)</script>').ok, false);
  assert.equal(curlUtils.validateHttpUrl('not a url').ok, false);
});

// 3. UTF-8 Basic Auth encoding
test('encodeBasicAuth handles non-Latin1 Unicode credentials without throwing', () => {
  const encoded = curlUtils.encodeBasicAuth('josé', 'päss🔒');
  const decoded = Buffer.from(encoded, 'base64').toString('utf8');
  assert.equal(decoded, 'josé:päss🔒');
});

// 4. parseCurlCommand blocks javascript: URLs and preserves auth
test('parseCurlCommand blocks non-http schemes and parses bearer tokens', () => {
  const dangerous = curlUtils.parseCurlCommand('curl -X GET javascript:alert(1)');
  assert.equal(dangerous.url, 'https://api.example.com');
  const valid = curlUtils.parseCurlCommand(
    "curl -X POST https://api.example.com/v1?foo=bar -H 'Authorization: Bearer tok_123' -d '{\"a\":1}'"
  );
  assert.equal(valid.method, 'POST');
  assert.equal(valid.authType, 'bearer');
  assert.equal(valid.authBearerToken, 'tok_123');
  assert.equal(valid.params[0].key, 'foo');
  assert.equal(valid.params[0].value, 'bar');
  assert.equal(valid.bodyType, 'json');
});

// 5. localStorage schema validation
test('validateStoredCollections and validateStoredHistory reject malformed payloads', () => {
  assert.equal(curlUtils.validateStoredCollections({ bad: true }), null);
  assert.equal(curlUtils.validateStoredCollections([{ id: 1 }]), null);
  assert.deepEqual(curlUtils.validateStoredHistory('not-an-array'), []);
  const validCol = curlUtils.validateStoredCollections([
    {
      id: 'c1',
      name: 'My Col',
      requests: [
        { id: 'r1', name: 'OK', url: 'https://example.com', method: 'GET', params: [], headers: [] },
        { id: 'r2', name: 'Bad', url: 123, method: 'BOGUS' },
      ],
    },
  ]);
  assert.equal(validCol.length, 1);
  assert.equal(validCol[0].requests.length, 1);
});

// 6. Sanitization helpers
test('sanitizeFilename strips traversal separators, control chars, and markup', () => {
  assert.equal(sanitizeMarkup.sanitizeFilename('../../etc/passwd<script>'), 'etc-passwd-script');
  assert.equal(sanitizeMarkup.sanitizeFilename('...\x00\n'), 'document');
});

test('sanitizeCssText strips @import, expression(), style breakout, and javascript url()', () => {
  const dirty = "@import url('https://evil.example/x.css'); </style><script>alert(1)</script> body{color:red;background:url(javascript:alert(1));width:expression(alert(1))}";
  const clean = sanitizeMarkup.sanitizeCssText(dirty);
  assert.ok(!/@import/i.test(clean), '@import must be stripped');
  assert.ok(!/<\/\s*style/i.test(clean), 'style breakout must be stripped');
  assert.ok(!/javascript:/i.test(clean), 'javascript: url must be stripped');
  assert.ok(!/expression\s*\(/i.test(clean), 'CSS expression must be stripped');
});

test('sanitizeSvgString fallback strips script tags, iframes, and inline event handlers', () => {
  const dirty = `<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><iframe src="https://evil.example"></iframe><rect onclick="alert(2)" width="10" height="10"/></svg>`;
  const clean = sanitizeMarkup.sanitizeSvgString(dirty);
  assert.ok(!/<script/i.test(clean), 'script tag must be stripped');
  assert.ok(!/<iframe/i.test(clean), 'iframe tag must be stripped');
  assert.ok(!/onclick=/i.test(clean), 'onclick handler must be stripped');
});

// 7. buildDiffTree prototype-key safety
test('buildDiffTree handles constructor, toString, and __proto__ paths safely', () => {
  const left = Object.create(null);
  const right = Object.create(null);
  left['constructor/file.txt'] = 'old';
  right['constructor/file.txt'] = 'new';
  left['toString'] = 'a';
  right['__proto__/secret.txt'] = 'b';
  const tree = fileUtils.buildDiffTree(left, right);
  const names = tree.map(n => n.name);
  assert.ok(names.includes('constructor'));
  assert.ok(names.includes('toString'));
  assert.ok(names.includes('__proto__'));
  const ctorDir = tree.find(n => n.name === 'constructor');
  assert.equal(ctorDir.status, 'modified');
  const protoDir = tree.find(n => n.name === '__proto__');
  assert.equal(protoDir.status, 'modified');
  assert.equal(protoDir.children[0].status, 'added');
});

// 8. Static checks on critical files & vercel.json security headers
test('vercel.json configures required hardening headers and allows self geolocation', () => {
  const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const globalRule = vercel.headers.find(h => h.source === '/(.*)');
  assert.ok(globalRule, 'Global header rule missing');
  const map = new Map(globalRule.headers.map(h => [h.key.toLowerCase(), h.value]));
  assert.equal(map.get('x-content-type-options'), 'nosniff');
  assert.equal(map.get('x-frame-options'), 'SAMEORIGIN');
  assert.equal(map.has('x-xss-protection'), false, 'Deprecated X-XSS-Protection should be removed');
  assert.ok((map.get('strict-transport-security') || '').includes('max-age='));
  assert.ok((map.get('permissions-policy') || '').includes('geolocation=(self)'));
  assert.ok((map.get('content-security-policy') || '').includes("object-src 'none'"));
});

test('source files no longer contain doc.write, loose mermaid security, or native alert/prompt in audited tools', () => {
  const pdf = fs.readFileSync(path.join(ROOT, 'src/components/PdfStudio/PdfStudioView.tsx'), 'utf8');
  assert.ok(!pdf.includes('doc.write('), 'PdfStudio must not use doc.write');

  const arch = fs.readFileSync(path.join(ROOT, 'src/components/ArchitectureLab/ArchitectureLabView.tsx'), 'utf8');
  assert.ok(!arch.includes("securityLevel: 'loose'"), 'ArchitectureLab must not use loose Mermaid security');
  assert.ok(arch.includes("securityLevel: 'strict'"), 'ArchitectureLab must use strict Mermaid security');

  for (const rel of [
    'src/components/ApiStudio/ApiStudioView.tsx',
    'src/components/HarViewer/HarViewerView.tsx',
    'src/components/GeoDistance/GeoDistanceView.tsx',
  ]) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(!/\balert\s*\(/.test(content), `${rel} must not call alert()`);
    assert.ok(!/\bprompt\s*\(/.test(content), `${rel} must not call prompt()`);
  }
});

console.log(`All ${passed} security regression checks passed.`);
