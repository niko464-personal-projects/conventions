import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

const moduleMockMethods = new Set(['doMock', 'mock', 'unstable_mockModule']);

type SourceCode = Readonly<TSESLint.SourceCode>;

function resolveVariable(sourceCode: SourceCode, identifier: TSESTree.Identifier) {
  for (
    let scope: TSESLint.Scope.Scope | null = sourceCode.getScope(identifier);
    scope !== null;
    scope = scope.upper
  ) {
    const variable = scope.set.get(identifier.name);
    if (variable !== undefined) return variable;
  }
  return null;
}

function importedName(node: TSESTree.Node): string | null {
  if (node.type !== 'ImportSpecifier') return null;
  return node.imported.type === 'Identifier' ? node.imported.name : node.imported.value;
}

function isTestFrameworkObject(sourceCode: SourceCode, expression: TSESTree.Expression): boolean {
  if (expression.type !== 'Identifier') return false;
  const variable = resolveVariable(sourceCode, expression);
  if (variable === null || variable.defs.length === 0) {
    return expression.name === 'vi' || expression.name === 'jest';
  }
  return variable.defs.some((definition) => {
    if (definition.type !== 'ImportBinding' || definition.parent.type !== 'ImportDeclaration') {
      return false;
    }
    const source = definition.parent.source.value;
    const name = importedName(definition.node);
    return (
      (source === 'vitest' && name === 'vi') || (source === '@jest/globals' && name === 'jest')
    );
  });
}

function moduleMockCall(sourceCode: SourceCode, callee: TSESTree.Expression): boolean {
  if (callee.type !== 'MemberExpression') return false;
  if (!isTestFrameworkObject(sourceCode, callee.object)) return false;
  const property = callee.property;
  const method = callee.computed
    ? property.type === 'Literal' && typeof property.value === 'string'
      ? property.value
      : null
    : property.type === 'Identifier'
      ? property.name
      : null;
  return method !== null && moduleMockMethods.has(method);
}

export const noModuleMockingRule: TSESLint.RuleModule<'moduleMock'> = {
  defaultOptions: [],
  meta: {
    type: 'problem',
    schema: [],
    docs: {
      description:
        'Disallow Vitest and Jest module mocking; tests must replace dependencies through real interfaces.',
    },
    messages: {
      moduleMock:
        'Replace module mocking with dependency injection through a real interface, service layer, or faithful test implementation.',
    },
  },
  create(context) {
    return {
      CallExpression(node) {
        if (moduleMockCall(context.sourceCode, node.callee)) {
          context.report({ node, messageId: 'moduleMock' });
        }
      },
    };
  },
};
