module.exports = (api) => {
  api.cache.using(() => process.env.NODE_ENV);
  
  const isDevelopment = process.env.NODE_ENV === 'development';
  const isProduction = process.env.NODE_ENV === 'production';
  const isTest = process.env.NODE_ENV === 'test';
  
  const presets = [
    ['@babel/preset-env', {
      bugfixes: true,
      modules: false,
      targets: {
        browsers: [
          'last 2 Chrome versions',
          'last 2 Firefox versions',
          'last 2 Safari versions',
          'last 2 Edge versions',
          'chrome >= 87',
          'firefox >= 78',
          'safari >= 14',
          'edge >= 88',
        ],
        esmodules: true,
      },
      useBuiltIns: 'usage',
      corejs: { version: '3.30', proposals: true },
      shippedProposals: true,
    }],
    ['@babel/preset-react', {
      runtime: 'automatic',
      development: isDevelopment,
    }],
    '@babel/preset-typescript',
  ];
  
  const plugins = [
    ['@babel/plugin-transform-runtime', {
      corejs: false,
      helpers: true,
      regenerator: true,
      useESModules: true,
      absoluteRuntime: false,
      version: '^7.22.15',
    }],
    ['@babel/plugin-proposal-decorators', { legacy: true }],
    '@babel/plugin-proposal-class-properties',
    '@babel/plugin-proposal-private-methods',
    '@babel/plugin-proposal-private-property-in-object',
    '@babel/plugin-proposal-export-namespace-from',
    '@babel/plugin-proposal-export-default-from',
    ['@babel/plugin-proposal-pipeline-operator', { proposal: 'minimal' }],
    '@babel/plugin-syntax-import-assertions',
    '@babel/plugin-syntax-import-meta',
    '@babel/plugin-syntax-top-level-await',
    '@babel/plugin-transform-modules-commonjs',
    'babel-plugin-macros',
    ...(isProduction ? [
      'babel-plugin-transform-react-remove-prop-types',
      'babel-plugin-transform-react-constant-elements',
      'babel-plugin-transform-react-inline-elements',
    ] : []),
    ...(isDevelopment ? [
      'react-refresh/babel',
    ] : []),
    ...(isTest ? [
      ['babel-plugin-istanbul', {
        exclude: [
          '**/*.test.js',
          '**/*.test.jsx',
          '**/*.test.ts',
          '**/*.test.tsx',
          '**/test/**',
          '**/__tests__/**',
          '**/*.spec.*',
        ],
      }],
    ] : []),
  ];
  
  const env = {
    development: {
      presets,
      plugins,
      assumptions: {
        setPublicClassFields: true,
        privateFieldsAsProperties: true,
      },
    },
    production: {
      presets,
      plugins,
      assumptions: {
        setPublicClassFields: true,
        privateFieldsAsProperties: true,
      },
    },
    test: {
      presets: [
        ['@babel/preset-env', {
          targets: { node: 'current' },
          modules: 'commonjs',
        }],
        '@babel/preset-react',
        '@babel/preset-typescript',
      ],
      plugins: [
        '@babel/plugin-transform-runtime',
        '@babel/plugin-transform-modules-commonjs',
        'babel-plugin-dynamic-import-node',
        'babel-plugin-macros',
        ['babel-plugin-istanbul', {
          exclude: [
            '**/*.test.js',
            '**/*.test.jsx',
            '**/*.test.ts',
            '**/*.test.tsx',
            '**/test/**',
            '**/__tests__/**',
            '**/*.spec.*',
          ],
        }],
      ],
    },
  };
  
  return {
    presets,
    plugins,
    env,
    ignore: [
      'node_modules/**',
      'dist/**',
      'build/**',
      'coverage/**',
      '**/*.test.js',
      '**/*.test.jsx',
      '**/*.test.ts',
      '**/*.test.tsx',
      '**/test/**',
      '**/__tests__/**',
      '**/*.spec.*',
    ],
    sourceType: 'unambiguous',
    sourceMaps: true,
    retainLines: isDevelopment,
    compact: isProduction ? true : false,
    comments: isDevelopment,
    minified: isProduction,
    shouldPrintComment: (val) => !/^\s*istanbul\s+ignore\s/.test(val),
    overrides: [
      {
        test: /\.js$/,
        include: /node_modules[\\/](webpack|html-webpack-plugin|webpack-dev-server)/,
        sourceType: 'script',
      },
      {
        test: /\.glsl$/,
        exclude: /node_modules/,
        use: ['raw-loader'],
      },
      {
        test: /\.(vert|frag)$/,
        exclude: /node_modules/,
        use: ['raw-loader'],
      },
    ],
    exclude: [
      /core-js/,
      /regenerator-runtime/,
      /webpack\/buildin/,
    ],
  };
};