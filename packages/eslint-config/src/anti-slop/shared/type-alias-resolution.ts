import type { TSESTree } from '@typescript-eslint/utils';
import { childNodes, type VisitorKeys } from './child-nodes.ts';
import { lexicalTypeParameterNames } from './lexical-type-parameters.ts';

type TypeBinding = {
  readonly alias: TSESTree.TSTypeAliasDeclaration | null;
  readonly name: string;
  readonly scope: TSESTree.Node;
};

type Substitution = {
  readonly substitutions: Substitutions;
  readonly type: TSESTree.TypeNode;
};

type Substitutions = ReadonlyMap<string, Substitution>;

export type TypeAliasEnvironment = {
  readonly bindingsByName: ReadonlyMap<string, readonly TypeBinding[]>;
  readonly visitorKeys: VisitorKeys;
};

export type ResolvedTypeMatcher = (
  type: TSESTree.TypeNode,
  matches: (child: TSESTree.TypeNode) => boolean,
) => boolean;

function enclosingTypeScope(node: TSESTree.Node): TSESTree.Node {
  let current: TSESTree.Node | undefined = node.parent;
  while (current !== undefined) {
    if (
      current.type === 'Program' ||
      current.type === 'BlockStatement' ||
      current.type === 'TSModuleBlock' ||
      current.type === 'StaticBlock' ||
      current.type === 'SwitchStatement'
    ) {
      return current;
    }
    current = current.parent;
  }
  return node;
}

function declaredTypeBinding(
  node: TSESTree.Node,
): { readonly alias: TSESTree.TSTypeAliasDeclaration | null; readonly name: string } | null {
  if (node.type === 'TSTypeAliasDeclaration') {
    return { alias: node, name: node.id.name };
  }
  if (
    node.type === 'TSInterfaceDeclaration' ||
    node.type === 'TSEnumDeclaration' ||
    node.type === 'ClassDeclaration' ||
    node.type === 'ClassExpression'
  ) {
    return node.id === null ? null : { alias: null, name: node.id.name };
  }
  if (
    node.type === 'ImportSpecifier' ||
    node.type === 'ImportDefaultSpecifier' ||
    node.type === 'ImportNamespaceSpecifier'
  ) {
    return { alias: null, name: node.local.name };
  }
  return null;
}

function collectTypeBindings(
  node: TSESTree.Node,
  visitorKeys: VisitorKeys,
  bindingsByName: Map<string, TypeBinding[]>,
): void {
  const declared = declaredTypeBinding(node);
  if (declared !== null) {
    const bindings = bindingsByName.get(declared.name) ?? [];
    bindings.push({ ...declared, scope: enclosingTypeScope(node) });
    bindingsByName.set(declared.name, bindings);
  }
  for (const child of childNodes(node, visitorKeys)) {
    collectTypeBindings(child, visitorKeys, bindingsByName);
  }
}

export function createTypeAliasEnvironment(
  program: TSESTree.Program,
  visitorKeys: VisitorKeys,
): TypeAliasEnvironment {
  const bindingsByName = new Map<string, TypeBinding[]>();
  collectTypeBindings(program, visitorKeys, bindingsByName);
  return { bindingsByName, visitorKeys };
}

function ancestorDistance(ancestor: TSESTree.Node, node: TSESTree.Node): number | null {
  let current: TSESTree.Node | undefined = node;
  let distance = 0;
  while (current !== undefined) {
    if (current === ancestor) return distance;
    current = current.parent;
    distance += 1;
  }
  return null;
}

function nearestTypeBindings(
  name: string,
  use: TSESTree.Node,
  environment: TypeAliasEnvironment,
): readonly TypeBinding[] {
  const candidates = environment.bindingsByName.get(name) ?? [];
  let nearestDistance = Number.POSITIVE_INFINITY;
  let nearest: TypeBinding[] = [];
  for (const candidate of candidates) {
    const distance = ancestorDistance(candidate.scope, use);
    if (distance === null || distance > nearestDistance) continue;
    if (distance === nearestDistance) {
      nearest.push(candidate);
      continue;
    }
    nearestDistance = distance;
    nearest = [candidate];
  }
  return nearest;
}

function visibleTypeAlias(
  name: string,
  use: TSESTree.Node,
  environment: TypeAliasEnvironment,
): TSESTree.TSTypeAliasDeclaration | null {
  if (lexicalTypeParameterNames(use, environment.visitorKeys).has(name)) return null;
  const bindings = nearestTypeBindings(name, use, environment);
  return bindings.length === 1 ? (bindings[0]?.alias ?? null) : null;
}

function aliasSubstitutions(
  alias: TSESTree.TSTypeAliasDeclaration,
  reference: TSESTree.TSTypeReference,
  base: Substitutions,
): Substitutions | null {
  const parameters = alias.typeParameters?.params ?? [];
  const arguments_ = reference.typeArguments?.params ?? [];
  const next = new Map(base);
  for (const [index, parameter] of parameters.entries()) {
    const explicitArgument = arguments_[index];
    const argument = explicitArgument ?? parameter.default;
    if (argument === undefined) return null;
    const argumentSubstitutions = explicitArgument === undefined ? next : base;
    next.set(parameter.name.name, {
      type: argument,
      substitutions: new Map(argumentSubstitutions),
    });
  }
  return next;
}

export function resolvedTypeMatches(
  type: TSESTree.TypeNode,
  environment: TypeAliasEnvironment,
  matcher: ResolvedTypeMatcher,
): boolean {
  const evaluate = (
    current: TSESTree.TypeNode,
    substitutions: Substitutions,
    resolvingAliases: ReadonlySet<TSESTree.TSTypeAliasDeclaration>,
  ): boolean => {
    if (current.type === 'TSTypeReference' && current.typeName.type === 'Identifier') {
      const name = current.typeName.name;
      const substitution = substitutions.get(name);
      if (substitution !== undefined && !current.typeArguments?.params.length) {
        return evaluate(substitution.type, substitution.substitutions, resolvingAliases);
      }
      const alias = visibleTypeAlias(name, current, environment);
      if (alias !== null && !resolvingAliases.has(alias)) {
        const nextSubstitutions = aliasSubstitutions(alias, current, substitutions);
        if (nextSubstitutions !== null) {
          const nextResolving = new Set(resolvingAliases);
          nextResolving.add(alias);
          return evaluate(alias.typeAnnotation, nextSubstitutions, nextResolving);
        }
      }
    }
    return matcher(current, (child) => evaluate(child, substitutions, resolvingAliases));
  };

  return evaluate(type, new Map(), new Set());
}
