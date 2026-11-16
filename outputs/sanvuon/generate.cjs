
const fs=require('fs'),path=require('path'); const out=path.dirname(__filename);
const S=.025,OX=150,OY=150,W=18000,H=45000;
const layerNames=['RANH GIỚI ĐẤT','CỔNG VÀ ĐƯỜNG ĐI','NỀN BÊ TÔNG / LÁT GẠCH','NHÀ CONTAINER / CÔNG TRÌNH','SÂN VƯỜN / THẢM CỎ','BÀN GHẾ / KHU VỰC CAFE','CÂY XANH','KÍCH THƯỚC KỸ THUẬT','CHÚ THÍCH / THỐNG KÊ'];
const items=[]; function add(id,name,x,y,w,h,layer,status,note=''){items.push({id,name,x,y,w,h,layer,status,note,area:w*h/1e6});}
add('HT01','WC',0,0,3000,3000,4,'Hiện hữu','Vị trí theo xác nhận; chưa đo đạc tại hiện trường');
add('HT02','KHO',3000,0,6000,3000,4,'Hiện hữu','Vị trí theo xác nhận; chưa thể hiện cửa hiện trạng');
add('NB01','NỀN NHÀ BẠT',9000,0,9000,6000,3,'Đã chốt vị trí/kích thước','Đề xuất nền; bên trong dự kiến bar và tiếp khách, chưa chia công năng');
add('SC01','SÂN TRƯỚC WC/KHO',0,3000,9000,3000,3,'Đề xuất','Nền tiếp cận; chưa chốt vật liệu');
add('SC02','SÂN KẾT NỐI',0,6000,18000,2000,3,'Đề xuất','Nối đường giữa tới nhà bạt và sân WC/kho');
add('D01','ĐƯỜNG CHÍNH',7750,8000,2500,32000,2,'Rộng/tim đã chốt; chiều dài đề xuất','Không đặt bồn cây giữa đường');
add('D02','LỐI VÀO',6500,40000,5000,5000,2,'Đề xuất','Cổng rộng 5000; đường phía trong rộng 2500');
add('P01','BÃI XE TRÁI',0,40000,6500,5000,3,'Đề xuất','Dải đỗ xe; chưa xác nhận loại xe, số chỗ và cách tiếp cận từ đường ngoài');
add('P02','BÃI XE PHẢI',11500,40000,6500,5000,3,'Đề xuất','Chưa chia ô đỗ');
[[9000,6000],[17000,6000],[25000,8000],[34000,6000]].forEach(([y,h],i)=>add('N0'+(i+1),'NỀN DỰ PHÒNG '+(i+1),750,y,6000,h,3,'Đề xuất','Chưa chốt công năng/vật liệu; lùi ranh trái 750; cách đường chính 1000'));
[14000,22000,30000].forEach((y,i)=>add('N0'+(i+5),'NỀN DỰ PHÒNG '+(i+5),11250,y,6000,3000,3,'Đề xuất','Chưa bố trí container; nền 6000x3000 không phải kích thước móng; lùi ranh phải 750'));
[11500,19500,28500,36500].forEach((y,i)=>add('L0'+(i+1),'LỐI NHÁNH '+(i+1),6750,y,1000,1000,2,'Đề xuất','Lối tiếp cận nền trái'));
[15000,23000,31000].forEach((y,i)=>add('L0'+(i+5),'LỐI NHÁNH '+(i+5),10250,y,1000,1000,2,'Đề xuất','Lối tiếp cận nền phải'));
// Partition the remaining ground, merge identical runs; no decorative overlap.
const hard=[...items],xs=[...new Set([0,W,...hard.flatMap(a=>[a.x,a.x+a.w])])].sort((a,b)=>a-b),ys=[...new Set([0,H,...hard.flatMap(a=>[a.y,a.y+a.h])])].sort((a,b)=>a-b);
let green=[];
for(let j=0;j<ys.length-1;j++){let start=null;for(let i=0;i<xs.length;i++){const free=i<xs.length-1&&!hard.some(a=>(xs[i]+xs[i+1])/2>a.x&&(xs[i]+xs[i+1])/2<a.x+a.w&&(ys[j]+ys[j+1])/2>a.y&&(ys[j]+ys[j+1])/2<a.y+a.h);if(free&&start===null)start=xs[i];if(!free&&start!==null){let old=green.find(a=>a.x===start&&a.w===xs[i]-start&&a.y+a.h===ys[j]);if(old)old.h+=ys[j+1]-ys[j];else green.push({x:start,y:ys[j],w:xs[i]-start,h:ys[j+1]-ys[j]});start=null;}}}
green.forEach((a,i)=>add('CX'+String(i+1).padStart(2,'0'),'ĐẤT MỀM / CÂY XANH',a.x,a.y,a.w,a.h,5,'Đề xuất','Chưa cố định loại cây, không chỉ định đào hố hoặc trồng cây tại đây'));
const errors=[];for(const a of items){if(a.x<0||a.y<0||a.x+a.w>W||a.y+a.h>H)errors.push('outside '+a.id);for(const b of items){if(a.id<b.id&&Math.min(a.x+a.w,b.x+b.w)>Math.max(a.x,b.x)&&Math.min(a.y+a.h,b.y+b.h)>Math.max(a.y,b.y))errors.push('overlap '+a.id+' '+b.id);}}
if(Math.abs(items.reduce((s,a)=>s+a.area,0)-810)>1e-7)errors.push('area'); if(errors.length)throw Error(errors.join(';'));
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
const fmt=n=>n.toLocaleString('de-DE'),scene=[];let serial=0,parts,dimensionChecks=[];
function vertex(id,val,x,y,w,h,layer,style,meta){let c='<mxCell id="'+id+'" value="'+esc(val.replace(/\n/g,'<br>'))+'" style="html=1;whiteSpace=wrap;fontFamily=Arial;fontSize=11;fontColor=#111111;rounded=0;shadow=0;'+style+'" vertex="1" parent="L'+layer+'"><mxGeometry x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" as="geometry"/></mxCell>';if(meta)c='<UserObject id="'+id+'" label="'+esc(val.replace(/\n/g,'<br>'))+'" x_mm="'+meta.x+'" y_mm="'+meta.y+'" width_mm="'+meta.w+'" depth_mm="'+meta.h+'" area_m2="'+meta.area+'" status="'+esc(meta.status)+'" note="'+esc(meta.note)+'">'+c.replace(' id="'+id+'"','').replace(/ value="[^"]*"/,'')+'</UserObject>';parts.push(c);}
function text(t,x,y,w,h,size=11,align='center',color='#111111',rot=0,layer=9){vertex('t'+(++serial),t,x,y,w,h,layer,'text;fillColor=none;strokeColor=none;fontSize='+size+';align='+align+';verticalAlign=middle;rotation='+rot+';fontColor='+color+';');scene.push({type:'text',t,x,y,w,h,size,align,color,rot});}
function line(x1,y1,x2,y2,layer=8,arrow=false,dash=false,width=0.7,color='#444444'){
const id='e'+(++serial);parts.push('<mxCell id="'+id+'" edge="1" parent="L'+layer+'" style="html=1;startArrow='+(arrow?'open':'none')+';endArrow='+(arrow?'open':'none')+';startSize=5;endSize=5;strokeWidth='+width+';strokeColor='+color+';dashed='+(dash?1:0)+';"><mxGeometry relative="1" as="geometry"><mxPoint x="'+x1+'" y="'+y1+'" as="sourcePoint"/><mxPoint x="'+x2+'" y="'+y2+'" as="targetPoint"/></mxGeometry></mxCell>');scene.push({type:'line',x1,y1,x2,y2,arrow,dash,width,color});}
function rect(x,y,w,h,fill,stroke='#333333',width=.8,dash=false,layer=3,id='r'+(++serial),meta=null){vertex(id,'',x,y,w,h,layer,'fillColor='+fill+';strokeColor='+stroke+';strokeWidth='+width+';dashed='+(dash?1:0)+';',meta);scene.push({type:'rect',x,y,w,h,fill,stroke,width,dash});}
const px=x=>OX+x*S,py=y=>OY+y*S;
function dh(x1,x2,y,base,label=null){line(px(x1),py(base),px(x1),y+4);line(px(x2),py(base),px(x2),y+4);line(px(x1),y,px(x2),y,8,true);text(label||fmt(x2-x1),(px(x1)+px(x2))/2-39,y-16,78,14,10,'center','#333333',0,8);dimensionChecks.push({axis:'X',start:x1,end:x2,measured:x2-x1});}
function dv(y1,y2,x,base){line(px(base),py(y1),x-4,py(y1));line(px(base),py(y2),x-4,py(y2));line(x,py(y1),x,py(y2),8,true);text(fmt(y2-y1),x-30,(py(y1)+py(y2))/2-8,60,16,10,'center','#333333',270,8);dimensionChecks.push({axis:'Y',start:y1,end:y2,measured:y2-y1});}
function draw(minimal){
parts=[];scene.length=0;serial=0;
parts.push('<mxCell id="0"/>');layerNames.forEach((n,i)=>parts.push('<mxCell id="L'+(i+1)+'" value="LAYER '+String(i+1).padStart(2,'0')+' — '+esc(n)+'" parent="0"/>'));
for(const a of items.filter(a=>a.layer===5)){if(!minimal)rect(px(a.x),py(a.y),a.w*S,a.h*S,'#edf4e5','none',0,false,5,a.id,a);}
for(const a of hard){const fill=a.layer===4?'#d6d6d6':a.layer===2?'#eeeeee':a.id==='NB01'?'#f3f0e5':'#e0e0e0';rect(px(a.x),py(a.y),a.w*S,a.h*S,minimal?'#ffffff':fill,a.layer===4?'#111111':'#666666',a.layer===4?1.5:.8,a.status==='Đề xuất',a.layer,a.id,a);
if(!a.id.startsWith('L')){let label=a.id+'\n'+a.name+(a.id.startsWith('N0')?'':'\n'+fmt(a.w)+' × '+fmt(a.h)); if(a.id==='D01')text('D01 · ĐƯỜNG CHÍNH 2.500',px(9000)-120,py(22000)-9,240,18,11,'center','#333333',270,2);else if(a.id==='D02')text('LỐI VÀO\n5.000 × 5.000',px(a.x),py(a.y)+30,a.w*S,55,11,'center','#333333',0,2);else text(label,px(a.x)+2,py(a.y)+4,a.w*S-4,a.h*S-(a.id.startsWith('N0')?32:8),a.id==='HT01'?9:11,'center','#111111',0,a.layer);}}
line(px(0),py(0),px(W),py(0),1,false,false,2,'#111111');line(px(0),py(0),px(0),py(H),1,false,false,2,'#111111');line(px(W),py(0),px(W),py(H),1,false,false,2,'#111111');line(px(0),py(H),px(6500),py(H),1,false,false,2,'#111111');line(px(11500),py(H),px(W),py(H),1,false,false,2,'#111111');
line(px(9000),py(6000),px(9000),py(H),2,false,true,.6,'#777777');
line(px(6500),py(H),px(11500),py(H),2,false,true,1,'#555555');
text('CỔNG CHÍNH · TÂM X = 9.000',px(6500)-60,py(H)+8,245,18,11);
dh(0,18000,85,0);dh(0,3000,120,0);dh(3000,9000,120,0);dh(9000,18000,120,0);
dv(0,45000,65,0);dv(0,3000,108,0);dv(3000,6000,108,0);dv(6000,8000,108,0);dv(8000,40000,108,0);dv(40000,45000,108,0);
dv(0,6000,638,18000);dv(6000,40000,638,18000);dv(40000,45000,638,18000);
dh(0,6500,1320,H);dh(6500,11500,1320,H);dh(11500,18000,1320,H);dh(0,18000,1355,H);
dh(7750,10250,py(10000),10000);dh(0,750,py(16000),16000,'750');dh(6750,7750,py(16000),16000,'1.000');dh(10250,11250,py(18000),18000,'1.000');dh(17250,18000,py(18000),18000,'750');
for(const a of hard.filter(a=>a.id.startsWith('N0'))){dh(a.x,a.x+a.w,py(a.y+a.h)-10,a.y+a.h);dv(a.y,a.y+a.h,px(a.x)+10,a.x);}
text('MẶT BẰNG THIẾT KẾ SÂN VƯỜN CAFE',80,20,1100,32,23,'left');text(minimal?'BẢN KÍCH THƯỚC · NỀN VÀ VỊ TRÍ BỐ TRÍ':'PHƯƠNG ÁN NỀN VÀ VỊ TRÍ BỐ TRÍ',80,53,1100,23,13,'left');
const tx=710,tw=490;let yy=150;
function note(t,h=65,size=12){text(t,tx+14,yy,tw-28,h,size,'left');yy+=h+10;}
rect(tx,135,tw,500,'#ffffff','#777777',.8,false,9);
note('CƠ SỞ BỐ TRÍ',25,17);
note('ĐÃ XÁC NHẬN: Đất 18 × 45 m; cổng 5 m;\nđường chính 2,5 m, tim X = 9 m.',48);
note('HIỆN HỮU: WC 3 × 3 m + kho 6 × 3 m,\nsát ranh trái/cuối đất; chưa khảo sát cửa, cột, cao độ.',52);
note('NHÀ BẠT: vị trí/kích thước 9 × 6 m đã chốt;\nnền là đề xuất. Chưa chia quầy bar và khu tiếp khách.',52);
note('N01–N07: nền dự phòng, chưa chốt công năng.\nKhông chỉ định container, móng, đồ nội thất hoặc cây.',52);
note('BÃI XE: dải phía trước sâu 5 m là đề xuất.\nChưa chốt số ô đỗ, lối xe vào hoặc đường ngoài đất.',52);
note('Nét liền đậm: hiện hữu / ranh đất.\nNét đứt: nền và lối nhánh đề xuất.\nXanh nhạt: đất mềm dự kiến; chưa bố trí cây.',67);
yy=660;rect(tx,650,tw,310,'#ffffff','#777777',.8,false,9);
note('THỐNG KÊ DIỆN TÍCH — KHÔNG CỘNG TRÙNG',26,15);
const cats=[['WC + kho hiện hữu',27],['Nền nhà bạt',54],['Sân tiếp cận và kết nối',63],['Đường chính + lối vào + nhánh',112],['Hai dải bãi xe',65],['Nền dự phòng N01–N07',210],['Đất mềm / cây xanh dự kiến',179],['TỔNG DIỆN TÍCH',810]];
for(const [name,area] of cats){text(name,tx+14,yy,tw-110,23,12,'left');text(area+' m²',tx+tw-95,yy,80,23,12,'right');yy+=27;}
yy=985;rect(tx,975,tw,230,'#ffffff','#777777',.8,false,9);
note('QUY ƯỚC TỌA ĐỘ VÀ GIỚI HẠN',27,15);
note('Gốc (0,0): góc trên trái khu đất; X sang phải,\nY hướng về cổng. Kích thước và tọa độ: mm.',48);
note('Quy đổi: 1 mm = 0,025 đơn vị draw.io.\nTrên trang: x = 150 + 0,025X; y = 150 + 0,025Y.',48);
note('Đây là phương án bố trí nền, chưa phải hồ sơ thi công.\nChưa xác định kết cấu nền/móng, cao độ, thoát nước,\nđiện nước và khoảng lùi theo yêu cầu tại địa phương.',63,11);
rect(tx,1230,tw,135,'#ffffff','#333333',1,false,9);
text('MẶT BẰNG THIẾT KẾ SÂN VƯỜN CAFE',tx+12,1240,tw-24,24,14,'left');
text('Khu đất: 18 × 45 m   |   Diện tích: 810 m²\nĐơn vị: mm   |   Tỷ lệ in: chưa thiết lập\nNgày: 16/11/2026   |   Phiên bản: PA-01\n'+(minimal?'Tờ: DIM-01':'Tờ: MB-01'),tx+12,1270,tw-24,84,12,'left');
text('MẶT TIỀN / PHÍA CỔNG — CHƯA XÁC ĐỊNH HƯỚNG BẮC',120,1390,580,24,11);
const model='<mxGraphModel dx="1280" dy="1440" grid="1" gridSize="5" page="0" pageScale="1" pageWidth="1280" pageHeight="1440" background="#ffffff" adaptiveColors="none"><root>'+parts.join('')+'</root></mxGraphModel>';
const fixedModel=model.replace(/"L1"/g,'"1"');
const full='<?xml version="1.0" encoding="UTF-8"?><mxfile host="app.diagrams.net" version="24.7.17"><diagram id="'+(minimal?'DIM01':'MB01')+'" name="'+(minimal?'Kích thước nền':'Mặt bằng nền')+'">'+fixedModel+'</diagram></mxfile>';
fs.writeFileSync(path.join(out,minimal?'SanVuon_Dimensions.drawio':'SanVuon_MasterPlan.drawio'),full);
if(!minimal){fs.writeFileSync(path.join(out,'scene.json'),JSON.stringify(scene));fs.writeFileSync(path.join(out,'model.xml'),fixedModel);}
}
draw(false);draw(true);
const quote=s=>'"'+String(s).replace(/"/g,'""')+'"';
const rows=[['Ma','Ten hang muc','X_mm','Y_mm','Rong_X_mm','Dai_Y_mm','Dien_tich_m2','Trang_thai','Ghi_chu'],...items.map(a=>[a.id,a.name,a.x,a.y,a.w,a.h,a.area,a.status,a.note]),['TOTAL','TONG DIEN TICH','','','','',810,'','Không cộng trùng; các vùng phân hoạch toàn bộ đất']];
fs.writeFileSync(path.join(out,'SanVuon_Area_Schedule.csv'),'\ufeff'+rows.map(r=>r.map(quote).join(',')).join('\r\n'));
const report={land:{width_mm:W,depth_mm:H,area_m2:810},scale:S,gate:{x_mm:6500,y_mm:45000,width_mm:5000,center_x_mm:9000},path:hard.find(a=>a.id==='D01'),checks:{all_regions_inside:true,pairwise_no_area_overlap:true,area_partition_m2:items.reduce((s,a)=>s+a.area,0),rear_chain_mm:3000+6000+9000,front_chain_mm:6500+5000+6500,longitudinal_chain_mm:3000+3000+2000+32000+5000,layers:9},dimensions:dimensionChecks,objects:items};
fs.writeFileSync(path.join(out,'validation.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify({out,objects:items.length,green:green.length,area:report.checks.area_partition_m2,errors}));

