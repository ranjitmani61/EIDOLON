const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const { CleanWebpackPlugin } = require('clean-webpack-plugin');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const webpack = require('webpack');
const BundleAnalyzerPlugin = require('webpack-bundle-analyzer').BundleAnalyzerPlugin;
const { WebpackManifestPlugin } = require('webpack-manifest-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const ForkTsCheckerWebpackPlugin = require('fork-ts-checker-webpack-plugin');
const ESLintPlugin = require('eslint-webpack-plugin');

const isDevelopment = process.env.NODE_ENV !== 'production';
const shouldAnalyze = process.env.ANALYZE === 'true';

module.exports = {
  mode: isDevelopment ? 'development' : 'production',
  devtool: isDevelopment ? 'eval-source-map' : 'source-map',
  
  entry: {
    eidolon: './src/genesis-void/entry-points/development-entry.js',
    cognitive: './src/genesis-void/cognitive-engines/neuro-tracker/ghost-tracking-core.js',
    biometric: './src/utils/biometrics/sensor-adapters/webcam-analyzer.js',
  },
  
  output: {
    path: path.resolve(__dirname, '../../dist'),
    filename: isDevelopment ? 'js/[name].bundle.js' : 'js/[name].[contenthash].bundle.js',
    chunkFilename: isDevelopment ? 'js/[name].chunk.js' : 'js/[name].[contenthash].chunk.js',
    assetModuleFilename: 'assets/[hash][ext][query]',
    publicPath: '/',
    globalObject: 'this',
    clean: true,
  },
  
  resolve: {
    extensions: ['.js', '.jsx', '.ts', '.tsx', '.json', '.wasm'],
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@cognitive': path.resolve(__dirname, './src/genesis-void/cognitive-engines'),
      '@ui': path.resolve(__dirname, './src/genesis-void/ui-components'),
      '@sensors': path.resolve(__dirname, './src/utils/biometrics/sensor-adapters'),
      '@shaders': path.resolve(__dirname, './src/genesis-void/ui-components/void-canvas/shaders'),
    },
    fallback: {
      fs: false,
      path: require.resolve('path-browserify'),
      crypto: require.resolve('crypto-browserify'),
      stream: require.resolve('stream-browserify'),
      buffer: require.resolve('buffer/'),
      util: require.resolve('util/'),
    },
  },
  
  module: {
    rules: [
      // JavaScript/TypeScript
      {
        test: /\.(js|jsx|ts|tsx)$/,
        exclude: /node_modules/,
        use: {
          loader: 'babel-loader',
          options: {
            cacheDirectory: true,
            cacheCompression: false,
            configFile: path.resolve(__dirname, 'babel.config.js'),
          },
        },
      },
      
      // Shader files (GLSL, WGSL)
      {
        test: /\.(glsl|vert|frag|wgsl)$/,
        type: 'asset/source',
        generator: {
          filename: 'shaders/[hash][ext]',
        },
      },
      
      // WebAssembly
      {
        test: /\.wasm$/,
        type: 'webassembly/async',
      },
      
      // CSS/SCSS
      {
        test: /\.(sa|sc|c)ss$/,
        use: [
          isDevelopment ? 'style-loader' : MiniCssExtractPlugin.loader,
          {
            loader: 'css-loader',
            options: {
              modules: {
                auto: true,
                localIdentName: isDevelopment 
                  ? '[name]__[local]--[hash:base64:5]' 
                  : '[hash:base64:8]',
              },
            },
          },
          'postcss-loader',
          'sass-loader',
        ],
      },
      
      // Assets (images, fonts, audio)
      {
        test: /\.(png|jpe?g|gif|svg|webp|avif)$/i,
        type: 'asset',
        parser: {
          dataUrlCondition: {
            maxSize: 10 * 1024, // 10KB
          },
        },
        generator: {
          filename: 'images/[hash][ext][query]',
        },
      },
      {
        test: /\.(woff2?|eot|ttf|otf)$/i,
        type: 'asset/resource',
        generator: {
          filename: 'fonts/[hash][ext][query]',
        },
      },
      {
        test: /\.(mp3|wav|ogg|flac)$/i,
        type: 'asset/resource',
        generator: {
          filename: 'audio/[hash][ext][query]',
        },
      },
      
      // WebGPU/WebGL specific
      {
        test: /\.compute$/,
        type: 'asset/source',
      },
    ],
  },
  
  plugins: [
    new CleanWebpackPlugin(),
    
    new HtmlWebpackPlugin({
      template: './public/index.html',
      filename: 'index.html',
      chunks: ['eidolon'],
      minify: false, // Keep structure for development
      inject: 'body',
      scriptLoading: 'module',
      meta: {
        viewport: 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no',
        'theme-color': '#000000',
        'description': 'EIDOLON: A digital nervous system',
        'robots': 'noindex, nofollow',
      },
    }),
    
    new CopyWebpackPlugin({
      patterns: [
        {
          from: 'public',
          to: '.',
          globOptions: {
            ignore: ['**/index.html'],
          },
        },
        {
          from: 'src/genesis-void/ui-components/void-canvas/shaders',
          to: 'shaders',
        },
      ],
    }),
    
    new webpack.DefinePlugin({
      'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV || 'development'),
      'process.env.EIDOLON_VERSION': JSON.stringify(require('../../package.json').version),
      '__DEV__': isDevelopment,
      '__PROD__': !isDevelopment,
      '__ANALYZE__': shouldAnalyze,
      'typeof window': JSON.stringify('object'),
    }),
    
    new webpack.ProvidePlugin({
      Buffer: ['buffer', 'Buffer'],
      process: 'process/browser',
    }),
    
    new ForkTsCheckerWebpackPlugin({
      typescript: {
        configFile: path.resolve(__dirname, '../../tsconfig.json'),
        diagnosticOptions: {
          semantic: true,
          syntactic: true,
        },
        mode: 'write-references',
      },
      eslint: {
        files: './src/**/*.{js,jsx,ts,tsx}',
      },
    }),
    
    new ESLintPlugin({
      extensions: ['js', 'jsx', 'ts', 'tsx'],
      failOnError: !isDevelopment,
      cache: true,
    }),
    
    new WebpackManifestPlugin({
      fileName: 'asset-manifest.json',
      publicPath: '/',
      generate: (seed, files, entries) => ({
        files: files.reduce((manifest, file) => {
          manifest[file.name] = file.path;
          return manifest;
        }, seed),
        entrypoints: entries,
      }),
    }),
    
    ...(shouldAnalyze ? [new BundleAnalyzerPlugin({
      analyzerMode: 'server',
      analyzerPort: 8888,
      openAnalyzer: true,
    })] : []),
  ],
  
  optimization: {
    splitChunks: {
      chunks: 'all',
      minSize: 20000,
      maxSize: 244000,
      minChunks: 1,
      maxAsyncRequests: 30,
      maxInitialRequests: 30,
      automaticNameDelimiter: '~',
      cacheGroups: {
        vendors: {
          test: /[\\/]node_modules[\\/]/,
          priority: -10,
          reuseExistingChunk: true,
        },
        default: {
          minChunks: 2,
          priority: -20,
          reuseExistingChunk: true,
        },
        cognitive: {
          test: /[\\/]src[\\/]genesis-void[\\/]cognitive-engines/,
          name: 'cognitive',
          chunks: 'all',
          priority: -5,
          reuseExistingChunk: true,
        },
        biometrics: {
          test: /[\\/]src[\\/]utils[\\/]biometrics/,
          name: 'biometrics',
          chunks: 'all',
          priority: -5,
          reuseExistingChunk: true,
        },
      },
    },
    runtimeChunk: 'single',
    minimize: false, // Disable minification in development
  },
  
  devServer: {
    static: {
      directory: path.join(__dirname, '../../dist'),
    },
    historyApiFallback: true,
    hot: true,
    open: true,
    port: 3000,
    host: 'localhost',
    client: {
      overlay: {
        errors: true,
        warnings: false,
      },
      logging: 'info',
      progress: true,
    },
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
      'Access-Control-Allow-Headers': 'X-Requested-With, content-type, Authorization',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
    allowedHosts: 'all',
    compress: true,
  },
  
  experiments: {
    asyncWebAssembly: true,
    topLevelAwait: true,
    layers: true,
  },
  
  performance: {
    hints: isDevelopment ? false : 'warning',
    maxEntrypointSize: 1024 * 1024, // 1MB
    maxAssetSize: 1024 * 1024, // 1MB
  },
  
  cache: {
    type: 'filesystem',
    buildDependencies: {
      config: [__filename],
    },
    cacheDirectory: path.resolve(__dirname, '../../node_modules/.cache/webpack'),
  },
};