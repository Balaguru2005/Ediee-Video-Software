import js from '@eslint/js';
import ts from 'typescript-eslint';
export default ts.config(
  { ignores: ['**/dist/**', '**/target/**', '.tools/**', '**/gen/**'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  { rules: { 'no-undef': 'off', '@typescript-eslint/no-non-null-assertion': 'off' } },
);
