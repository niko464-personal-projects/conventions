import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

export type ParameterOwner =
  | TSESTree.ArrowFunctionExpression
  | TSESTree.FunctionDeclaration
  | TSESTree.FunctionExpression
  | TSESTree.TSCallSignatureDeclaration
  | TSESTree.TSConstructSignatureDeclaration
  | TSESTree.TSConstructorType
  | TSESTree.TSDeclareFunction
  | TSESTree.TSEmptyBodyFunctionExpression
  | TSESTree.TSFunctionType
  | TSESTree.TSMethodSignature;

export const parameterOwnerVisitor = (check: (node: ParameterOwner) => void) => ({
  ArrowFunctionExpression: check,
  FunctionDeclaration: check,
  FunctionExpression: check,
  TSCallSignatureDeclaration: check,
  TSConstructSignatureDeclaration: check,
  TSConstructorType: check,
  TSDeclareFunction: check,
  TSEmptyBodyFunctionExpression: check,
  TSFunctionType: check,
  TSMethodSignature: check,
});

type FunctionParameter = TSESTree.Parameter | TSESTree.DestructuringPattern;

export function containsUnknownType(type: TSESTree.TypeNode): boolean {
  if (type.type === 'TSUnknownKeyword') return true;
  return type.type === 'TSUnionType' && type.types.some(containsUnknownType);
}

export function functionParameterTypeAnnotation(
  parameter: FunctionParameter,
): TSESTree.TSTypeAnnotation | undefined {
  if (parameter.type === 'TSParameterProperty') {
    return functionParameterTypeAnnotation(parameter.parameter);
  }
  if (parameter.type === 'RestElement') {
    return parameter.typeAnnotation ?? functionParameterTypeAnnotation(parameter.argument);
  }
  if (parameter.type === 'AssignmentPattern') {
    return parameter.typeAnnotation ?? functionParameterTypeAnnotation(parameter.left);
  }
  if (parameter.type === 'MemberExpression') return undefined;
  return parameter.typeAnnotation;
}

export function functionParameterBindingName(
  parameter: FunctionParameter,
  sourceCode: Readonly<TSESLint.SourceCode>,
): string {
  if (parameter.type === 'TSParameterProperty') {
    return functionParameterBindingName(parameter.parameter, sourceCode);
  }
  if (parameter.type === 'AssignmentPattern') {
    return functionParameterBindingName(parameter.left, sourceCode);
  }
  if (parameter.type === 'RestElement') {
    return functionParameterBindingName(parameter.argument, sourceCode);
  }
  if (parameter.type === 'Identifier') return parameter.name;

  const sourceText = sourceCode.getText(parameter);
  const annotation = functionParameterTypeAnnotation(parameter);
  return annotation === undefined
    ? sourceText
    : sourceText.slice(0, annotation.range[0] - parameter.range[0]).trimEnd();
}
