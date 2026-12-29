// Puts everything in src/ into one file, Cardbench.html, that opens with a double click.
const fs = require('fs'), path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
let html = read('index.html').replace(" 'self' file:", '').replace(" 'self' file:", '');
html = html.replace('<link rel="stylesheet" href="app.css">', () => `<style>\n${read('app.css')}</style>`)
  .replace(/<script src="([\w.-]+)"><\/script>/g, (m, f) => `<script>\n${read(f).replace(/<\/script/gi, '<\\/script')}</script>`);
// --print: give the result without saving it, so that it can be compared.
if (process.argv.includes('--print')) return process.stdout.write(html);
fs.writeFileSync(path.join(__dirname, 'Cardbench.html'), html);
console.log(`Cardbench.html, ${Math.round(html.length / 1024)} KB`);
