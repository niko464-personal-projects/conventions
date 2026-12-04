import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

export type VisitorKeys = TSESLint.SourceCode['visitorKeys'];

const isNode = (value: unknown): value is TSESTree.Node =>
  typeof value === 'object' && value !== null && 'type' in value && typeof value.type === 'string';

export const childNodes = (node: TSESTree.Node, visitorKeys: VisitorKeys): TSESTree.Node[] => {
  const keys = new Set(visitorKeys[node.type] ?? []);
  return Object.entries(node)
    .filter(([key]) => keys.has(key))
    .flatMap(([, value]: [string, unknown]) => (Array.isArray(value) ? value : [value]))
    .filter(isNode);
};
