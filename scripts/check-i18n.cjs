const fs=require('fs'), path=require('path');
const en=fs.readFileSync('src/i18n/en.ts','utf8');
const keys=new Set([...en.matchAll(/'([a-zA-Z0-9_.]+)':/g)].map(m=>m[1]));
const files=[];
function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name); if(e.isDirectory()) walk(p); else if(/\.(ts|tsx)$/.test(e.name)&&!e.name.endsWith('.test.ts')) files.push(p);}}
walk('src');
const used=new Set();
for(const f of files){const text=fs.readFileSync(f,'utf8'); for(const m of text.matchAll(/\bt\(['"]([a-zA-Z0-9_.]+)['"]/g)) used.add(m[1]);}
const missing=[...used].filter(k=>!keys.has(k));
console.log('dictionary keys',keys.size,'literal uses',used.size);
console.log('missing',missing);
const zh=fs.readFileSync('src/i18n/zh.ts','utf8');
const zhKeys=new Set([...zh.matchAll(/'([a-zA-Z0-9_.]+)':/g)].map(m=>m[1]));
console.log('zh missing',[...keys].filter(k=>!zhKeys.has(k)));
console.log('zh extra',[...zhKeys].filter(k=>!keys.has(k)));
