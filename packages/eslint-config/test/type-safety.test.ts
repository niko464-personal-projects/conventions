import { ESLint, type Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';
import { base, typeSafety } from '../src/index.ts';

const ruleIds = async (code: string, config: Linter.Config[] = typeSafety, filePath = 'x.ts') => {
  const eslint = new ESLint({
    cwd: import.meta.dirname,
    overrideConfigFile: true,
    overrideConfig: config,
  });
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).map(({ ruleId, message }) => ruleId ?? message);
};

const cases: [rule: string, broken: string[], clean: string[]][] = [
  [
    '@typescript-eslint/consistent-type-assertions',
    [
      'export const a = JSON.parse("1") as number;\n',
      'export const a = <number>JSON.parse("1");\n',
    ],
    ['export const a = [1, 2] as const;\nexport const b = { c: "d" } as const;\n'],
  ],
  [
    '@typescript-eslint/no-non-null-assertion',
    ['export const f = (a: string | undefined) => a!.length;\n'],
    ['export const f = (a: string | undefined) => a?.length;\n'],
  ],
  [
    '@typescript-eslint/no-extra-non-null-assertion',
    ['export const f = (a: { b?: { c: number } }) => a.b!!.c;\n'],
    ['export const f = (a: { b?: { c: number } }) => a.b?.c;\n'],
  ],
  [
    '@typescript-eslint/no-non-null-asserted-optional-chain',
    ['export const f = (a?: { b: number }) => a?.b!;\n'],
    ['export const f = (a?: { b: number }) => a?.b;\n'],
  ],
  [
    'anti-slop/no-unknown-parameters',
    [
      'export const f = (input: unknown) => input;\n',
      'export function f(input: string | unknown) {\n  return input;\n}\n',
      'export type F = (input: unknown) => void;\n',
      'export class A {\n  constructor(private readonly input: unknown) {}\n}\n',
    ],
    [
      'export const f = (input: string) => input;\n',
      'export const wrap = (cause: unknown) => new Error("failed", { cause });\n',
      'export const isText = (value: unknown): value is string => typeof value === "string";\n',
    ],
  ],
  [
    'anti-slop/no-unknown-returns',
    [
      'export function f(): unknown {\n  return 1;\n}\n',
      'export const f = async (): Promise<unknown> => 1;\n',
      'type Loose = unknown;\nexport const f = (): Loose => 1;\n',
    ],
    ['export const f = (): number => 1;\n', 'export const f = () => JSON.parse("1");\n'],
  ],
  [
    'anti-slop/no-object-parameters',
    [
      'export const f = (input: object) => input;\n',
      'type Anything = object;\nexport const f = (input: Anything | null) => input;\n',
      'export const f = ({ a }: object) => a;\n',
    ],
    ['type Input = { a: number };\nexport const f = (input: Input) => input;\n'],
  ],
  [
    'anti-slop/no-module-mocking',
    [
      'import { vi } from "vitest";\nvi.mock("./db");\n',
      'import { vi } from "vitest";\nvi["doMock"]("./db");\n',
      'import { jest } from "@jest/globals";\njest.unstable_mockModule("./db", () => ({}));\n',
      'jest.mock("./db");\n',
    ],
    [
      'import { vi } from "vitest";\nexport const spy = vi.fn();\n',
      'const vi = { mock: (path: string) => path };\nvi.mock("./db");\n',
    ],
  ],
];

describe.each(cases)('typeSafety: %s', (rule, broken, clean) => {
  it.each(broken)('reports %j', async (code) => {
    expect(await ruleIds(code)).toContain(rule);
  });

  it.each(clean)('allows %j', async (code) => {
    expect(await ruleIds(code)).toEqual([]);
  });
});

describe('typeSafety', () => {
  it.each(['x.tsx', 'x.mts', 'x.cts'])('lints %s files', async (filePath) => {
    expect(
      await ruleIds('export const a = JSON.parse("1") as number;\n', typeSafety, filePath),
    ).toEqual(['@typescript-eslint/consistent-type-assertions']);
  });

  it('sits next to typescript-eslint recommended without redefining its plugin', async () => {
    expect(
      await ruleIds('export const f = (a?: string) => a!;\n', [
        ...tseslint.configs.recommended,
        ...base,
        ...typeSafety,
      ]),
    ).toEqual(['@typescript-eslint/no-non-null-assertion']);
  });

  it.each([
    [
      'eslint-disable-next-line',
      '// eslint-disable-next-line @typescript-eslint/no-non-null-assertion\nexport const f = (a?: string) => a!;\n',
      '@typescript-eslint/no-non-null-assertion',
    ],
    [
      'eslint-disable-line',
      'export const f = (input: unknown) => input; // eslint-disable-line anti-slop/no-unknown-parameters\n',
      'anti-slop/no-unknown-parameters',
    ],
    [
      'a blanket eslint-disable',
      '/* eslint-disable */\nexport const a = JSON.parse("1") as number;\n',
      '@typescript-eslint/consistent-type-assertions',
    ],
  ])('with base, is not silenced by %s', async (_, code, rule) => {
    expect(await ruleIds(code, [...base, ...typeSafety])).toEqual(
      expect.arrayContaining(['@niko464/no-comments', rule]),
    );
  });
});
