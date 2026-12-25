const { buildSync } = require('esbuild')
const { readFileSync, writeFileSync, mkdirSync } = require('node:fs')
const read = file => readFileSync(file,'utf8')
const compile = includeHistory => buildSync({
  // Keep the separate preview independent from the host project's TypeScript settings.
  tsconfigRaw: {},
  entryPoints: ['src/main.js'], bundle: true, minify: true, write: false,
  define: { WITH_HISTORY: String(includeHistory) },
  format: 'iife', target: 'es2020', nodePaths: (process.env.NODE_PATH || '').split(':').filter(Boolean)
}).outputFiles[0].text
const base = read('src/index.html')
  .replace('</head>', () => '<!-- '+read('THIRD-PARTY.txt')+'\n -->\n</head>')
  .replace('/* STYLES */', () => read('src/studio.css'))
const {sheets} = JSON.parse(read('assets/kling/index.json'))
const embed = Object.values(sheets).flatMap(look => Object.values(look)).map(({file}) => {
  const data = readFileSync('assets/kling/' + file).toString('base64')
  return '<script type="application/octet-stream" id="asset-' + file + '">' + data + '</script>'
}).join('\n')
const bundle=compile(true)
function build(filename, assets, template=base, code=bundle) {
  const html = template.replace('<script>/* APP */', () => assets + '\n<script>' + code)
  writeFileSync(filename, html)
  console.log(filename, Buffer.byteLength(html), 'bytes')
}
mkdirSync('out',{recursive:true})
build('index.html','')
build('out/Astra-Studio.html',embed)
// The extra small file also works when no reference artwork is available.
const solo = base.replace('<body>', '<body data-solo>')
  .replace(/<p>左边使用 Kling.*?<\/p>/,'<p>单人版仅包含 Astra 角色。服装、表情和动作均在本机生成。换装时会保留当前播放进度。</p>')
  .replace('双侧同步换装','实时换装')
build('out/Astra-Solo.html','',solo,compile(false))
