// Only called after a fresh server-side access decision. JSON preserves nulls
// and avoids formula interpretation in spreadsheet applications.
export function downloadReport(data){
  const filename=data.version==='history-24-v1'?'haiedu-history.json':'haiedu-analytics.json';
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'});
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);
  link.download=filename;
  link.hidden=true;
  document.body.append(link);
  try{link.click();}
  finally{
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
}
