import ts from 'typescript-eslint';
import js from '@eslint/js';
export default [
  {ignores:['**/*.d.ts','dist/**','node_modules/**']},
  {files:['src/**/*.{ts,tsx}'],languageOptions:{parser:ts.parser},rules:{
    ...js.configs.recommended.rules,
    'no-undef':'off','no-unused-vars':'off','no-redeclare':'off'
  }}
];
