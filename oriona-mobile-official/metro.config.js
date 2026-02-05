// Learn more https://docs.expo.io/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Add support for three.js examples
config.resolver.sourceExts.push('js', 'jsx', 'ts', 'tsx', 'json', 'mjs');

// Enable node_modules resolution for three.js examples
config.resolver.nodeModulesPaths = [
  ...(config.resolver.nodeModulesPaths || []),
];

module.exports = config;
