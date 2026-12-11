// Jest 設定（jest-conventions スキル）
// 結合テスト IT-LIST-009（UTC を日本時間で表示）のため、タイムゾーンを起動時に固定する
process.env.TZ = 'Asia/Tokyo';

module.exports = {
  preset: 'jest-expo',
  // 全体並列実行時、重いモジュールの初回読み込みで 5000ms を超えるため延長する
  testTimeout: 20000,
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  testPathIgnorePatterns: ['/node_modules/', '/e2e/', '/android/', '/ios/'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@sentry/react-native|native-base|react-native-svg|react-native-paper|react-native-vector-icons|aws-amplify|@aws-amplify/.*))',
  ],
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.test.{ts,tsx}',
    '!src/test/**',
    '!src/types/**',
  ],
  coverageDirectory: '<rootDir>/tests/reports/coverage',
  reporters: [
    'default',
    [
      'jest-junit',
      {
        outputDirectory: 'tests/reports',
        outputName: 'junit.xml',
        titleTemplate: '{title}',
        classNameTemplate: '{classname}',
        ancestorSeparator: ' › ',
      },
    ],
  ],
};
