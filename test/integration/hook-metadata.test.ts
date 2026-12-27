// @vitest-environment node

import { transformSync } from '@fictjs/compiler';
import { parseModuleReactiveMetadata } from '@fictjs/compiler/graph-host';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { auditHookMetadata } from '../../scripts/finalize-package-metadata';

function builtMetadata() {
  const metadata = parseModuleReactiveMetadata(
    readFileSync('dist/index.fict.meta.v3.json', 'utf8')
  );
  if (!metadata?.hooks) throw new Error('Missing built hooks');
  return { ...metadata, hooks: metadata.hooks };
}

describe('metadata audit', () => {
  it.each(['', '.v2', '.v3'])('compiles every hook in index.fict.meta%s.json', (suffix) => {
    const file = 'dist/index.fict.meta' + suffix + '.json';
    const metadata = parseModuleReactiveMetadata(readFileSync(file, 'utf8'));
    if (!metadata?.hooks) throw new Error('Missing hooks in ' + file);

    // Compile only. The actual argument values are irrelevant to metadata selection.
    for (const [name, hook] of Object.entries(metadata.hooks)) {
      const reads = hook.directAccessor
        ? [['result', hook.directAccessor]]
        : Object.entries(hook.objectProps ?? {}).map(([key, kind]) => ['result.' + key, kind]);
      const jsx = reads.map(([key]) => '{' + key + '}').join('');
      const output = transformSync({
        filename: 'Consumer.tsx',
        code: `import { ${name} } from '@fictjs/hooks';
          export function Consumer() {
            const result = ${name}();
            return <div>${jsx}</div>;
          }`,
        options: { strictGuarantee: true },
        metadata: [
          {
            request: '@fictjs/hooks',
            resolvedId: '@fictjs/hooks',
            status: 'resolved',
            metadata,
            fingerprint: file
          }
        ]
      });
      expect(output.internalError, name).toBeFalsy();
      expect(
        output.diagnostics.filter((item) => item.severity === 'error'),
        name
      ).toEqual([]);
      for (const [key, kind] of reads) {
        expect(output.code.includes(key + '()'), name + ': ' + key).toBe(kind !== 'reader');
      }
    }
  });

  it('repairs the known wrapper and forwarding gaps without converting action methods to signals', () => {
    const input = builtMetadata();
    input.hooks.useCounter!.objectProps!.count = 'reader';
    delete input.hooks.useLocalStorage;
    delete input.origins?.useLocalStorage;
    const { hooks } = auditHookMetadata(input);
    expect(hooks?.useCounter?.objectProps?.count).toBe('signal');
    expect(hooks?.useLocalStorage?.objectProps?.value).toBe('signal');
    expect(hooks?.useWebSocket?.objectProps?.reconnect).toBe('reader');
  });

  it('does not repair an unexpected missing hook or a conflicting member', () => {
    const missing = builtMetadata();
    delete missing.hooks.useFetch;
    delete missing.origins?.useFetch;
    expect(() => auditHookMetadata(missing)).toThrow(/conflicts with the hook contract/);
    const conflict = builtMetadata();
    conflict.hooks.useCounter!.objectProps!.count = 'memo';
    expect(() => auditHookMetadata(conflict)).toThrow(/conflicts with the hook contract/);
  });

  it('rejects ambiguous re-exports instead of assigning them local identities', () => {
    const input = builtMetadata();
    input.origins = { useCounter: null };
    expect(() => auditHookMetadata(input)).toThrow(/Unexpected re-export origin for useCounter/);
  });
});
