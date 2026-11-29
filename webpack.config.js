const path = require('path');
const webpack = require('webpack');
const { CleanWebpackPlugin } = require('clean-webpack-plugin');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const ExtensionManifestPlugin = require('webpack-extension-manifest-plugin');
const WebExtensionPlugin = require('webpack-target-webextension');

module.exports = (env, argv) => {
  const isDevelopment = argv.mode === 'development';
  const targetBrowser = process.env.TARGET_BROWSER || 'chrome';

  const manifest = require('./manifest.json');

  // Per-browser manifest adjustments.
  if (targetBrowser === 'firefox') {
    delete manifest.background.service_worker;
    manifest.background.scripts = ['background.js'];
    manifest.browser_specific_settings = {
      gecko: {
        id: 'anime4k-webextension@chenmozhijin',
        data_collection_permissions: { required: ['none'] },
      },
    };
  }

  // flux-fidelity ONNX runtime asset layout: providers are real files at the extension root.
  // The webgpu PROVIDER bundle is primary (ort.webgpu.min.js) - imported via the alias/ProvidePlugin;
  // the wasm PROVIDER bundle (ort.wasm.min.js) is the no-WebGPU fallback. The onnxruntime runtime
  // dynamically imports './ort-wasm-simd-threaded.mjs' relative to its own URL, so the .mjs loader
  // siblings + the threaded .wasm binaries must be emitted next to it or Chrome 404s them.
  const ortAssets = [
    { from: 'node_modules/onnxruntime-web/dist/ort.webgpu.min.js', to: 'ort.webgpu.min.js' },
    { from: 'node_modules/onnxruntime-web/dist/ort.webgpu.min.mjs', to: 'ort.webgpu.min.mjs' },
    { from: 'node_modules/onnxruntime-web/dist/ort.webgpu.mjs', to: 'ort.webgpu.mjs' },
    { from: 'node_modules/onnxruntime-web/dist/ort.wasm.min.js', to: 'ort.wasm.min.js' },
    { from: 'node_modules/onnxruntime-web/dist/ort.wasm.min.mjs', to: 'ort.wasm.min.mjs' },
    { from: 'node_modules/onnxruntime-web/dist/ort.wasm.mjs', to: 'ort.wasm.mjs' },
    { from: 'node_modules/onnxruntime-web/dist/ort.wasm.js', to: 'ort.wasm.js' },
    { from: 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', to: 'ort-wasm-simd-threaded.wasm' },
    { from: 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm', to: 'ort-wasm-simd-threaded.jsep.wasm' },
    { from: 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs', to: 'ort-wasm-simd-threaded.mjs' },
    { from: 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.mjs', to: 'ort-wasm-simd-threaded.jsep.mjs' },
  ];

  return {
    entry: {
      'neural-frame': './src/frame/neural-frame-runtime.ts',
      popup: './src/ui/popup/popup.ts',
      options: './src/ui/options/options.ts',
      onboarding: './src/ui/onboarding/onboarding.ts',
      content: './src/content.ts',
      background: './src/background.ts',
    },
    output: {
      filename: '[name].js',
      path: path.resolve(__dirname, 'dist-' + targetBrowser),
      clean: true,
      // Avoid webpack's automatic public-path fallback (which would emit Function()).
      // Async chunks still resolve to packaged-extension URLs via runtime.getURL().
      publicPath: targetBrowser === 'firefox' ? '' : 'auto',
    },
    module: {
      rules: [
        { test: /\.ts$/, loader: 'esbuild-loader', options: { loader: 'ts', target: 'es2022' }, exclude: /node_modules/ },
        { test: /\.css$/, use: [MiniCssExtractPlugin.loader, 'css-loader'] },
        { test: /\.wgsl$/, type: 'asset/source' },
      ],
    },
    resolve: {
      // flux: the package root 'onnxruntime-web' resolves to the single CJS webgpu provider bundle
      // (node_modules/onnxruntime-web/dist/ort.webgui.min.js). Importing the package root lets the
      // alias intercept; deep sub-path alias targets break webpack's alias resolution (it appends the
      // sub-path after the mapped dir). ProvidePlugin points at the same bundle so any bare `ort`
      // reference loads the runtime that sets globalThis.ort on eval.
      alias: { 'onnxruntime-web': path.join(__dirname, 'node_modules/onnxruntime-web/dist/ort.webgpu.min.js') },
      extensions: ['.ts', '.js', '.wgsl'],
    },
    plugins: [
      new webpack.ProvidePlugin({ ort: 'onnxruntime-web' }),
      new CleanWebpackPlugin(),
      new CopyWebpackPlugin({
        patterns: [
          { from: '*.png', context: 'public/icons', to: 'icons' },
          { from: 'public/_locales', to: '_locales' },
          { from: 'rules.json' },
          { from: 'LICENSE' },
          { from: 'licenses', to: 'licenses' },
          { from: 'THIRD_PARTY_NOTICES.md' },
          { from: 'models', to: 'models' },
          ...ortAssets,
        ],
      }),
      new HtmlWebpackPlugin({ filename: 'popup.html', template: './src/ui/popup/popup.html', chunks: ['popup'] }),
      new HtmlWebpackPlugin({ filename: 'options.html', template: './src/ui/options/options.html', chunks: ['options'] }),
      new HtmlWebpackPlugin({ filename: 'neural-frame.html', template: './src/frame/neural-frame.html', chunks: ['neural-frame'] }),
      new HtmlWebpackPlugin({ filename: 'onboarding.html', template: './src/ui/onboarding/onboarding.html', chunks: ['onboarding'] }),
      new MiniCssExtractPlugin({ filename: '[name].css' }),
      new ExtensionManifestPlugin({ config: { base: manifest }, pkgJsonProps: ['version'] }),
      new WebExtensionPlugin({ background: { classicLoader: false }, weakRuntimeCheck: true }),
    ].filter(Boolean),
    devtool: isDevelopment ? 'inline-source-map' : false,
    watch: isDevelopment,
  };
};