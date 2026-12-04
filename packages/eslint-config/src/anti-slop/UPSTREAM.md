# Vendored anti-slop

Source: [dmmulroy/anti-slop](https://github.com/dmmulroy/anti-slop), commit `13909c9e07590f5a85d93c62712259fe14a883f7`, by way of [liban_basketball's copy](https://github.com/NiYo-Technologies/liban_basketball/tree/main/tools/oxlint/anti-slop) of the same commit. The upstream `LICENSE` (MIT) is kept verbatim next to this file.

Copied: four rules from `src/rules/` and the `src/shared/` helpers they need:

- `no-unknown-parameters`
- `no-unknown-returns`
- `no-object-parameters`
- `no-module-mocking`

Upstream writes them for Oxlint's ESLint-compatible plugin API. The port changes only what ESLint, typescript-eslint's AST and this repo's lint need:

- Each rule is a typescript-eslint `RuleModule` with `create` instead of `defineRule` with `createOnce`, so the per-file type-alias cache and Oxlint-only nodes (`TSParenthesizedType`, `V8IntrinsicExpression`) are gone.
- Parameter text is sliced with `range` instead of `start`.
- `no-module-mocking` drops `isGlobalReference`, which typescript-eslint's `SourceCode` type lacks; an unresolved `vi` or `jest` still counts as the global.
- The visitor-key walk lives once in `shared/child-nodes.ts`.
- Comments are removed, since `@niko464/no-comments` bans them in this repo.

To update, fetch an explicit upstream commit, port the changes and update the commit above.
