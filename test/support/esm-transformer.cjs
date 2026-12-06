const babelJest = require('babel-jest').default;

const importMetaToCommonJs = ({ template }) => ({
  visitor: {
    MetaProperty(path) {
      const { meta, property } = path.node;
      if (meta.name !== 'import' || property.name !== 'meta') return;
      path.replaceWith(
        template.expression
          .ast`({ url: module.require('node:url').pathToFileURL(__filename).href, filename: __filename, dirname: __dirname })`,
      );
    },
  },
});

module.exports = babelJest.createTransformer({
  babelrc: false,
  configFile: false,
  plugins: [
    require.resolve('@babel/plugin-transform-dynamic-import'),
    require.resolve('@babel/plugin-transform-modules-commonjs'),
    importMetaToCommonJs,
  ],
});
