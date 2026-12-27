import type { ModuleReactiveMetadata } from '@fictjs/compiler';
import {
  parseModuleReactiveMetadata,
  serializeCompatibleMetadata
} from '@fictjs/compiler/graph-host';
import { deepStrictEqual, ok, strictEqual } from 'node:assert';
import { readFileSync } from 'node:fs';
import type { Rolldown } from 'tsdown';

// These hooks return another helper's controls, which the compiler cannot infer.
const delegated = [
  'useDebounceFn',
  'useThrottleFn',
  'useStorage',
  'useLocalStorage',
  'useSessionStorage'
];

// These callable wrappers normalize writes but a zero-argument read is a signal.
// Other readers (e.g. usePermission().query) must never be auto-called in JSX.
const wrappedSignals = [
  ['useCounter', 'count'],
  ['useIdle', 'active'],
  ['useTitle', 'title'],
  ['useVirtualList', 'scrollTop']
] as const;

export function auditHookMetadata(generated: ModuleReactiveMetadata): ModuleReactiveMetadata {
  const contract = parseModuleReactiveMetadata(
    readFileSync('contracts/fict-metadata.json', 'utf8')
  );
  ok(contract?.version === 3 && contract.hooks, 'Invalid hook metadata contract');
  const { origins, ...metadata } = structuredClone(generated);
  const hooks = metadata.hooks;
  ok(hooks, 'No generated hook metadata');
  for (const [name, origin] of Object.entries(origins ?? {})) {
    ok(hooks[name] && origin?.[1] === name, 'Unexpected re-export origin for ' + name);
  }
  for (const name of delegated) {
    hooks[name] ??= contract.hooks[name]!;
  }
  for (const [name, key] of wrappedSignals) {
    const props = hooks[name]?.objectProps;
    if (props?.[key] === 'reader') props[key] = 'signal';
  }
  deepStrictEqual(metadata, contract, 'Generated Fict metadata conflicts with the hook contract');

  // The package exposes a single bundled entry. Use its local binding identity
  // instead of publishing compiler hashes of absolute checkout paths.
  const publicOrigins: NonNullable<ModuleReactiveMetadata['origins']> = {};
  for (const name of Object.keys(contract.hooks)) publicOrigins[name] = ['', name];
  return { ...contract, origins: publicOrigins };
}

export function hookMetadataPlugin(): Rolldown.Plugin {
  return {
    name: 'fict-hooks-metadata',
    generateBundle(_options, bundle) {
      const asset = (file: string) => {
        const output = bundle[file];
        ok(output?.type === 'asset' && typeof output.source === 'string', 'Missing ' + file);
        return output;
      };
      const current = asset('index.fict.meta.v3.json');
      const generated = parseModuleReactiveMetadata(String(current.source));
      ok(generated, 'Invalid generated Fict metadata');
      const audited = auditHookMetadata(generated);
      for (const version of [1, 2] as const) {
        const file = version === 1 ? 'index.fict.meta.json' : 'index.fict.meta.v2.json';
        const legacy = asset(file);
        const parsed = parseModuleReactiveMetadata(String(legacy.source));
        strictEqual(parsed?.version, version, 'Invalid schema in ' + file);
        deepStrictEqual(parsed, JSON.parse(serializeCompatibleMetadata(generated, version)));
        legacy.source = serializeCompatibleMetadata(audited, version) + '\n';
      }
      current.source = JSON.stringify(audited) + '\n';
    }
  };
}
