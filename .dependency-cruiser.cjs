// 依赖方向门禁：core 纯领域（可依赖 zod、boardgame.io、ai/ 仅可依赖 core），state 可依赖 core，ui 可依赖 ui/core/state/npm。
module.exports = {
  forbidden: [
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
    {
      name: 'core-is-pure',
      comment:
        'core 只能依赖 core（npm 仅允许 zod、boardgame.io 回合引擎，以及经 core/adapters 接入的 seedrandom / tracery-grammar）',
      severity: 'error',
      from: { path: '^src/core/' },
      to: {
        pathNot: [
          '^src/core/',
          'node_modules/zod/',
          'node_modules/boardgame.io/',
          'node_modules/seedrandom/',
          'node_modules/tracery-grammar/',
        ],
      },
    },
    {
      name: 'state-layer',
      comment: 'state 只能依赖 state 与 core',
      severity: 'error',
      from: { path: '^src/state/' },
      to: { pathNot: ['^src/(state|core)/'] },
    },
    {
      name: 'ui-layer',
      comment: 'ui 只能依赖 ui、core、state 与 npm 库',
      severity: 'error',
      from: { path: '^src/ui/' },
      to: { pathNot: ['^src/(ui|core|state)/', '^node_modules/'] },
    },
    {
      name: 'known-layers',
      comment: 'src 下只允许 core/state/ui 与入口文件',
      severity: 'error',
      from: { path: '^src/' },
      to: { path: '^src/', pathNot: ['^src/(core|state|ui|ai)/', '^src/(App\\.tsx|main\\.tsx)$'] },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    exclude: { path: '(^|/)(dist|coverage|test-results|playwright-report|\\.cache)/' },
  },
};
