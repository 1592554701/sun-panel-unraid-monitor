const fs=require('fs')
require('esbuild').buildSync({entryPoints:['app.js'],bundle:true,format:'esm',outfile:'dist/main.js',minify:true})
// No locale files. Disable the SDK's optional translation download.
const path='dist/main.js',js=fs.readFileSync(path,'utf8').replace(/await fetch\(\w+\)/g,'({ok:false})')
if(/fetch\(|localStorage|XMLHttpRequest|window\.setInterval|window\.setTimeout/.test(js)) throw Error('Forbidden API')
fs.writeFileSync(path,'/*!\n'+fs.readFileSync('THIRD_PARTY.txt','utf8')+'\n*/\n'+js)
