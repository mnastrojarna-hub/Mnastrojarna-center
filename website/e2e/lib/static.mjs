import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const R=path.resolve(process.argv[2]);const T={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.wasm':'application/wasm','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2','.ttf':'font/ttf','.txt':'text/plain; charset=utf-8','.pdf':'application/pdf'};
// zabalené jádro (.wasm.br) posílá stejně jako hosting: hlavička podle .htaccess
// přesměrování starých adres a /s z .htaccess sestavení (na ostrém webu je dělá Apache)
const H=path.join(R,'.htaccess');const V=(fs.existsSync(H)?fs.readFileSync(H,'utf8').split('\n'):[]).map((l,i,a)=>/^\s*RewriteCond/.test(a[i-1]||'')?null:/^\s*RewriteRule\s+(\S+)\s+(\/\S*)\s+\[R=30\d,L(,NC)?\]/.exec(l)).filter(Boolean).map((m)=>[new RegExp(m[1],m[3]?'i':''),m[2]]);
http.createServer((q,s)=>{let u=decodeURIComponent(new URL(q.url,'http://x').pathname);for(const[r,to]of V){const m=r.exec(u.slice(1));if(m){s.writeHead(301,{location:to.replace(/\$(\d)/g,(_,n)=>m[+n]||'')});return s.end()}}
let f=path.join(R,u);if(!f.startsWith(R)){s.writeHead(403);return s.end()}
try{if(fs.statSync(f).isDirectory())f=path.join(f,'index.html')}catch{if(fs.existsSync(f+'.html'))f+='.html'}
fs.readFile(f,(e,b)=>{if(e){s.writeHead(404);return s.end('404')}s.writeHead(200,f.endsWith('.wasm.br')?{'content-type':'application/wasm','content-encoding':'br'}:{'content-type':T[path.extname(f)]||'application/octet-stream'});s.end(b)})}).listen(+process.argv[3],'127.0.0.1');
