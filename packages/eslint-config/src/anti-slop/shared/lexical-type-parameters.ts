import type { TSESTree } from '@typescript-eslint/utils';
import { childNodes, type VisitorKeys } from './child-nodes.ts';

function collectInferTypeParameterNames(
  node: TSESTree.Node,
  visitorKeys: VisitorKeys,
  names: Set<string>,
): void {
  if (node.type === 'TSInferType') names.add(node.typeParameter.name.name);
  for (const child of childNodes(node, visitorKeys)) {
    collectInferTypeParameterNames(child, visitorKeys, names);
  }
}

export function lexicalTypeParameterNames(
  node: TSESTree.Node,
  visitorKeys: VisitorKeys,
): ReadonlySet<string> {
  const names = new Set<string>();
  let descendant: TSESTree.Node = node;
  let current: TSESTree.Node | undefined = node;
  while (current !== undefined && current.type !== 'Program') {
    if ('typeParameters' in current) {
      for (const parameter of current.typeParameters?.params ?? []) {
        names.add(parameter.name.name);
      }
    }
    if (
      current.type === 'TSMappedType' &&
      (descendant === current.nameType || descendant === current.typeAnnotation)
    ) {
      names.add(current.key.name);
    }
    if (current.type === 'TSConditionalType' && descendant === current.trueType) {
      collectInferTypeParameterNames(current.extendsType, visitorKeys, names);
    }
    descendant = current;
    current = current.parent;
  }
  return names;
}
