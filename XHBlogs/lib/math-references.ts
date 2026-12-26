type Node={type:string;value?:string;url?:string;children?:Node[];data?:{hProperties?:Record<string,unknown>;hChildren?:Node[];[key:string]:unknown}};
type Equation={number:string;anchor:string};
// Resolve a document at a time, after Markdown parsing so code remains literal.
export default function mathReferences(){return (root:Node)=>{
 const references=new Map<string,Equation>();let number=0;
 function walk(node:Node,visit:(node:Node)=>void){visit(node);node.children?.forEach(child=>walk(child,visit));}
 function setMath(node:Node,value:string){node.value=value;node.data?.hChildren?.forEach(child=>walk(child,part=>{if(part.type==='text')part.value=value;}));}
 walk(root,node=>{
  if(!['math','inlineMath'].includes(node.type)||!node.value)return;
  const labels=[...node.value.matchAll(/\\label\{([^{}]+)\}/g)];if(!labels.length)return;
  number++;
  const tag=node.value.match(/\\tag\*?\{([^{}]+)\}/)?.[1]||String(number),anchor=`equation-${number}`;
  for(const label of labels)if(!references.has(label[1]))references.set(label[1],{number:tag,anchor});
  let value=node.value.replace(/\\label\{([^{}]+)\}/g,'');
  if(node.type==='math'&&!/\\tag\*?\{/.test(value))value+=`\\tag{${tag}}`;
  node.data={...node.data,referenceAnchor:anchor};
  setMath(node,value);
 });
 walk(root,node=>{
  if(['math','inlineMath'].includes(node.type)&&node.value)setMath(node,node.value.replace(/\\(eqref|ref)\{([^{}]+)\}/g,(_match,kind:string,label:string)=>{const value=references.get(label)?.number||'??';return kind==='eqref'?`(${value})`:value;}));
  if(!node.children||['code','inlineCode','math','inlineMath','link','html'].includes(node.type))return;
  node.children=node.children.flatMap(child=>{
   if(child.data?.referenceAnchor)return [{type:'html',value:`<span id="${child.data.referenceAnchor}"></span>`},child];
   if(child.type!=='text'||!child.value)return [child];
   const parts:Node[]=[];let position=0;
   for(const match of child.value.matchAll(/\\(eqref|ref)\{([^{}]+)\}/g)){
    const index=match.index!;if(index>position)parts.push({type:'text',value:child.value.slice(position,index)});
    const equation=references.get(match[2]),text=equation?(match[1]==='eqref'?`(${equation.number})`:equation.number):'??';
    parts.push(equation?{type:'link',url:`#user-content-${equation.anchor}`,children:[{type:'text',value:text}]}:{type:'text',value:text});position=index+match[0].length;
   }
   if(position===0)return [child];if(position<child.value.length)parts.push({type:'text',value:child.value.slice(position)});return parts;
  });
 });
};}
