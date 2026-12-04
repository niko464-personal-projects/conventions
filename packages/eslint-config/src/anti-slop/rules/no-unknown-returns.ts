import type { TSESLint, TSESTree } from '@typescript-eslint/utils';
import { parameterOwnerVisitor } from '../shared/function-parameters.ts';
import {
  createTypeAliasEnvironment,
  resolvedTypeMatches,
  type TypeAliasEnvironment,
} from '../shared/type-alias-resolution.ts';

export const noUnknownReturnsRule: TSESLint.RuleModule<'unknownReturn'> = {
  defaultOptions: [],
  meta: {
    type: 'problem',
    schema: [],
    docs: {
      description:
        'Disallow functions whose explicit return contract is unknown or Promise<unknown>.',
    },
    messages: {
      unknownReturn:
        'This function exposes `unknown` to its caller. Parse the value at its boundary and return a named domain type.',
    },
  },
  create(context) {
    let environment: TypeAliasEnvironment | null = null;

    const resolvesToUnknown = (type: TSESTree.TypeNode): boolean =>
      environment !== null &&
      resolvedTypeMatches(type, environment, (resolved, matches) => {
        if (resolved.type === 'TSUnknownKeyword') return true;
        if (resolved.type === 'TSUnionType') return resolved.types.some(matches);
        if (
          resolved.type !== 'TSTypeReference' ||
          resolved.typeName.type !== 'Identifier' ||
          (resolved.typeName.name !== 'Promise' && resolved.typeName.name !== 'PromiseLike')
        ) {
          return false;
        }
        const value = resolved.typeArguments?.params[0];
        return value !== undefined && matches(value);
      });

    return {
      Program(node) {
        environment = createTypeAliasEnvironment(node, context.sourceCode.visitorKeys);
      },
      ...parameterOwnerVisitor((node) => {
        const annotation = node.returnType;
        if (annotation === undefined) return;
        if (!resolvesToUnknown(annotation.typeAnnotation)) return;
        context.report({ node: annotation.typeAnnotation, messageId: 'unknownReturn' });
      }),
    };
  },
};
