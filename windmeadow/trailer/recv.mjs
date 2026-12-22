import http from 'node:http';import{writeFile}from'node:fs/promises';const D=import.meta.dirname;
http.createServer(async(q,s)=>{s.setHeader('Access-Control-Allow-Origin','http://localhost:5190');s.setHeader('Access-Control-Allow-Headers','*');
if(q.method==='POST'&&/^\/(f|p)\/[\w-]+\.(jpg|png|json)$/.test(q.url)&&q.headers.origin==='http://localhost:5190'){const b=[];for await(const c of q)b.push(c);await writeFile(D+q.url,Buffer.concat(b));s.end('ok')}else s.end()}).listen(5197,'127.0.0.1',()=>console.log('up'));
