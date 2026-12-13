/* Offline CSV and minimal OOXML workbook writer. No third-party runtime dependency. */
const DemoExport=(()=>{
"use strict";
const enc=new TextEncoder(),bytes=s=>enc.encode(s),safe=s=>String(s??"").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,"");
const xml=s=>safe(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
function csv(rows){return "\ufeff"+rows.map(r=>r.map(v=>{let s=safe(v);if(typeof v!=="number"&&/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}).join(",")).join("\r\n");}
function crc(b){let c=0xffffffff;for(const x of b){c^=x;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function zip(files){
 const chunks=[],central=[];let offset=0,centralSize=0,count=0;
 const u=(n,fields)=>{const b=new Uint8Array(n),d=new DataView(b.buffer);for(const [p,v,len] of fields)len===2?d.setUint16(p,v,true):d.setUint32(p,v,true);return b;};
 for(const [path,content] of Object.entries(files)){
  const name=bytes(path),data=bytes(content),sum=crc(data);
  const local=u(30,[[0,0x04034b50,4],[4,20,2],[6,0x800,2],[12,33,2],[14,sum,4],[18,data.length,4],[22,data.length,4],[26,name.length,2]]);
  const center=u(46,[[0,0x02014b50,4],[4,20,2],[6,20,2],[8,0x800,2],[14,33,2],[16,sum,4],[20,data.length,4],[24,data.length,4],[28,name.length,2],[42,offset,4]]);
  chunks.push(local,name,data);central.push(center,name);offset+=local.length+name.length+data.length;centralSize+=center.length+name.length;count++;
 }
 const end=u(22,[[0,0x06054b50,4],[8,count,2],[10,count,2],[12,centralSize,4],[16,offset,4]]);
 const result=new Uint8Array(offset+centralSize+end.length);let at=0;for(const b of [...chunks,...central,end]){result.set(b,at);at+=b.length;}return result;
}
function column(n){let s="";for(n++;n>0;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;}
function xlsx(rows){
 const pre='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
 const cells=rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>{const addr=column(j)+(i+1);return v===null||v===undefined?'':typeof v==="number"&&Number.isFinite(v)?'<c r="'+addr+'"><v>'+v+'</v></c>':'<c r="'+addr+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';}).join("")+'</row>').join("");
 return zip({
 "[Content_Types].xml":pre+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
 "_rels/.rels":pre+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
 "xl/workbook.xml":pre+'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Demo" sheetId="1" r:id="rId1"/></sheets></workbook>',
 "xl/_rels/workbook.xml.rels":pre+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
 "xl/worksheets/sheet1.xml":pre+'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+cells+'</sheetData></worksheet>'
 });
}
function download(name,rows,format){if(!["csv","xlsx"].includes(format))throw Error("Unsupported format.");const b=new Blob([format==="csv"?csv(rows):xlsx(rows)],{type:format==="csv"?"text/csv;charset=utf-8":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});const u=URL.createObjectURL(b),a=document.createElement("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
return {csv,xlsx,download};
})();