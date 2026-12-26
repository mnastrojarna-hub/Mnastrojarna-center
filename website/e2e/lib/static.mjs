import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const R=path.resolve(process.argv[2]);const T={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.wasm':'application/wasm','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2','.ttf':'font/ttf','.txt':'text/plain; charset=utf-8','.pdf':'application/pdf'};
http.createServer((q,s)=>{let u=decodeURIComponent(new URL(q.url,'http://x').pathname);if(u==='/s'){s.writeHead(302,{location:'/cad/?kod'});return s.end()}
let f=path.join(R,u);if(!f.startsWith(R)){s.writeHead(403);return s.end()}
try{if(fs.statSync(f).isDirectory())f=path.join(f,'index.html')}catch{if(fs.existsSync(f+'.html'))f+='.html'}
fs.readFile(f,(e,b)=>{if(e){s.writeHead(404);return s.end('404')}s.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream'});s.end(b)})}).listen(+process.argv[3],'127.0.0.1');
