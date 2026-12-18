export function balance(total:string,paid:string){
 function cents(input:string){
  const m=/^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(input.trim());
  return m?Number(m[1])*100+Number((m[2]||'').padEnd(2,'0')):NaN;
 }
 const n=cents(total)-cents(paid);
 return n>=0?(n/100).toFixed(2):null;
}
export type Suggestion={base:string;from:number;to:number;text:string};
export function applySuggestion(current:string,p:Suggestion){
 if(current!==p.base||p.from<0||p.to>current.length||p.from>=p.to)throw Error('原文已变，请重新选择');
 return current.slice(0,p.from)+p.text+current.slice(p.to);
}
export function reviewIssues(text:string,sender:string,recipient:string,amount:string,term:string){
 return [[sender,'委托人'],[recipient,'收函人'],[amount,'金额'],[term,'期限']].filter(([v])=>!v||!text.includes(v)).map(([,k])=>k);
}
