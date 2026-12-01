import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../js/features/workshop/app-flow.js',import.meta.url),'utf8');
function setup() {
  const calls=[], links=[], status={textContent:''};
  const node={bienSo:'48H-024.85',idCa:'case1'}, items=[{tenHangMuc:'Cửa xe',key:'damages',mucDoHuHong:'Móp',phuongAnDeXuat:'sua_chua'},{tenHangMuc:'Cà vẹt',key:'documents'}];
  const makeApi=(kind)=>({buildData:(...args)=>{calls.push([kind,'data',...args]);return {plate:node.bienSo};},[kind==='notice'?'buildNoticeBlob':'buildReportBlob']:async data=>{calls.push([kind,'blob',data]);return {kind};}});
  const context={window:{AccidentNotice:makeApi('notice'),DamageReport:makeApi('report')},localActiveCaseNode:node,localActiveRequestedItems:items,
    getCategoryGroupInfo:(_name,_isGarage,item)=>({key:item.key}),GA_ICONS:{note:''},gaIcon:()=>'<svg></svg>',
    document:{getElementById:()=>status,createElement:()=>({click(){this.clicked=true;},remove(){this.removed=true;}}),body:{appendChild:el=>links.push(el)}},
    URL:{createObjectURL:()=> 'blob:test',revokeObjectURL:()=>{}},setTimeout:()=>{},console};
  vm.createContext(context);vm.runInContext(source.slice(source.indexOf('function gaRenderDocuments'),source.indexOf('function gaRenderHome')),context);
  const button={disabled:false,attrs:{},setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];}};
  return {context,calls,links,status,button,node,items};
}
test('hiển thị hai lựa chọn tải biểu mẫu',()=>{const html=setup().context.gaRenderDocuments();assert.match(html,/Thông báo tai nạn/);assert.match(html,/Biên bản giám định/);assert.match(html,/role="status"/);});
test('tải thông báo từ dữ liệu hồ sơ và báo hoàn tất',async()=>{const x=setup();await x.context.gaDownloadDocument('notice',x.button);assert.equal(x.calls[0][2],x.node);assert.equal(x.calls[1][0],'notice');assert.equal(x.links[0].download,'Thong-bao-tai-nan-48H-02485.docx');assert.equal(x.links[0].clicked,true);assert.equal(x.links[0].removed,true);assert.equal(x.button.disabled,false);assert.match(x.status.textContent,/kiểm tra lại/i);});
test('biên bản chỉ lấy hạng mục tổn thất',async()=>{const x=setup();await x.context.gaDownloadDocument('report',x.button);assert.equal(x.calls[0][3].length,1);assert.equal(x.calls[0][3][0],x.items[0]);assert.equal(x.links[0].download,'Bien-ban-giam-dinh-48H-02485.docx');});
test('lỗi tạo tệp khôi phục nút và hiển thị thông báo',async()=>{const x=setup();x.context.window.DamageReport.buildReportBlob=async()=>{throw Error('offline');};await x.context.gaDownloadDocument('report',x.button);assert.equal(x.button.disabled,false);assert.equal(x.button.attrs['aria-busy'],undefined);assert.match(x.status.textContent,/Không tải được/);assert.equal(x.links.length,0);});
