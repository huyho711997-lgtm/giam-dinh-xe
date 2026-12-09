
function cameraLocationMessage(location) {
  const messages={denied:'Chưa cấp quyền vị trí. Bật quyền vị trí cho trang rồi thử lại.',timeout:'Lấy vị trí quá thời gian. Bật định vị trên thiết bị rồi thử lại.',unavailable:'Chưa lấy được vị trí. Kiểm tra định vị trên thiết bị.',unsupported:'Thiết bị không hỗ trợ định vị.',insecure:'Định vị cần mở trang qua HTTPS.',invalid:'Thiết bị trả về vị trí không hợp lệ.'};
  if(!location?.coords)return messages[location?.status]||messages.unavailable;
  const accuracy=location.coords.accuracy;
  return location.address?(location.hasWard===false?location.address+' · Chưa xác định phường/xã':location.address):`Đã có GPS${Number.isFinite(accuracy)?' · ±'+Math.ceil(accuracy)+' m':''} · Chưa tra được tên địa điểm`;
}

function updateCameraLocationUI() {
  // Giữ watermark cập nhật khi có vị trí mới, kể cả khi không hiển thị thẻ địa điểm.
  updateCameraWatermarkPreview();
}

function cameraPositionDistance(a,b) {
  const radians=Math.PI/180,dLat=(Number(b.latitude)-Number(a.latitude))*radians,dLon=(Number(b.longitude)-Number(a.longitude))*radians;
  const value=Math.sin(dLat/2)**2+Math.cos(Number(a.latitude)*radians)*Math.cos(Number(b.latitude)*radians)*Math.sin(dLon/2)**2;
  return 6371000*2*Math.atan2(Math.sqrt(Math.min(1,value)),Math.sqrt(Math.max(0,1-value)));
}

function cameraAddressKey(value) {return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().trim();}

function cameraAddressResult(fields,provider,fallback='') {
  const parts=[];
  for(const value of [fields.street,fields.ward,fields.district,fields.city,fields.province]){
    if(typeof value==='string'&&value.trim()&&!parts.some(part=>cameraAddressKey(part)===cameraAddressKey(value)))parts.push(value.trim());
  }
  const address=parts.join(', ')||String(fallback||'').trim();if(!address)return null;
  const hasWard=Boolean(fields.ward)||/(?:^|,\s*)(?:phuong|xa|thi tran)\s/.test(cameraAddressKey(address));
  return {address,provider,hasWard,complete:hasWard&&Boolean(fields.province),fields};
}

function cameraNominatimAddress(data) {
  if(!data||data.error)return null;
  const addr=data.address||{};
  const road=addr.road||addr.pedestrian||addr.residential||addr.footway||addr.path;
  const house=addr.house_number;
  return cameraAddressResult({street:house&&road?house+' '+road:road||house,ward:addr.ward||addr.suburb||addr.quarter||addr.village,district:addr.city_district||addr.district||addr.county||addr.borough,city:addr.city||addr.town||addr.municipality,province:addr.state||addr.province||addr.region},'nominatim',data.display_name);
}

function cameraFormatAddress(data) {return cameraNominatimAddress(data)?.address||null;}

function cameraLocalityAddress(data,coords) {
  if(!data||data.error||/ip/i.test(data.lookupSource||''))return null;
  if(!Number.isFinite(data.latitude)||!Number.isFinite(data.longitude)||cameraPositionDistance(coords,{latitude:data.latitude,longitude:data.longitude})>10)return null;
  const administrative=Array.isArray(data.localityInfo?.administrative)?data.localityInfo.administrative:[];
  const selected={};
  for(const row of [...administrative].sort((a,b)=>(b.order||0)-(a.order||0))){
    if(!row.name||Number(row.adminLevel)<4)continue;
    const description=cameraAddressKey(row.description),name=String(row.name).trim(),key=cameraAddressKey(name);let kind='',prefix='';
    if(/\b(?:former|historical)\b|\b(?:cu|truoc day)\b/.test(description))continue;
    if(/\b(?:phuong|ward)\b/.test(key+' '+description)){kind='ward';prefix='Phường ';}
    else if(/\b(?:xa|commune)\b/.test(key+' '+description)){kind='ward';prefix='Xã ';}
    else if(/\b(?:thi tran|township)\b/.test(key+' '+description)){kind='ward';prefix='Thị trấn ';}
    else if(/^(quan|huyen|thi xa|district)(\s|$)/.test(key)||/^(quan|huyen|thi xa|district)(\s|$)/.test(description)){kind='district';}
    else if(Number(row.adminLevel)===4){kind='province';}
    else if(/^(thanh pho|city)(\s|$)/.test(key)||/^(thanh pho|city)(\s|$)/.test(description)){kind='city';}
    else if(Number(row.adminLevel)>=8){kind='ward';}
    else if(Number(row.adminLevel)>=6){kind='district';}
    if(kind&&!selected[kind])selected[kind]=prefix&&!/^(phuong|xa|thi tran)(\s|$)/.test(key)&&!/\b(?:ward|commune|township)\b/.test(key)?prefix+name:name;
  }
  if(!selected.ward&&/^(phuong|xa|thi tran)(\s|$)/.test(cameraAddressKey(data.locality)))selected.ward=data.locality;
  const result=cameraAddressResult({...selected,city:selected.city||data.city,province:selected.province||data.principalSubdivision},'bigdatacloud');
  // A city name in `locality` is not evidence of a ward/commune boundary.
  if(result&&!selected.ward&&data.locality&&cameraAddressKey(data.locality)!==cameraAddressKey(data.city))result.address=data.locality+', '+result.address;
  return result;
}

function cameraFormatLocality(data,coords) {return cameraLocalityAddress(data,coords)?.address||null;}

function cameraBoundaryAddress(data) {
  if(!Array.isArray(data?.elements)||data.remark)return null;
  const fields={},wards=[];
  for(const element of data.elements){
    const tags=element.tags||{},name=tags['name:vi']||tags.name,level=Number(tags.admin_level);
    if(!name||tags.boundary!=='administrative'||tags.end_date||tags['disused:boundary'])continue;
    const key=cameraAddressKey(name);
    if(/^(phuong|xa|thi tran)(\s|$)/.test(key))wards.push({name,level});
    else if(level===4)fields.province=name;
    else if(level===6){if(/^(thanh pho)(\s|$)/.test(key))fields.city=name;else fields.district=name;}
    else if(level===8)wards.push({name,level});
  }
  // Prefer a current ward at level 6 over an old level-8 boundary; never combine two wards.
  wards.sort((a,b)=>a.level-b.level);const chosen=wards.filter(row=>row.level===wards[0]?.level);
  const unique=[...new Map(chosen.map(row=>[cameraAddressKey(row.name),row])).values()];
  if(unique.length===1){fields.ward=unique[0].name;if(unique[0].level===6){delete fields.city;delete fields.district;}}
  return cameraAddressResult(fields,'overpass');
}

function cameraAddressScore(result) {return result?(result.hasWard?100:0)+(result.fields?.province?20:0)+(result.fields?.district?5:0)+(result.fields?.city?3:0)+(result.fields?.street?1:0):0;}

async function requestCameraAddress(url,timeout=5000,options={}) {
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
  try {const response=await fetch(url,{...options,signal:controller.signal,mode:'cors',credentials:'omit',referrerPolicy:'strict-origin-when-cross-origin'});if(!response.ok)throw new Error('HTTP '+response.status);return await response.json();}
  finally {clearTimeout(timer);}
}

async function reverseGeocodeAddress(lat,lon,options={}) {
  lat=Number(lat);lon=Number(lon);
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return null;
  const coords={latitude:lat,longitude:lon},now=Date.now();
  const findCache=()=>!options.force&&cameraLocationState.addressCache.find(entry=>Date.now()-entry.at<(entry.result.complete?180000:15000)&&cameraPositionDistance(coords,entry.coords)<=8);
  const cached=findCache();if(cached)return cached.result;
  const key=lat.toFixed(6)+','+lon.toFixed(6);
  if(cameraLocationState.addressRequests.has(key))return cameraLocationState.addressRequests.get(key);
  const task=cameraLocationState.addressQueue.catch(()=>{}).then(async()=>{
    const cache=findCache();if(cache)return cache.result;
    const delay=Math.max(0,1100-(Date.now()-cameraLocationState.lastAddressRequestAt));
    if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
    cameraLocationState.lastAddressRequestAt=Date.now();
    let result=null;
    const consider=candidate=>{if(cameraAddressScore(candidate)>cameraAddressScore(result))result=candidate;};
    // This client endpoint receives only fresh coordinates from the device's Geolocation API.
    try {const query=new URLSearchParams({latitude:String(lat),longitude:String(lon),localityLanguage:'vi'});consider(cameraLocalityAddress(await requestCameraAddress('https://api.bigdatacloud.net/data/reverse-geocode-client?'+query),coords));}catch(_){}
    if(!result?.complete){
      try {
        const query='[out:json][timeout:8];is_in('+lat.toFixed(6)+','+lon.toFixed(6)+')->.areas;area.areas[boundary=administrative][admin_level~"^(4|6|8)$"];out tags;';
        consider(cameraBoundaryAddress(await requestCameraAddress('https://overpass-api.de/api/interpreter',10000,{method:'POST',body:new URLSearchParams({data:query})})));
      }catch(_){}
    }
    if(!result?.complete){
      try {const query=new URLSearchParams({lat:String(lat),lon:String(lon),format:'jsonv2','accept-language':'vi',addressdetails:'1',zoom:'18',layer:'address'});consider(cameraNominatimAddress(await requestCameraAddress('https://nominatim.openstreetmap.org/reverse?'+query,6000)));}catch(_){}
    }
    if(result){cameraLocationState.addressCache.unshift({coords,result,at:Date.now()});cameraLocationState.addressCache=cameraLocationState.addressCache.slice(0,30);}
    return result;
  });
  cameraLocationState.addressRequests.set(key,task);
  cameraLocationState.addressQueue=task.then(()=>{},()=>{});
  try{return await task;}finally{if(cameraLocationState.addressRequests.get(key)===task)cameraLocationState.addressRequests.delete(key);}
}

async function acquireCameraPosition() {
  if(cameraLocationState.positionRequest)return cameraLocationState.positionRequest;
  if(!window.isSecureContext)return cameraLocationError('insecure');
  if(!navigator.geolocation)return cameraLocationError('unsupported');
  const request=new Promise(resolve=>{
    let settled=false;
    const timer=setTimeout(()=>finish(cameraLocationError('timeout')),16000);
    function finish(result){if(settled)return;settled=true;clearTimeout(timer);resolve(result);}
    try {
      navigator.geolocation.getCurrentPosition(position=>{
        if(settled)return;
        const lat=position?.coords?.latitude,lon=position?.coords?.longitude,accuracy=position?.coords?.accuracy,timestamp=Number(position?.timestamp);
        if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180||!Number.isFinite(timestamp)||Date.now()-timestamp>15000||timestamp>Date.now()+5000){finish(cameraLocationError('invalid'));return;}
        gpsPermissionDenied=false;
        finish({coords:{latitude:lat.toFixed(6),longitude:lon.toFixed(6),accuracy:Number.isFinite(accuracy)&&accuracy>=0?accuracy:null},timestamp,address:null,status:'ready'});
      },error=>{if(settled)return;gpsPermissionDenied=error?.code===1;finish(cameraLocationError(error?.code===1?'denied':error?.code===3?'timeout':'unavailable'));},{enableHighAccuracy:true,timeout:12000,maximumAge:0});
    }catch(_){finish(cameraLocationError('unavailable'));}
  });
  cameraLocationState.positionRequest=request;
  try{return await request;}finally{if(cameraLocationState.positionRequest===request)cameraLocationState.positionRequest=null;}
}

async function ensureRealtimeGpsCoordinates(options={}) {
  const revision=++cameraLocationState.uiRevision;
  updateCameraLocationUI(null,true);
  // Dùng lại vị trí còn mới: mỗi ảnh không bật lại GPS độ chính xác cao (nguồn nóng máy khi chụp liên tiếp). Nút thử lại (forceAddress) luôn lấy mới.
  const latestFix=cameraLocationState.latest,reuseWindow=options.forceAddress?0:options.background?10000:30000;
  const position=latestFix?.coords&&Date.now()-latestFix.timestamp<reuseWindow?latestFix:await acquireCameraPosition();
  const snapshot={...position,coords:position.coords?{...position.coords}:null,address:null};
  if(snapshot.coords){
    const resolved=await reverseGeocodeAddress(snapshot.coords.latitude,snapshot.coords.longitude,{force:options.forceAddress});
    snapshot.address=typeof resolved==='string'?resolved:resolved?.address||null;snapshot.provider=resolved?.provider||null;
    snapshot.hasWard=typeof resolved==='string'?true:Boolean(resolved?.hasWard);
    snapshot.addressStatus=snapshot.address?(snapshot.hasWard?'ready':'partial'):'unavailable';
  }
  // Keep one immutable coordinate/address pair. An older response cannot overwrite a newer fix.
  if(!cameraLocationState.latest||snapshot.timestamp>=cameraLocationState.latest.timestamp){
    cameraLocationState.latest=snapshot;
    lastFetchedGpsCoords=snapshot.coords?{...snapshot.coords}:null;lastFetchedAddress=snapshot.address||null;
  }
  if(revision===cameraLocationState.uiRevision)updateCameraLocationUI(snapshot);
  return snapshot;
}

function prefetchGpsCoordinates() {return ensureRealtimeGpsCoordinates({background:true}).catch(()=>cameraLocationError('unavailable'));}

function retryCameraLocation() {return ensureRealtimeGpsCoordinates({forceAddress:true}).catch(()=>{const result=cameraLocationError('unavailable');updateCameraLocationUI(result);return result;});}

function createCameraPhotoMetadata(capturedAt=Date.now()) {
  return {capturedAt,source:'camera',locationPromise:ensureRealtimeGpsCoordinates().catch(()=>cameraLocationError('unavailable'))};
}

const CAMERA_WATERMARK_BRAND_COLOR='#1B3355';
function cameraWatermarkLines(location,time,source) {
  const when=new Date(time),pad=value=>String(value).padStart(2,'0');
  const lines=['TASCO DLK',pad(when.getDate())+'/'+pad(when.getMonth()+1)+'/'+when.getFullYear()+' '+pad(when.getHours())+':'+pad(when.getMinutes())];
  if(location?.address)lines.push((source==='gallery'?'Vị trí tải ảnh: ':'')+location.address);
  else if(location?.coords)lines.push('Chưa tra được tên địa điểm');
  if(location?.address&&location.hasWard===false)lines.push('Chưa xác định phường/xã');
  if(location?.coords){
    const lat=Number(location.coords.latitude),lon=Number(location.coords.longitude);
    if(Number.isFinite(lat)&&Number.isFinite(lon))lines.push('Toạ độ: '+lat.toFixed(6)+', '+lon.toFixed(6));   // dòng cuối, dưới địa chỉ
  }
  if(!location?.coords){
    const labels={denied:'Chưa cấp quyền vị trí',timeout:'Định vị quá thời gian',insecure:'Trang chưa hỗ trợ quyền định vị',unsupported:'Thiết bị không hỗ trợ định vị',invalid:'Vị trí không hợp lệ',unavailable:'Chưa lấy được vị trí'};
    lines.push(labels[location?.status]||labels.unavailable);
  }
  return lines;
}

function wrapCameraWatermarkText(ctx,text,maxWidth) {
  const lines=[];let line='';
  for(const word of String(text).split(/\s+/)){
    const next=line?line+' '+word:word;
    if(ctx.measureText(next).width<=maxWidth){line=next;continue;}
    if(line){lines.push(line);line='';}
    for(const character of word){if(line&&ctx.measureText(line+character).width>maxWidth){lines.push(line);line='';}line+=character;}
  }
  if(line)lines.push(line);return lines;
}

async function addWatermarkToImageFile(file,categoryName,options={}) {
  const metadata=cameraPhotoMetadata.get(file)||{capturedAt:Date.now(),source:options.isCameraSource?'camera':'gallery',locationPromise:ensureRealtimeGpsCoordinates().catch(()=>cameraLocationError('unavailable'))};
  const location=await metadata.locationPromise;
  return new Promise(resolve=>{
    const reader=new FileReader();reader.onerror=()=>resolve(file);
    reader.onload=event=>{
      const img=new Image();img.onerror=()=>resolve(file);
      img.onload=()=>{
        try {
          const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
          const ctx=canvas.getContext('2d');if(!ctx){resolve(file);return;}ctx.drawImage(img,0,0);
          const w=canvas.width,h=canvas.height,padding=Math.max(2,Math.min( Math.round(Math.min(w,h)/45), Math.floor(Math.min(w,h)/8)));
          let fontSize=Math.max(1,Math.round(Math.min(Math.max(w,h)/70,w/32))),lines,lineHeight;
          const texts=cameraWatermarkLines(location,metadata.capturedAt,metadata.source);
          do {
            ctx.font='bold '+fontSize+'px sans-serif';lineHeight=fontSize*1.35;
            lines=texts.flatMap((line,lineIndex)=>wrapCameraWatermarkText(ctx,line,Math.max(1,w-padding*2)).map(text=>({text,brand:lineIndex===0})));
            if(lines.length*lineHeight<=h-padding*2||fontSize<=1)break;
            fontSize--;
          } while(true);
          ctx.textBaseline='bottom';ctx.textAlign='right';
          const shadowSize=Math.max(2,Math.round(fontSize/7)),shadowOffset=Math.max(1,Math.round(fontSize/12));
          let y=h-padding;
          for(let index=lines.length-1;index>=0;index--){
            const row=lines[index];
            if(row.brand){
              // Dòng thương hiệu TASCO DLK: xanh navy đặc, nét sắc (không đổ bóng mờ). Viền trắng mảnh phía sau để vẫn đọc được trên nền tối.
              ctx.shadowColor='transparent';ctx.shadowBlur=0;ctx.shadowOffsetX=0;ctx.shadowOffsetY=0;
              if(typeof ctx.strokeText==='function'){ctx.lineJoin='round';ctx.lineWidth=Math.max(2,fontSize/7);ctx.strokeStyle='rgba(255,255,255,.95)';ctx.strokeText(row.text,w-padding,y);}
              ctx.fillStyle=CAMERA_WATERMARK_BRAND_COLOR;ctx.fillText(row.text,w-padding,y);
            }else{
              ctx.fillStyle='#fff';ctx.shadowColor='rgba(0,0,0,.9)';ctx.shadowBlur=shadowSize;ctx.shadowOffsetX=shadowOffset;ctx.shadowOffsetY=shadowOffset;
              ctx.fillText(row.text,w-padding,y);
            }
            y-=lineHeight;
          }
          canvas.toBlob(blob=>{if(!blob){resolve(file);return;}const stamped=new File([blob],file.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg',lastModified:metadata.capturedAt});cameraPhotoMetadata.set(stamped,metadata);resolve(stamped);},'image/jpeg',.92);
        }catch(_){resolve(file);}
      };img.src=event.target.result;
    };reader.readAsDataURL(file);
  });
}

let cameraOrientationLastAt=0;
let cameraOrientationCandidate=null;
let cameraOrientationOverride=null;
// Ống kính: 0,5x (siêu rộng) / 1x / 2x. Ưu tiên zoom phần cứng, thiếu thì đổi camera siêu rộng hoặc zoom số.
let customCameraDeviceId=null,cameraDigitalZoom=1;
const cameraLens={level:1,zoomCaps:null,ultraWideId:null};
function cameraHandleDeviceOrientation(event) {
  // Sự kiện đến ~60 lần/giây; tư thế cầm máy chỉ cần cập nhật vài lần mỗi giây.
  const nowAt=performance.now();if(nowAt-cameraOrientationLastAt<200)return;cameraOrientationLastAt=nowAt;
  if(!Number.isFinite(event.beta)||!Number.isFinite(event.gamma))return;
  const beta=event.beta*Math.PI/180,gamma=event.gamma*Math.PI/180;
  const x=Math.sin(gamma)*Math.cos(beta),y=Math.sin(beta);
  let physical=null;
  const z=Math.cos(beta)*Math.cos(gamma);
  // Khi máy gần nằm phẳng, cảm biến không phân biệt đáng tin cậy ngang/dọc.
  // Giữ hướng ổn định gần nhất thay vì lật về dọc khi chĩa máy xuống đất.
  if(Math.abs(z)>.75){cameraOrientationCandidate=null;return;}
  // Ngưỡng cao (máy nghiêng rõ ~45°+) để tránh lật khi cầm hơi nghiêng.
  if(Math.abs(x)>.7&&Math.abs(x)>Math.abs(y)*1.6)physical={orientation:'landscape',angle:x>0?270:90,at:Date.now()};
  else if(Math.abs(y)>.7&&Math.abs(y)>Math.abs(x)*1.6)physical={orientation:'portrait',angle:y>0?0:180,at:Date.now()};
  if(!physical){cameraOrientationCandidate=null;return;}
  const current=cameraUiState.physicalOrientation,currentKey=current?current.orientation+current.angle:'flat0',nextKey=physical.orientation+physical.angle;
  if(currentKey===nextKey){cameraOrientationCandidate=null;return;}
  // Chỉ đổi hướng khi tư thế mới giữ ổn định liên tục ≥ 0,8 giây (chống rung/lật nhầm).
  if(!cameraOrientationCandidate||cameraOrientationCandidate.key!==nextKey){cameraOrientationCandidate={key:nextKey,since:nowAt};return;}
  if(nowAt-cameraOrientationCandidate.since<800)return;
  cameraOrientationCandidate=null;
  cameraUiState.physicalOrientation=physical;
  syncCameraViewport();
}

function startCameraOrientationSensor() {
  const Sensor=window.DeviceOrientationEvent;if(!Sensor)return;
  const session=cameraUiState.session;
  const listen=()=>{if(session===cameraUiState.session&&document.getElementById('customCameraModal')?.style.display!=='none')window.addEventListener('deviceorientation',cameraHandleDeviceOrientation);};
  if(typeof Sensor.requestPermission!=='function'){listen();return;}
  // Called synchronously from the camera-opening tap, as Safari requires a user gesture.
  if(!cameraUiState.sensorPermission){try{cameraUiState.sensorPermission=Sensor.requestPermission().catch(()=>null);}catch(_){cameraUiState.sensorPermission=null;return;}}
  cameraUiState.sensorPermission.then(permission=>{if(permission==='granted')listen();else cameraUiState.sensorPermission=null;});
}

function cameraFrameOrientation(video,usePhysical=true) {
  const viewport=window.visualViewport,width=viewport?.width||innerWidth,height=viewport?.height||innerHeight;
  const mobile=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.maxTouchPoints>0&&matchMedia('(pointer:coarse)').matches);
  const legacyAngle=typeof window.orientation==='number'?window.orientation:null;
  // Giữ hướng cuối cùng suốt phiên: một số trình duyệt ngừng phát sự kiện khi máy đứng yên.
  const physical=usePhysical&&mobile?(cameraOrientationOverride||cameraUiState.physicalOrientation):null;
  const angle=((physical?.angle??legacyAngle??screen.orientation?.angle??0)%360+360)%360;
  const landscape=physical?physical.orientation==='landscape':width>height,nativeLandscape=video.videoWidth>video.videoHeight;
  // Rotate pixels only when a mobile browser keeps the previous orientation's frame size.
  // Matching frames already include the browser's rotation and must pass through unchanged.
  const rotation=!mobile||landscape===nativeLandscape||video.videoWidth===video.videoHeight?0:landscape?(angle===270?90:-90):(angle===180?-90:90);
  return {orientation:landscape?'landscape':'portrait',angle,rotation,width:rotation?video.videoHeight:video.videoWidth,height:rotation?video.videoWidth:video.videoHeight};
}

function cycleCameraPhotoOrientation() {
  const choices=[null,{orientation:'landscape',angle:90},{orientation:'landscape',angle:270},{orientation:'portrait',angle:0}];
  const index=choices.findIndex(option=>option?.orientation===cameraOrientationOverride?.orientation&&option?.angle===cameraOrientationOverride?.angle);
  cameraOrientationOverride=choices[(index+1)%choices.length];
  syncCameraOrientationButton();syncCameraViewport();
}

function syncCameraOrientationButton() {
  const button=document.getElementById('cameraOrientationButton');if(!button)return;
  const label=!cameraOrientationOverride?'Tự động':cameraOrientationOverride.orientation==='portrait'?'Dọc':cameraOrientationOverride.angle===90?'Ngang trái':'Ngang phải';
  button.textContent=label;button.setAttribute('aria-label','Hướng ảnh: '+label+'. Chạm để đổi');button.title='Hướng ảnh: '+label;
}

let cameraAspectKey=(()=>{try{return localStorage.getItem('cameraAspect')==='16:9'?'16:9':'4:3';}catch(_){return '4:3';}})();
// Khung ảnh cố định 4:3 hoặc 16:9 (dọc thì đảo ngược 3:4, 9:16); phần ngoài khung bị cắt khi chụp.
function cameraFrameBox(viewWidth,viewHeight) {
  const base=cameraAspectKey==='16:9'?16/9:4/3,ratio=viewWidth>viewHeight?base:1/base;
  if(!(viewWidth>0&&viewHeight>0))return {width:viewWidth||0,height:viewHeight||0};
  let width=viewWidth,height=viewWidth/ratio;
  if(height>viewHeight){height=viewHeight;width=viewHeight*ratio;}
  return {width,height};
}
function syncCameraFrameMask() {
  const container=document.querySelector('#customCameraModal .camera-stream-container'),mask=document.getElementById('cameraFrameMask'),modal=document.getElementById('customCameraModal');
  if(!container||!mask||!modal)return;
  const W=container.clientWidth,H=container.clientHeight,box=cameraFrameBox(W,H);
  mask.style.width=box.width+'px';mask.style.height=box.height+'px';
  modal.style.setProperty('--cam-frame-dx',Math.max(0,(W-box.width)/2)+'px');modal.style.setProperty('--cam-frame-dy',Math.max(0,(H-box.height)/2)+'px');
  const button=document.getElementById('btnCameraAspect');
  if(button){button.textContent=cameraAspectKey;button.setAttribute('aria-label','Tỷ lệ khung ảnh '+cameraAspectKey+'. Chạm để đổi');}
}
function toggleCameraAspect() {
  cameraAspectKey=cameraAspectKey==='4:3'?'16:9':'4:3';
  try{localStorage.setItem('cameraAspect',cameraAspectKey);}catch(_){}
  syncCameraFrameMask();
}

function syncCameraFramePreview(video) {
  if(!video)return;
  // A screen locked in portrait keeps its visual coordinates; the saved photo can still be landscape.
  const frame=cameraFrameOrientation(video,Boolean(cameraUiRotation)),container=video.parentElement;
  video.dataset.rotation=String(frame.rotation);
  video.style.scale=cameraDigitalZoom>1?String(cameraDigitalZoom):'';
  if(frame.rotation&&container){
    video.style.position='absolute';video.style.left='50%';video.style.top='50%';
    video.style.width=container.clientHeight+'px';video.style.height=container.clientWidth+'px';
    video.style.transform='translate(-50%,-50%) rotate('+frame.rotation+'deg)';
  }else{for(const property of ['position','left','top','width','height','transform'])video.style.removeProperty(property);}
  syncCameraFrameMask();
}

let cameraUiRotation=0;
function syncCameraViewport() {
  const modal=document.getElementById('customCameraModal');if(!modal||modal.style.display==='none')return;
  const viewport=window.visualViewport,width=viewport?.width||innerWidth,height=viewport?.height||innerHeight;
  const mobile=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.maxTouchPoints>0&&matchMedia('(pointer:coarse)').matches);
  // Khóa xoay màn hình: viewport vẫn dọc dù máy đang nằm ngang → xoay cả giao diện camera 90° theo hướng cầm máy.
  const physical=mobile?(cameraOrientationOverride||cameraUiState.physicalOrientation):null;
  cameraUiRotation=width<=height&&physical?.orientation==='landscape'?(physical.angle===90?90:-90):0;
  if(cameraUiRotation){
    modal.style.setProperty('--camera-viewport-width',height+'px');modal.style.setProperty('--camera-viewport-height',width+'px');
    modal.dataset.orientation='landscape';modal.dataset.uiRotate=String(cameraUiRotation);
  }else{
    modal.style.setProperty('--camera-viewport-width',width+'px');modal.style.setProperty('--camera-viewport-height',height+'px');
    modal.dataset.orientation=width>height?'landscape':'portrait';delete modal.dataset.uiRotate;
  }
  const video=document.getElementById('customCameraVideo'),shutter=document.getElementById('cameraCaptureButton');
  syncCameraFramePreview(video);
  if(shutter)shutter.disabled=cameraUiState.captureBusy||!customCameraStream||!video?.videoWidth||!video?.videoHeight;
}

function syncCameraPhotoTray() {
  const tray=document.querySelector('#customCameraModal .camera-preview-container'),count=document.getElementById('cameraPhotoCount');
  if(tray)tray.hidden=!customCameraPhotos.length;
  if(count)count.textContent=customCameraPhotos.length?customCameraPhotos.length+' ảnh':'Chạm để chụp';
  const category=document.getElementById('cameraActiveCategoryText');if(category)category.title=category.textContent;
}

function onCustomCameraOpen() {
  cameraUiState.session++;cameraUiState.captureBusy=false;
  cameraUiState.previousOverflow=document.body.style.overflow;cameraUiState.previousFocus=document.activeElement;
  cameraUiState.physicalOrientation=null;cameraOrientationOverride=null;cameraOrientationLastAt=0;cameraOrientationCandidate=null;syncCameraOrientationButton();startCameraOrientationSensor();
  document.body.style.overflow='hidden';
  updateCameraLocationUI(null,true);syncCameraPhotoTray();syncCameraViewport();startCameraWatermarkPreview();
  document.querySelector('#customCameraModal .btn-close-cam')?.focus({preventScroll:true});
}

function onCustomCameraClose() {
  stopCameraWatermarkPreview();
  cameraUiState.session++;cameraUiState.captureBusy=false;
  window.removeEventListener('deviceorientation',cameraHandleDeviceOrientation);cameraUiState.physicalOrientation=null;cameraOrientationOverride=null;
  if(cameraUiState.previousOverflow!==null)document.body.style.overflow=cameraUiState.previousOverflow;
  cameraUiState.previousOverflow=null;
  cameraUiState.previousFocus?.focus?.({preventScroll:true});cameraUiState.previousFocus=null;
  cameraUiState.photoUrls.forEach(url=>URL.revokeObjectURL(url));cameraUiState.photoUrls.clear();
}

function renderCustomCameraPreviewStrip() {
  syncCameraPhotoTray();const strip=document.getElementById('cameraPreviewStrip');if(!strip)return;
  for(const [file,url] of cameraUiState.photoUrls){if(!customCameraPhotos.includes(file)){URL.revokeObjectURL(url);cameraUiState.photoUrls.delete(file);}}
  strip.replaceChildren();
  customCameraPhotos.forEach((file,index)=>{
    let url=cameraUiState.photoUrls.get(file);if(!url){url=URL.createObjectURL(file);cameraUiState.photoUrls.set(file,url);}
    const wrapper=document.createElement('div');wrapper.className='camera-preview-wrapper';
    const image=document.createElement('img');image.className='camera-preview-thumbnail';image.src=url;image.alt='Ảnh đã chụp '+(index+1);
    const badge=document.createElement('span');badge.className='camera-thumb-badge';badge.textContent=String(index+1);
    const remove=document.createElement('button');remove.type='button';remove.className='camera-thumb-delete';remove.setAttribute('aria-label','Bỏ ảnh '+(index+1));remove.innerHTML=SVGS.CLOSE;remove.onclick=event=>{event.stopPropagation();deleteCapturedPhotoFromCamera(index);};
    wrapper.append(image,badge,remove);strip.append(wrapper);
  });
  strip.scrollLeft=strip.scrollWidth;
}

// Cắt giữa ảnh theo vùng khung ngắm object-fit: cover, rồi áp dụng zoom số.
function cameraVisibleCrop(width,height,viewWidth,viewHeight,zoom=1) {
  let cropWidth=width,cropHeight=height;
  if(viewWidth>0&&viewHeight>0){
    const ratio=viewWidth/viewHeight;
    if(width/height>ratio)cropWidth=height*ratio;
    else cropHeight=width/ratio;
  }
  const scale=Number.isFinite(zoom)&&zoom>1?zoom:1;
  cropWidth/=scale;cropHeight/=scale;
  return {x:(width-cropWidth)/2,y:(height-cropHeight)/2,width:cropWidth,height:cropHeight};
}

function triggerCustomCameraCapture() {
  const video=document.getElementById('customCameraVideo');if(!video||!customCameraStream||cameraUiState.captureBusy)return;
  if(!video.videoWidth||!video.videoHeight){triggerToast('Camera đang khởi động, vui lòng thử lại sau giây lát!','warning');video.play().catch(()=>{});return;}
  const session=cameraUiState.session,frame=cameraFrameOrientation(video),photoMetadata=createCameraPhotoMetadata(),canvas=document.createElement('canvas');
  photoMetadata.frame={...frame,nativeWidth:video.videoWidth,nativeHeight:video.videoHeight};
  cameraUiState.captureBusy=true;syncCameraViewport();
  const flash=document.getElementById('cameraFlashEffect');if(flash){flash.classList.add('flash-active');setTimeout(()=>flash.classList.remove('flash-active'),90);}
  canvas.width=frame.width;canvas.height=frame.height;
  try {
    const context=canvas.getContext('2d');if(!context)throw new Error('Canvas unavailable');
    context.translate(canvas.width/2,canvas.height/2);context.rotate(frame.rotation*Math.PI/180);
    context.drawImage(video,-video.videoWidth/2,-video.videoHeight/2,video.videoWidth,video.videoHeight);
    let output=canvas;
    const view=video.parentElement,visible=cameraVisibleCrop(canvas.width,canvas.height,view?.clientWidth,view?.clientHeight,cameraDigitalZoom);
    let region=visible;
    if(view&&view.clientWidth>0&&view.clientHeight>0){
      // Cắt thêm theo khung 4:3 / 16:9 đang hiện trên màn hình (cùng tâm với vùng nhìn thấy).
      const box=cameraFrameBox(view.clientWidth,view.clientHeight),fw=visible.width*box.width/view.clientWidth,fh=visible.height*box.height/view.clientHeight;
      region={x:visible.x+(visible.width-fw)/2,y:visible.y+(visible.height-fh)/2,width:fw,height:fh};
    }
    if(region.width<canvas.width-.01||region.height<canvas.height-.01){
      const crop=document.createElement('canvas');
      crop.width=Math.max(1,Math.round(region.width*cameraDigitalZoom));crop.height=Math.max(1,Math.round(region.height*cameraDigitalZoom));
      crop.getContext('2d').drawImage(canvas,region.x,region.y,region.width,region.height,0,0,crop.width,crop.height);output=crop;
    }
    output.toBlob(blob=>{
      if(session!==cameraUiState.session)return;
      cameraUiState.captureBusy=false;syncCameraViewport();
      if(!blob){triggerToast('Chưa tạo được ảnh, vui lòng chụp lại.','warning');return;}
      const file=new File([blob],'capture_'+photoMetadata.capturedAt+'.jpg',{type:'image/jpeg',lastModified:photoMetadata.capturedAt});cameraPhotoMetadata.set(file,photoMetadata);
      try{DevicePhotoSave.collect(file,{...DevicePhotoSave.currentContext(customCameraRequestIndex),capturedAt:photoMetadata.capturedAt});}catch(_){}
      customCameraPhotos.push(file);renderCustomCameraPreviewStrip();updateCustomCameraDoneBtn();
    },'image/jpeg',.92);
  }catch(_){cameraUiState.captureBusy=false;syncCameraViewport();triggerToast('Chưa tạo được ảnh, vui lòng chụp lại.','warning');}
}


    // Một số trình duyệt nhúng trên iPhone (mini-app, webview) bỏ qua playsinline: video camera tự nhảy sang trình phát toàn màn hình
    // của iOS ("TRỰC TIẾP", xoay ngang, tự dừng). Khi phát hiện, tắt camera tích hợp và chuyển sang camera hệ thống; nhớ lựa chọn cho các lần sau.
    const CAMERA_INLINE_BROKEN_KEY = 'tasco-camera-inline-broken';
    const cameraInlineBroken = () => { try { return localStorage.getItem(CAMERA_INLINE_BROKEN_KEY) === '1'; } catch (_) { return false; } };
    function openNativeCameraInput(requestIndex) {
      const fileInput = document.getElementById(`garageEvidenceInput_${requestIndex}`);
      if (!fileInput) return false;
      fileInput.setAttribute('capture', 'environment');
      fileInput.dataset.sourceType = 'camera';
      fileInput.click();
      fileInput.removeAttribute('capture');
      return true;
    }
    function handleCameraFullscreenTakeover(video) {
      try { if (video.webkitDisplayingFullscreen && video.webkitExitFullscreen) video.webkitExitFullscreen(); } catch (_) { /* bỏ qua */ }
      try { localStorage.setItem(CAMERA_INLINE_BROKEN_KEY, '1'); } catch (_) { /* bỏ qua */ }
      const requestIndex = customCameraRequestIndex;
      closeCustomCameraModal(false);
      triggerToast('Trình duyệt này không hiển thị được camera tích hợp. Đã chuyển sang camera của máy.', 'warning');
      setTimeout(() => openNativeCameraInput(requestIndex), 350);
    }

    async function openCustomCameraModal(requestIndex) {
      if (cameraInlineBroken() && openNativeCameraInput(requestIndex)) return;
      customCameraRequestIndex = requestIndex;
      customCameraPhotos = [];
      customCameraDeviceId = null; cameraDigitalZoom = 1; cameraLens.level = 1; cameraLens.zoomCaps = null;
      
      const activeCategoryText = document.getElementById('cameraActiveCategoryText');
      if (activeCategoryText) {
        const item = localActiveRequestedItems[requestIndex];
        activeCategoryText.textContent = `Đang chụp: ${item?.tenHangMuc || `Hạng mục ${requestIndex + 1}`}`;
      }
      
      renderCustomCameraPreviewStrip();
      updateCustomCameraDoneBtn();
      syncCameraNextButton();
      
      const modal = document.getElementById('customCameraModal');
      if (modal) modal.style.display = 'flex';
      onCustomCameraOpen();
      await startCustomCameraStream();
    }


    async function startCustomCameraStream(strictDevice = false) {
      stopCustomCameraStream();
      
      const video = document.getElementById('customCameraVideo');
      if (!video) return;
      
      video.setAttribute('playsinline', 'true');
      video.setAttribute('webkit-playsinline', 'true');
      video.setAttribute('autoplay', 'true');
      video.setAttribute('disablepictureinpicture', '');
      video.disablePictureInPicture = true;
      video.controls = false;
      video.muted = true;
      if (!video.fsGuard && typeof video.addEventListener === 'function') {
        video.fsGuard = true;
        video.addEventListener('webkitbeginfullscreen', () => handleCameraFullscreenTakeover(video));
      }

      const constraintOptions = [
        ...(customCameraDeviceId && customCameraFacingMode === 'environment' ? [{ video: { deviceId: { exact: customCameraDeviceId }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 24, max: 24 } }, audio: false }] : []),
        // Giới hạn 24 khung/giây: xem trước 30 khung/giây ở 1080p làm cảm biến, ISP và GPU nóng nhanh mà không cải thiện ảnh chụp.
        { video: { facingMode: customCameraFacingMode, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 24, max: 24 } }, audio: false },
        { video: { facingMode: customCameraFacingMode, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 24 } }, audio: false },
        { video: { facingMode: customCameraFacingMode }, audio: false },
        { video: true, audio: false }
      ];

      let stream = null;
      for (const option of constraintOptions) {
        if (strictDevice && !option.video.deviceId) break;
        try {
          stream = await navigator.mediaDevices.getUserMedia(option);
          if (stream) break;
        } catch (e) {
          console.warn('Camera constraint option failed:', option, e);
        }
      }

      if (!stream) {
        if (strictDevice) throw new Error('Không mở được ống kính đã chọn');
        triggerToast('Không thể kết nối camera. Chuyển sang trình chọn tệp mặc định!', 'warning');
        const fallbackRequestIndex=customCameraRequestIndex;
        closeCustomCameraModal(false);
        const fileInput = document.getElementById(`garageEvidenceInput_${fallbackRequestIndex}`);
        if (fileInput) {
          fileInput.setAttribute('capture', 'environment');
          fileInput.dataset.sourceType = 'camera';
          fileInput.click();
          fileInput.removeAttribute('capture');
        }
        return;
      }

      customCameraStream = stream;
      video.srcObject = stream;
      syncCameraViewport();
      await refreshCameraLensUI();

      try {
        await video.play();
      } catch (playErr) {
        console.warn('video.play() failed:', playErr);
      }

      setTimeout(() => {
        if (video.videoWidth === 0 || video.videoHeight === 0) {
          console.warn('Video stream width is 0, attempting video.play() retry...');
          video.play().catch(() => {});
        }
        // Fetch fresh real-time GPS in background AFTER camera is already displaying video smoothly
        prefetchGpsCoordinates();
      }, 500);

      if (customCameraTorchActive) {
        setTimeout(async () => {
          try {
            const track = customCameraStream.getVideoTracks()[0];
            if (track && track.getCapabilities) {
              const capabilities = track.getCapabilities();
              if (capabilities.torch) {
                await track.applyConstraints({ advanced: [{ torch: true }] });
              } else {
                customCameraTorchActive = false;
              }
            }
          } catch (e) {
            console.warn('Torch activation failed:', e);
          }
        }, 400);
      }
    }


    function stopCustomCameraStream() {
      if (customCameraStream) {
        customCameraStream.getTracks().forEach(track => track.stop());
        customCameraStream = null;
      }
      const video = document.getElementById('customCameraVideo');
      if (video) video.srcObject = null;
      
      // Reset torch active state & button UI styles
      customCameraTorchActive = false;
      const flashBtn = document.getElementById('btnToggleCameraFlash');
      if (flashBtn) {
        flashBtn.classList.remove('active');
        for (const property of ['color', 'background', 'border-color']) flashBtn.style.removeProperty(property);
      }
    }


    async function switchCustomCamera() {
      customCameraFacingMode = (customCameraFacingMode === 'environment') ? 'user' : 'environment';
      customCameraDeviceId = null; cameraDigitalZoom = 1; cameraLens.level = 1; cameraLens.zoomCaps = null;
      await startCustomCameraStream();
    }


    async function toggleCustomCameraTorch() {
      if (!customCameraStream) {
        triggerToast('Camera chưa hoạt động!', 'warning');
        return;
      }
      const track = customCameraStream.getVideoTracks()[0];
      if (!track) return;
      
      try {
        const capabilities = track.getCapabilities ? track.getCapabilities() : {};
        if (!capabilities.torch) {
          triggerToast('Đèn Flash không hỗ trợ trên camera này!', 'warning');
          return;
        }
        
        customCameraTorchActive = !customCameraTorchActive;
        await track.applyConstraints({
          advanced: [{ torch: customCameraTorchActive }]
        });
        
        const flashBtn = document.getElementById('btnToggleCameraFlash');
        if (flashBtn) {
          flashBtn.classList.toggle('active', customCameraTorchActive);
          for (const property of ['color', 'background', 'border-color']) flashBtn.style.removeProperty(property);
        }
      } catch (err) {
        console.error('Torch toggle failed:', err);
        triggerToast('Không điều khiển được đèn Flash trên thiết bị này!', 'warning');
      }
    }


    async function triggerCustomCameraFocus(event) {
      const video = document.getElementById('customCameraVideo');
      const container = video.parentElement;
      const ring = document.getElementById('cameraFocusRing');
      if (!container || !ring) return;
      
      const rect = container.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      
      ring.style.left = `${x}px`;
      ring.style.top = `${y}px`;
      
      if (customCameraFocusTimeout) {
        clearTimeout(customCameraFocusTimeout);
      }
      
      ring.classList.remove('active');
      void ring.offsetWidth; // Force layout reflow
      ring.classList.add('active');
      
      customCameraFocusTimeout = setTimeout(() => {
        ring.classList.remove('active');
        customCameraFocusTimeout = null;
      }, 1500);
      
      if (customCameraStream) {
        const track = customCameraStream.getVideoTracks()[0];
        if (track) {
          try {
            const capabilities = track.getCapabilities ? track.getCapabilities() : {};
            if (capabilities.focusMode && capabilities.focusMode.includes('continuous')) {
              await track.applyConstraints({
                advanced: [{ focusMode: 'continuous' }]
              });
            }
          } catch (e) {
            console.warn('Hardware focus failed:', e);
          }
        }
      }
    }


    function deleteCapturedPhotoFromCamera(index) {
      customCameraPhotos.splice(index, 1);
      renderCustomCameraPreviewStrip();
      updateCustomCameraDoneBtn();
    }


    function updateCustomCameraDoneBtn() {
      const btn = document.getElementById('btnSaveCustomCameraPhotos');
      if (btn) {
        btn.textContent = `Xong (${customCameraPhotos.length})`;
        btn.disabled = (customCameraPhotos.length === 0);
      }
    }


    async function closeCustomCameraModal(savePhotos = false) {
      // Bấm "Xong": lưu cả đợt ảnh về máy một lần (phải gọi ngay trong cú bấm để mở được hộp chia sẻ).
      if (savePhotos) { try { DevicePhotoSave.flush(); } catch (_) { /* bỏ qua */ } }
      if (!savePhotos && customCameraPhotos.length > 0) {
        const count = customCameraPhotos.length;
        const item = (customCameraRequestIndex !== null && typeof localActiveRequestedItems !== 'undefined') ? localActiveRequestedItems[customCameraRequestIndex] : null;
        const itemName = item?.tenHangMuc || (customCameraRequestIndex !== null ? `Hạng mục ${customCameraRequestIndex + 1}` : 'hạng mục này');
        
        const confirmExit = await showConfirmModal(
          'HỦY BỎ ẢNH ĐÃ CHỤP?',
          `Bạn đã chụp ${count} ảnh cho "${itemName}" nhưng chưa bấm "Xong". Thoát ngay bây giờ sẽ HỦY BỎ toàn bộ ${count} ảnh vừa chụp!`,
          'Hủy ảnh & Thoát',
          'Tiếp tục chụp'
        );
        
        if (!confirmExit) return;
      }

      if (!savePhotos) { try { DevicePhotoSave.discard(); } catch (_) { /* bỏ qua */ } }   // đã chọn huỷ ảnh: không lưu
      stopCustomCameraStream();
      
      const modal = document.getElementById('customCameraModal');
      if (modal) modal.style.display = 'none';
      onCustomCameraClose();
      if (savePhotos && customCameraPhotos.length > 0 && customCameraRequestIndex !== null) {
        await handleGarageEvidenceFiles(customCameraRequestIndex, customCameraPhotos, true);
      }
      
      customCameraRequestIndex = null;
      customCameraPhotos = [];
    }


/* ---------- Ống kính 0,5x / 1x / 2x ---------- */
function syncCameraLensButtons() {
  document.querySelectorAll('#cameraLensBar .camera-lens-btn').forEach(btn=>{
    const active=Number(btn.dataset.lens)===cameraLens.level;
    btn.classList.toggle('is-active',active);btn.setAttribute('aria-pressed',String(active));
  });
}

async function refreshCameraLensUI() {
  const bar=document.getElementById('cameraLensBar');if(!bar)return;
  const rear=customCameraFacingMode==='environment';
  const track=customCameraStream?.getVideoTracks?.()[0];
  let caps={};try{caps=track?.getCapabilities?.()||{};}catch(_){}
  cameraLens.zoomCaps=caps.zoom&&typeof caps.zoom==='object'?caps.zoom:null;
  if(rear&&!cameraLens.ultraWideId){
    try{
      const devices=await navigator.mediaDevices.enumerateDevices();
      const ultra=devices.find(d=>d.kind==='videoinput'&&/ultra|siêu rộng|sieu rong/i.test(d.label)&&!/front|trước|selfie/i.test(d.label));
      cameraLens.ultraWideId=ultra?.deviceId||null;
    }catch(_){}
  }
  const canUltra=Boolean(cameraLens.ultraWideId||(cameraLens.zoomCaps&&cameraLens.zoomCaps.min<=0.5));
  bar.hidden=!rear;
  const ultraBtn=bar.querySelector('[data-lens="0.5"]');if(ultraBtn)ultraBtn.hidden=!canUltra;
  syncCameraLensButtons();
}

async function setCameraLens(level) {
  if(!customCameraStream||cameraUiState.captureBusy)return;
  level=Number(level);if(![0.5,1,2].includes(level)||level===cameraLens.level)return;
  const hardware=value=>{
    const caps=cameraLens.zoomCaps;
    const track=customCameraStream?.getVideoTracks?.()[0];
    return track&&caps&&typeof track.applyConstraints==='function'?Promise.resolve().then(()=>track.applyConstraints({advanced:[{zoom:Math.max(caps.min,Math.min(caps.max,value))}]})).then(()=>true).catch(()=>false):Promise.resolve(false);
  };
  const previous=cameraLens.level,previousDigitalZoom=cameraDigitalZoom;cameraLens.level=level;cameraDigitalZoom=1;
  try{
    if(level===0.5){
      if(cameraLens.zoomCaps&&cameraLens.zoomCaps.min<=0.5){if(!await hardware(0.5))throw new Error('zoom');}
      else if(cameraLens.ultraWideId){customCameraDeviceId=cameraLens.ultraWideId;await startCustomCameraStream(true);}
      else throw new Error('no-ultra');
    }else{
      if(customCameraDeviceId){customCameraDeviceId=null;await startCustomCameraStream();}
      const stream=cameraLens.zoomCaps;
      if(level===2){
        if(stream&&stream.max>=2&&await hardware(2)){}
        else {if(stream&&!await hardware(1))throw new Error('zoom');cameraDigitalZoom=2;}
      }
      else if(stream&&!await hardware(1))throw new Error('zoom');
    }
  }catch(_){
    if(!customCameraStream&&customCameraDeviceId){customCameraDeviceId=null;await startCustomCameraStream();}
    cameraLens.level=previous;cameraDigitalZoom=previousDigitalZoom;
    triggerToast('Không thể chuyển ống kính trên thiết bị này.','warning');
  }
  syncCameraViewport();syncCameraLensButtons();
}

/* ---------- Chuyển sang hạng mục kế tiếp ---------- */
function cameraNextItemIndex() {
  const items=typeof localActiveRequestedItems!=='undefined'?localActiveRequestedItems:[];
  const current=customCameraRequestIndex;if(current===null||!items[current])return -1;
  const key=typeof gaGroupKey==='function'?gaGroupKey(items[current]):null;
  let firstEmpty=-1,firstAny=-1;
  for(let i=current+1;i<items.length;i++){
    if(key&&gaGroupKey(items[i])!==key)continue;
    if(firstAny<0)firstAny=i;
    if(firstEmpty<0&&!normalizeEvidenceImageUrls(items[i]).length)firstEmpty=i;
  }
  return firstEmpty>=0?firstEmpty:firstAny;
}

function syncCameraNextButton() {
  const button=document.getElementById('btnCameraNextItem');if(!button)return;
  const next=cameraNextItemIndex();button.disabled=next<0;
  const name=next>=0?localActiveRequestedItems[next]?.tenHangMuc:'';
  button.title=next>=0?'Chuyển sang: '+(name||'Hạng mục '+(next+1)):'Đây là hạng mục cuối';
}

async function goToNextCameraItem() {
  const next=cameraNextItemIndex();
  if(next<0){triggerToast('Đây là hạng mục cuối của nhóm này.','info');return;}
  const previousIndex=customCameraRequestIndex,photos=customCameraPhotos;
  try{DevicePhotoSave.flush();}catch(_){}   // chuyển hạng mục = xong đợt ảnh này: lưu về máy một lần
  if(photos.length&&previousIndex!==null){
    customCameraPhotos=[];renderCustomCameraPreviewStrip();updateCustomCameraDoneBtn();
    try{await handleGarageEvidenceFiles(previousIndex,photos,true);}catch(err){console.error(err);triggerToast('Chưa lưu được ảnh vừa chụp.','error');}
  }
  customCameraRequestIndex=next;
  const label=document.getElementById('cameraActiveCategoryText');
  if(label)label.textContent='Đang chụp: '+(localActiveRequestedItems[next]?.tenHangMuc||'Hạng mục '+(next+1));
  syncCameraNextButton();
}


/* ---------- Xem trước watermark ngay trong khung hình ---------- */
let cameraWatermarkTimer=null;
function updateCameraWatermarkPreview() {
  const node=document.getElementById('cameraWatermarkPreview');if(!node)return;
  const lines=cameraWatermarkLines(cameraLocationState.latest,Date.now(),'camera');
  node.replaceChildren(...lines.map(text=>{const row=document.createElement('div');row.textContent=text;return row;}));
}
function startCameraWatermarkPreview() {
  stopCameraWatermarkPreview();updateCameraWatermarkPreview();
  cameraWatermarkTimer=setInterval(updateCameraWatermarkPreview,1000);
}
function stopCameraWatermarkPreview() {if(cameraWatermarkTimer){clearInterval(cameraWatermarkTimer);cameraWatermarkTimer=null;}}
