// Keep the original storage format and first attempts, including failed ones.
export function readProgress(data,course){
 const ids=new Set(course.map(l=>l.id));
 const stages=new Set(course.map(l=>String(l.stage)));
 const {index=0,first={},complete={},theory={},preview={},midi}=data;
 if(!Number.isInteger(index)||index<0||index>=course.length)throw Error('Invalid lesson');
 function checked(map,allowed,valid){
  if(!map||typeof map!=='object'||Array.isArray(map))throw Error('Invalid progress');
  for(const [key,value] of Object.entries(map)){
   if(!allowed.has(key)||!valid(value))throw Error('Invalid progress entry');
  }
  return {...map};
 }
 const attempt=a=>a&&Number.isInteger(a.pitch)&&a.pitch>=0&&a.pitch<=100&&['wait','real'].includes(a.mode);
 const flag=v=>typeof v==='boolean';
 const passed=checked(complete,ids,attempt);
 for(const [id,a] of Object.entries(passed)){
  if(a.pitch<80)delete passed[id];
 }
 // Earlier versions overwrote passing scores with weaker retries.
 const original=checked(first,ids,attempt);
 for(const [id,a] of Object.entries(original)){
  if(a.pitch>=80&&!passed[id])passed[id]=a;
 }
 return {index,complete:passed,first:original,theory:checked(theory,stages,flag),
         preview:checked(preview,ids,flag),midi:typeof midi==='string'?midi:undefined};
}
