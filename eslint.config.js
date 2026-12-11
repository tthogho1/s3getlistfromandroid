// ESLint 設定（基本設計 1-5、詳細設計 3-1 のレイヤー規則、3-3 の禁止事項）
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierRecommended = require('eslint-plugin-prettier/recommended');

// services/ 以外から直接 import してはいけない外部ライブラリ
const SERVICE_ONLY_PACKAGES = [
  {
    group: ['aws-amplify', 'aws-amplify/*', '@aws-amplify/*'],
    message: 'Amplify は services/ か config/ からだけ使う',
  },
  { group: ['expo-secure-store'], message: 'セキュアストレージは services/ からだけ使う' },
  { group: ['@react-native-async-storage/*'], message: 'AsyncStorage は services/ からだけ使う' },
  { group: ['react-native-blob-util'], message: 'blob-util は services/ からだけ使う' },
  { group: ['@react-native-community/netinfo'], message: 'NetInfo は services/ からだけ使う' },
];

module.exports = defineConfig([
  expoConfig,
  prettierRecommended,
  {
    ignores: ['dist/*', 'node_modules/*', '.expo/*', 'android/*', 'ios/*', 'tests/*', 'coverage/*'],
  },
  {
    rules: {
      'no-console': 'error',
    },
  },
  {
    // 画面・コンポーネント: services/ と外部ライブラリを直接呼ばない
    files: ['src/app/**', 'src/components/**'],
    ignores: ['src/app/_layout.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...SERVICE_ONLY_PACKAGES,
            { group: ['@/services/*'], message: '画面・コンポーネントからは stores/ 経由で呼ぶ' },
          ],
        },
      ],
    },
  },
  {
    // ストア: React コンポーネントを import しない。外部ライブラリは services/ 経由
    files: ['src/stores/**'],
    ignores: ['**/*.test.ts', '**/*.test.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...SERVICE_ONLY_PACKAGES,
            { group: ['@/components/*', '@/app/*'], message: 'ストアから UI を import しない' },
          ],
        },
      ],
    },
  },
  {
    // utils: 純粋関数。外部ライブラリとストア・サービスに依存しない
    files: ['src/utils/**'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...SERVICE_ONLY_PACKAGES,
            {
              group: ['@/services/*', '@/stores/*', '@/components/*'],
              message: 'utils は純粋関数に限る',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['jest.setup.ts', '**/*.test.ts', '**/*.test.tsx', 'src/test/**'],
    languageOptions: {
      globals: {
        jest: 'readonly',
        describe: 'readonly',
        it: 'readonly',
        expect: 'readonly',
        beforeEach: 'readonly',
        afterEach: 'readonly',
      },
    },
  },
]);
