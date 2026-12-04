import type { TSESLint, TSESTree } from '@typescript-eslint/utils';
import {
  functionParameterBindingName,
  functionParameterTypeAnnotation,
  parameterOwnerVisitor,
} from '../shared/function-parameters.ts';
import {
  createTypeAliasEnvironment,
  resolvedTypeMatches,
  type TypeAliasEnvironment,
} from '../shared/type-alias-resolution.ts';

export const noObjectParametersRule: TSESLint.RuleModule<'objectParameter'> = {
  defaultOptions: [],
  meta: {
    type: 'problem',
    schema: [],
    docs: {
      description:
        'Disallow object function parameters; inputs must use an owner-provided type and be parsed at their boundary.',
    },
    messages: {
      objectParameter:
        'Parameter `{{parameter}}` uses the broad `object` type. Accept a named owner type; parse external input at its boundary before calling this function.',
    },
  },
  create(context) {
    let environment: TypeAliasEnvironment | null = null;

    const resolvesToObject = (type: TSESTree.TypeNode): boolean =>
      environment !== null &&
      resolvedTypeMatches(type, environment, (resolved, matches) => {
        if (resolved.type === 'TSObjectKeyword') return true;
        return resolved.type === 'TSUnionType' && resolved.types.some(matches);
      });

    return {
      Program(node) {
        environment = createTypeAliasEnvironment(node, context.sourceCode.visitorKeys);
      },
      ...parameterOwnerVisitor((node) => {
        for (const parameter of node.params) {
          const annotation = functionParameterTypeAnnotation(parameter);
          if (annotation === undefined) continue;
          if (!resolvesToObject(annotation.typeAnnotation)) continue;
          context.report({
            node: annotation.typeAnnotation,
            messageId: 'objectParameter',
            data: { parameter: functionParameterBindingName(parameter, context.sourceCode) },
          });
        }
      }),
    };
  },
};
