import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source = path => readFileSync(new URL('../'+path, import.meta.url), 'utf8');
function context(extra={}) {
  const c = {console:{error(){},warn(){},log(){}}, window:{}, document:{getElementById:()=>null}, ...extra};
  vm.createContext(c);
  return c;
}
function load(c,path) { vm.runInContext(source(path),c,{filename:path}); }
function classes(initial=[]) { const values=new Set(initial); return {contains:x=>values.has(x), toggle:(x,on)=>{if(on===undefined)on=!values.has(x);on?values.add(x):values.delete(x);}, values}; }
function button() {const attrs={}; let icon=false;return {attrs, classList:classes(),setAttribute:(k,v)=>attrs[k]=v,getAttribute:k=>attrs[k],querySelector:s=>s==='svg'&&icon?{remove(){icon=false;}}:null,insertAdjacentHTML(){icon=true;}};}

test('Garage cập nhật tại chỗ, nhãn chưa chọn và đóng mở ảnh',()=>{
 const plans=[button(),button()],pills=Array.from({length:6},button), holder={classList:classes(),querySelectorAll:s=>s==='.ga-pill'?pills:plans};
 const card={classList:classes(['is-complete']),querySelector:()=>holder},eyebrow={}, elements={evidenceRequestCard_0:card,gaPlanEyebrow_0:eyebrow};
 const c=context({localActiveRequestedItems:[{phuongAnDeXuat:'',mucDoHuHong:'Móp méo'}],document:{getElementById:id=>elements[id]}});load(c,'js/features/workshop/app-flow.js');
 assert.equal(c.gaRefreshDamageControls(0),true);assert.equal(eyebrow.innerHTML,'Chưa chọn phương án');assert.equal(pills[1].attrs['aria-pressed'],'true');
 c.localActiveRequestedItems[0].phuongAnDeXuat='thay_the';c.localActiveRequestedItems[0].mucDoHuHong='Trầy xước';c.gaRefreshDamageControls(0);
 assert.equal(plans[1].attrs['aria-pressed'],'true');assert.equal(pills[0].attrs['aria-pressed'],'true');assert.equal(pills[1].attrs['aria-pressed'],'false');assert.equal(card.querySelector(),holder);
 c.gaToggleGallery(0);assert.equal(card.classList.contains('is-gallery-open'),true);c.gaToggleGallery(0);assert.equal(card.classList.contains('is-gallery-open'),false);card.classList.toggle('is-complete',false);c.gaToggleGallery(0);assert.equal(card.classList.contains('is-gallery-open'),false);
});

test('Chọn duy nhất một loại tổn thất và bỏ chọn khi nhấn lại',async()=>{
 const writes=[];const c=context({localActiveRequestedItems:[{mucDoHuHong:'Trầy xước'}],localActiveCaseNode:{idCa:'1'},dbNodeInstance:{ref:()=>({set:async x=>writes.push(x)})},gaRefreshDamageControls:()=>{}});load(c,'js/features/workshop/portal.js');
 await c.toggleDamageSeverityTag(0,'Móp méo');assert.equal(c.localActiveRequestedItems[0].mucDoHuHong,'Móp méo');await c.toggleDamageSeverityTag(0,'Móp méo');assert.equal(c.localActiveRequestedItems[0].mucDoHuHong,'');assert.deepEqual(writes,['Móp méo','']);
});

test('Xóa chỉ thay local sau khi ghi; lỗi ghi và hồ sơ khóa được báo',async()=>{
 let fail=true;const messages=[];const c=context({localActiveRequestedItems:[{tenHangMuc:'A',extra:undefined},{tenHangMuc:'B'}],localActiveCaseNode:{idCa:'1'},showConfirmModal:async()=>true,toggleUploadOverlay:()=>{},triggerToast:m=>messages.push(m),renderPortalGarageInteractiveInputView:()=>{},dbNodeInstance:{ref:()=>({set:async()=>{if(fail)throw Object.assign(new Error('permission denied'),{code:'PERMISSION_DENIED'});}})}});load(c,'js/features/workshop/portal.js');c.renderPortalGarageInteractiveInputView=()=>{};
 await c.triggerRemoveGarageCustomItem(0);assert.equal(c.localActiveRequestedItems.length,2);assert.match(messages.at(-1),/quyền/);fail=false;await c.triggerRemoveGarageCustomItem(0);assert.equal(c.localActiveRequestedItems.length,1);assert.equal(c.localActiveRequestedItems[0].thuTu,1);assert.match(messages.at(-1),/thành công/);c.localActiveCaseNode.trangThai='Đã điền';await c.triggerRemoveGarageCustomItem(0);assert.equal(c.localActiveRequestedItems.length,1);assert.match(messages.at(-1),/khóa/);
});

test('Giữ hướng ngang khi chĩa máy xuống đất, chỉ đổi hướng khi tư thế mới ổn định',()=>{
 for(const [gamma,angle] of [[90,270],[-90,90]]){
  let time=0;const c=context({performance:{now:()=>time},cameraUiState:{physicalOrientation:null},syncCameraViewport:()=>{}});load(c,'js/features/evidence/camera.js');c.syncCameraViewport=()=>{};
  const send=(t,beta,gamma)=>{time=t;c.cameraHandleDeviceOrientation({beta,gamma});};
  send(200,0,0);send(1200,0,0);assert.equal(c.cameraUiState.physicalOrientation,null);
  send(1400,0,gamma);send(2000,0,gamma);assert.equal(c.cameraUiState.physicalOrientation,null);send(2200,0,gamma);assert.equal(c.cameraUiState.physicalOrientation.angle,angle);
  send(2400,0,0);send(4000,0,0);assert.equal(c.cameraUiState.physicalOrientation.orientation,'landscape');assert.equal(c.cameraUiState.physicalOrientation.angle,angle);
  send(4200,90,0);send(4800,90,0);assert.equal(c.cameraUiState.physicalOrientation.orientation,'landscape');send(5000,90,0);assert.equal(c.cameraUiState.physicalOrientation.orientation,'portrait');
  send(5200,0,0);send(6200,0,0);assert.equal(c.cameraUiState.physicalOrientation.orientation,'portrait');
 }
});

test('Hạng mục kế tiếp ưu tiên chưa có ảnh trong cùng nhóm',()=>{
 const items=[{group:'a'},{group:'b'},{group:'a',photos:['x']},{group:'a',photos:[]}];const c=context({localActiveRequestedItems:items,customCameraRequestIndex:0,gaGroupKey:x=>x.group,normalizeEvidenceImageUrls:x=>x.photos||[]});load(c,'js/features/evidence/camera.js');assert.equal(c.cameraNextItemIndex(),3);items[3].photos=['x'];assert.equal(c.cameraNextItemIndex(),2);c.customCameraRequestIndex=3;assert.equal(c.cameraNextItemIndex(),-1);
});

test('Xin quyền cảm biến từ thao tác mở và chỉ lắng nghe khi được cấp',async()=>{
 let calls=0,listener=0;const c=context({cameraUiState:{session:1,sensorPermission:null},document:{getElementById:()=>({style:{display:'flex'}})}});c.window.DeviceOrientationEvent={requestPermission:()=>{calls++;return Promise.resolve('granted');}};c.window.addEventListener=()=>listener++;load(c,'js/features/evidence/camera.js');c.startCameraOrientationSensor();assert.equal(calls,1);await Promise.resolve();await Promise.resolve();assert.equal(listener,1);
});

test('Zoom 2x ưu tiên phần cứng, dùng zoom số khi không hỗ trợ',async()=>{
 const applied=[];const track={applyConstraints:async x=>applied.push(x)};const c=context({cameraUiState:{captureBusy:false},customCameraStream:{getVideoTracks:()=>[track]},triggerToast:()=>{}});load(c,'js/features/evidence/camera.js');c.syncCameraViewport=()=>{};c.syncCameraLensButtons=()=>{};
 vm.runInContext('cameraLens.zoomCaps={min:1,max:3}',c);await c.setCameraLens(2);assert.equal(applied[0].advanced[0].zoom,2);assert.equal(vm.runInContext('cameraDigitalZoom',c),1);
 vm.runInContext('cameraLens.level=1;cameraLens.zoomCaps=null',c);await c.setCameraLens(2);assert.equal(vm.runInContext('cameraDigitalZoom',c),2);
});

test('Watermark dài được thu nhỏ và nằm trong ảnh dọc lẫn ngang',async()=>{
 for(const [width,height] of [[1200,2000],[2000,1200]]){
  const draws=[];const ctx={font:'',measureText(s){return {width:s.length*Number.parseInt(this.font.slice(5))*.6};},drawImage(){},fillText(text,x,y){draws.push({text,x,y,size:Number.parseInt(this.font.slice(5)),width:this.measureText(text).width});}};
  class Reader{readAsDataURL(){this.onload({target:{result:'data:'}});}}class ImageMock{set src(_){this.naturalWidth=width;this.naturalHeight=height;this.onload();}}class FileMock{constructor(_parts,name){this.name=name;}}
  const canvas={getContext:()=>ctx,toBlob:cb=>cb({})};const c=context({FileReader:Reader,Image:ImageMock,File:FileMock,cameraPhotoMetadata:new Map(),document:{createElement:()=>canvas}});load(c,'js/features/evidence/camera.js');c.cameraWatermarkLines=()=>['Địa chỉ rất dài '.repeat(70),'Thời gian chụp'];const file={name:'photo.jpg'};c.cameraPhotoMetadata.set(file,{capturedAt:1,locationPromise:Promise.resolve({})});await c.addWatermarkToImageFile(file,'');assert.ok(draws.length>1);for(const d of draws){assert.ok(d.x-d.width>=0);assert.ok(d.x<=width);assert.ok(d.y-d.size>=0);assert.ok(d.y<=height);}
 }
});

test('Chọn camera siêu rộng theo nhãn và khôi phục khi không mở được',async()=>{
 let attempts=0;const video={setAttribute(){},play:async()=>{},videoWidth:100,videoHeight:100};const bar={querySelector:()=>({}),hidden:false};const messages=[];
 const stream={getVideoTracks:()=>[{getCapabilities:()=>({})}],getTracks:()=>[]};const c=context({cameraUiState:{captureBusy:false},customCameraStream:stream,customCameraFacingMode:'environment',customCameraTorchActive:false,navigator:{mediaDevices:{enumerateDevices:async()=>[{kind:'videoinput',deviceId:'uw',label:'Back Ultra Wide Camera'}],getUserMedia:async opts=>{attempts++;if(opts.video.deviceId)throw Error('unavailable');return stream;}}},document:{getElementById:id=>id==='cameraLensBar'?bar:id==='customCameraVideo'?video:null,querySelectorAll:()=>[]},triggerToast:m=>messages.push(m),setTimeout:()=>{}});load(c,'js/features/evidence/camera.js');c.syncCameraViewport=()=>{};await c.refreshCameraLensUI();assert.equal(vm.runInContext('cameraLens.ultraWideId',c),'uw');await c.setCameraLens(.5);assert.equal(attempts,2);assert.equal(vm.runInContext('cameraLens.level',c),1);assert.match(messages[0],/Không thể chuyển/);
});

test('Ảnh zoom số 2x cắt chính giữa',()=>{
 const calls=[];let count=0;const video={videoWidth:800,videoHeight:600};const c=context({cameraUiState:{captureBusy:false,session:1},customCameraStream:{},customCameraPhotos:[],cameraPhotoMetadata:new Map(),File:class {},document:{getElementById:id=>id==='customCameraVideo'?video:null,createElement:()=>{count++;return {getContext:()=>({translate(){},rotate(){},drawImage(...args){if(count===2)calls.push(args);}}),toBlob:()=>{}};}},triggerToast:()=>{}});load(c,'js/features/evidence/camera.js');c.cameraFrameOrientation=()=>({width:800,height:600,rotation:0});c.createCameraPhotoMetadata=()=>({capturedAt:1});c.syncCameraViewport=()=>{};vm.runInContext('cameraDigitalZoom=2',c);c.triggerCustomCameraCapture();assert.deepEqual(calls[0].slice(1),[200,150,400,300,0,0,800,600]);
});

test('Ẩn thẻ địa điểm nhưng vẫn cập nhật watermark khi vị trí thay đổi',()=>{
 const html=source('index.html');assert.doesNotMatch(html,/id="cameraLocationStatus"/);assert.match(html,/id="cameraWatermarkPreview"/);
 let updates=0;const c=context();load(c,'js/features/evidence/camera.js');c.updateCameraWatermarkPreview=()=>updates++;c.updateCameraLocationUI({address:'Đắk Lắk'});assert.equal(updates,1);
});

test('Ảnh lưu cắt chính giữa theo khung phủ kín và zoom số',()=>{
 const c=context();load(c,'js/features/evidence/camera.js');
 const a=c.cameraVisibleCrop(1920,1080,900,600,1);assert.deepEqual([a.x,a.y,a.width,a.height],[150,0,1620,1080]);
 const b=c.cameraVisibleCrop(1080,1920,400,800,2);assert.deepEqual([b.x,b.y,b.width,b.height],[300,480,480,960]);
 const d=c.cameraVisibleCrop(800,600,0,0,1);assert.deepEqual([d.x,d.y,d.width,d.height],[0,0,800,600]);
});

test('Nút hạng mục kế nằm phía trên điều khiển và video phủ khung',()=>{
 const html=source('index.html'),css=source('css/administration.css');const footer=html.slice(html.indexOf('<div class="camera-footer">'),html.indexOf('<!-- Custom In-App Camera Modal -->')+5000);
 assert.ok(footer.indexOf('id="btnCameraNextItem"')>=0);assert.ok(footer.indexOf('id="btnCameraNextItem"')<footer.indexOf('class="camera-controls"'));assert.match(css,/#customCameraVideo\s*\{[^}]*object-fit:cover/);
});


test('xóa ảnh chỉ ghi danh sách ảnh của hạng mục, không ghi đè mô tả và phương án',async()=>{
 const writes=[];const item={hinhAnhGarage:['a','b'],mucDoHuHong:'Trầy xước',phuongAnDeXuat:'sua_chua'};
 const c=context({localActiveRequestedItems:[item],localActiveCaseNode:{idCa:'case1'},normalizeEvidenceImageUrls:i=>[...i.hinhAnhGarage],showConfirmModal:async()=>true,dbNodeInstance:{ref:path=>({set:async value=>writes.push({path,value})})},refreshGarageProgressUI:()=>{},triggerToast:()=>{}});
 load(c,'js/features/evidence/uploads.js');c.refreshSingleEvidenceCard=()=>{};
 await c.removeGarageEvidenceImage(0,0);
 assert.equal(writes.length,1);assert.equal(writes[0].path,'cases/case1/hangMucYeuCauAnh/0/hinhAnhGarage');assert.equal(writes[0].value.join(','),'b');
 assert.equal(item.mucDoHuHong,'Trầy xước');assert.equal(item.phuongAnDeXuat,'sua_chua');
});


test('xác nhận gửi hồ sơ dùng giao diện Garage và dọn trạng thái sau khi đóng',async()=>{
 const cls=classes(), calls=[];cls.add=x=>cls.toggle(x,true);cls.remove=x=>cls.toggle(x,false);const overlay={classList:cls};const c=context({document:{getElementById:id=>id==='modalOverlay'?overlay:null},showConfirmModal:async(...args)=>{calls.push(args);assert.equal(cls.contains('ga-submit-confirm'),true);return false;}});
 load(c,'js/features/evidence/uploads.js');assert.equal(await c.confirmGarageSubmission(),false);assert.equal(cls.contains('ga-submit-confirm'),false);assert.equal(calls[0][2],'Gửi hồ sơ');assert.equal(calls[0][3],'Kiểm tra lại');assert.match(calls[0][1],/liên kết chụp ảnh sẽ khóa/);
 c.showConfirmModal=async()=>{throw Error('lỗi');};await assert.rejects(c.confirmGarageSubmission());assert.equal(cls.contains('ga-submit-confirm'),false);
});

test('dấu ngày giờ: TASCO DLK, ngày giờ không giây, địa chỉ, dòng toạ độ cuối cùng', () => {
  const c = context({});load(c,'js/features/evidence/camera.js');
  const t = new Date(2026, 11, 1, 11, 9, 47).getTime();
  const lines = JSON.parse(JSON.stringify(c.cameraWatermarkLines({address:'31 Nguyễn Tất Thành, Buôn Ma Thuột', hasWard:true, coords:{latitude:'12.6712345', longitude:'108.0389'}}, t, 'camera')));
  assert.deepEqual(lines, ['TASCO DLK','01/12/2026 11:09','31 Nguyễn Tất Thành, Buôn Ma Thuột','Toạ độ: 12.671235, 108.038900']);
  const noName = JSON.parse(JSON.stringify(c.cameraWatermarkLines({coords:{latitude:'12.5',longitude:'108.5'}}, t, 'camera')));
  assert.equal(noName.at(-1), 'Toạ độ: 12.500000, 108.500000'); assert.ok(noName.includes('Chưa tra được tên địa điểm'));
  const none = JSON.parse(JSON.stringify(c.cameraWatermarkLines({status:'denied'}, t, 'camera')));
  assert.ok(!none.some(l => l.startsWith('Toạ độ')));
});

test('dòng TASCO DLK màu xanh navy, các dòng còn lại màu trắng', async () => {
  const draws = [];
  const ctx = {font: '', measureText(s) {return {width: s.length * 5};}, drawImage() {}, fillText(text) {draws.push({text, color: this.fillStyle});}};
  class Reader {readAsDataURL() {this.onload({target: {result: 'data:'}});}}class ImageMock {set src(_) {this.naturalWidth = 1200;this.naturalHeight = 1600;this.onload();}}class FileMock {constructor(_p, name) {this.name = name;}}
  const canvas = {getContext: () => ctx, toBlob: cb => cb({})};
  const c = context({FileReader: Reader, Image: ImageMock, File: FileMock, cameraPhotoMetadata: new Map(), document: {createElement: () => canvas}});load(c, 'js/features/evidence/camera.js');
  const file = {name: 'p.jpg'};c.cameraPhotoMetadata.set(file, {capturedAt: Date.now(), source: 'camera', locationPromise: Promise.resolve({address: 'A', hasWard: true, coords: {latitude: '1', longitude: '2'}})});
  await c.addWatermarkToImageFile(file, '');
  const brand = draws.find(d => d.text === 'TASCO DLK');
  assert.equal(brand.color, '#1B3355');
  assert.ok(draws.filter(d => d.text !== 'TASCO DLK').every(d => d.color === '#fff'));
});
