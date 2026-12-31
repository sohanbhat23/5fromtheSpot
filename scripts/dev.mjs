// Local Sites preview adapter for the same generated Worker.
import http from 'node:http';
import worker from '../dist/server/index.js';
const port=Number(process.argv.includes('--port')?process.argv[process.argv.indexOf('--port')+1]:process.env.PORT||4173);
http.createServer(async(req,res)=>{try{const response=await worker.fetch(new Request('http://localhost:'+port+req.url,{method:req.method}));res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()))}catch(err){res.writeHead(500);res.end('Preview error')}}).listen(port,'0.0.0.0',()=>console.log('Worker preview '+port));
