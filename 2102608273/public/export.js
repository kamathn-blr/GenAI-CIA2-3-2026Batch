const enc=s=>new TextEncoder().encode(s)
function zip(files){
 let parts=[],directory=[],offset=0,size=0
 function header(n,fields){
 const a=new Uint8Array(n),v=new DataView(a.buffer)
 for(let [p,x,b] of fields)b?v.setUint32(p,x,true):v.setUint16(p,x,true)
 return a
 }
 for(let [name,body] of Object.entries(files)){
 let bytes=enc(body),file=enc(name),n=bytes.length,m=file.length,crc=-1
 for(let byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=crc>>>1^(crc&1?0xedb88320:0)}
 const common=[[4,20],[12,33],[14,~crc,1],[18,n,1],[22,n,1],[26,m]]
 parts.push(header(30,[[0,0x04034b50,1],...common]),file,bytes)
 directory.push(header(46,[[0,0x02014b50,1],[4,20],...common.map(([p,x,b])=>[p+2,x,b]),[42,offset,1]]),file)
 offset+=30+m+n;size+=46+m
 }
 return new Blob([...parts,...directory,header(22,[[0,0x06054b50,1],[8,directory.length/2],[10,directory.length/2],[12,size,1],[16,offset,1]])])
}
function excel(matrix){
 const ns='http://schemas.openxmlformats.org/',rel=ns+'officeDocument/2006/relationships',sheet=ns+'spreadsheetml/2006/main'
 const link=(type,target)=>'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+type+'" Target="'+target+'"/></Relationships>'
 const cell=v=>typeof v==='number'?'<c><v>'+v+'</v></c>':typeof v==='boolean'?'<c t="b"><v>'+Number(v)+'</v></c>':'<c t="inlineStr"><is><t xml:space="preserve">'+String(v).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')+'</t></is></c>'
 return zip({
 '[Content_Types].xml':'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
 '_rels/.rels':link('officeDocument','xl/workbook.xml'),
 'xl/workbook.xml':'<workbook xmlns="'+sheet+'" xmlns:r="'+rel+'"><sheets><sheet name="Data" sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':link('worksheet','worksheets/sheet1.xml'),
 'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+sheet+'"><sheetData>'+matrix.map(row=>'<row>'+row.map(cell).join('')+'</row>').join('')+'</sheetData></worksheet>'
 })
}
export function file(table,rows,fmt){
 const keys=Object.keys(rows[0]),matrix=[keys,...rows.map(r=>Object.values(r))]
 if(fmt==='xlsx')return excel(matrix)
 if(fmt==='json')return new Blob([JSON.stringify(rows,null,2)])
 if(fmt==='csv')return new Blob(['\ufeff',matrix.map(r=>r.map(v=>'"'+(typeof v==='string'&&/^\s*[=+@-]/.test(v)?"'":"")+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n')])
 const literal=v=>typeof v==='string'?"'"+v.replaceAll("'","''")+"'":String(v)
 return new Blob(['SET standard_conforming_strings = on;\n',rows.map(r=>'INSERT INTO "'+table+'" ("'+keys.join('","')+'") VALUES ('+Object.values(r).map(literal).join(', ')+');').join('\n')])
}
