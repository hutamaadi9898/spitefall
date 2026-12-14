import {readdir,readFile} from 'node:fs/promises';
import ts from 'typescript';
let count=0;
async function walk(folder){
  for(const entry of await readdir(folder,{withFileTypes:true})){
    const file=folder+'/'+entry.name;
    if(entry.isDirectory()){await walk(file);continue}
    if(!entry.name.endsWith('.ts'))continue;
    const s=await readFile(file,'utf8');
    const tree=ts.createSourceFile(file,s,ts.ScriptTarget.Latest,true);
    const seen=new Set();
    function visit(node){
      for(const range of [...(ts.getLeadingCommentRanges(s,node.getFullStart())??[]),...(ts.getTrailingCommentRanges(s,node.end)??[])]){
        if(seen.has(range.pos))continue;
        seen.add(range.pos);count++;
        console.error(file+':'+(tree.getLineAndCharacterOfPosition(range.pos).line+1)+': inline source comment')
      }
      node.forEachChild(visit)
    }
    visit(tree)
  }
}
await walk('src');
if(count)process.exitCode=1;else console.log('Source comment gate passed');
