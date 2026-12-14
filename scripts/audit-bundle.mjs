import {readdir,readFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
let gzip=0,raw=0,count=0;
async function walk(dir){
  for(const item of await readdir(dir,{withFileTypes:true})){
    const p=dir+'/'+item.name;
    if(item.isDirectory()){await walk(p);continue}
    const bytes=await readFile(p);
    count++;raw+=bytes.length;gzip+=gzipSync(bytes,{level:9}).length;
  }
}
await walk('dist');
const max=2621440;
console.log(JSON.stringify({files:count,raw,gzip,budget:max},null,2));
if(gzip>max)process.exitCode=1;
