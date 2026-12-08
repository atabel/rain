import {define} from 'rstack';

define.lint(({globalIgnores, js, ts, reactPlugin, reactHooksPlugin, jsxA11yPlugin}) => [
    globalIgnores(['.next/**', 'out/**', 'build/**', 'next-env.d.ts', '.yarn/**', '.rstack/**']),
    js.configs.recommended,
    ts.configs.recommended,
    reactPlugin.configs.recommended,
    reactHooksPlugin.configs.recommended,
    jsxA11yPlugin.configs.recommended,
]);

define.fmt({
    printWidth: 110,
    tabWidth: 4,
    singleQuote: true,
    trailingComma: 'es5',
    bracketSpacing: false,
    proseWrap: 'always',
    ignorePatterns: ['.next/**', 'out/**', 'build/**', '.yarn/**', '.rstack/**', 'AGENTS.md', '.yarnrc.yml'],
    overrides: [
        {
            files: 'package.json',
            options: {
                tabWidth: 4,
                printWidth: 250,
            },
        },
        {
            files: ['*.yml', '*.yaml'],
            options: {
                tabWidth: 4,
                printWidth: 150,
            },
        },
        {
            files: '*.md',
            options: {
                tabWidth: 2,
            },
        },
    ],
});

define.staged({
    '*.{ts,tsx}': ['rs lint --fix', 'rs fmt'],
    '*.{css,md,json}': 'rs fmt',
});
