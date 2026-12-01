function inspectionRegisterIcon(name) {
  const paths={
    plus:'<path d="M12 5v14M5 12h14"/>',
    folder:'<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>',
    check:'<path d="m5 12.5 4.5 4.5L19 7"/>',
    fileCheck:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="m9 14.5 2 2 4-4"/>',
    image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m21 15-5-5L5 21"/>',
    car:'<path d="M4.6 16.4V13a3 3 0 0 1 .4-1.5l1.8-3.6A2 2 0 0 1 8.6 6.8h6.8a2 2 0 0 1 1.8 1.1l1.8 3.6a3 3 0 0 1 .4 1.5v3.4"/><path d="M3.6 16.4h16.8"/><circle cx="7.6" cy="17.7" r="1.5"/><circle cx="16.4" cy="17.7" r="1.5"/>'
  };
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||''}</svg>`;
}

function inspectionCreatorInitials(name) {
  const parts=String(name||'').trim().split(/\s+/).filter(Boolean);
  if(!parts.length) return '—';
  if(parts.length===1) return parts[0].slice(0,2).toUpperCase();
  return (parts[0][0]+parts[parts.length-1][0]).toUpperCase();
}

function renderInspectionRegisterPage() {
  const metrics=[
    {key:'all',id:'lblTotalCases',label:'Tổng hồ sơ',tone:'gold',icon:'folder',foot:'trong tổng số hồ sơ'},
    {key:'pending',id:'lblPendingCases',label:'Chờ giám định',tone:'amber',icon:'clock',foot:'đang chờ Garage cập nhật'},
    {key:'completed',id:'lblCompletedCases',label:'Đã giám định',tone:'green',icon:'check',foot:'đã có kết quả giám định'}
  ];
  const metricCards=metrics.map((metric,index)=>`<button type="button" class="claims-metric-card inspection-metric inspection-metric--${metric.tone}" data-inspection-filter="${metric.key}" aria-pressed="${index===0?'true':'false'}" onclick="setInspectionFilter('${metric.key}')"><span class="claims-metric-head"><span class="claims-metric-icon">${inspectionRegisterIcon(metric.icon)}</span><span class="claims-metric-label">${metric.label}</span></span><span class="claims-metric-value-row"><strong class="claims-metric-value" id="${metric.id}">0</strong><span class="claims-metric-unit">hồ sơ</span></span><span class="claims-metric-foot"><strong data-inspection-share>0%</strong> ${metric.foot}</span><span class="claims-metric-track" aria-hidden="true"><i style="--metric-progress:0%"></i></span></button>`).join('');
  return `<section class="inspection-page">
    <header class="inspection-hero"><div class="inspection-hero-copy"><span class="inspection-eyebrow">${inspectionRegisterIcon('folder')}Hồ sơ giám định</span><h1>Quản lý hồ sơ giám định</h1><p>Theo dõi tiến độ ảnh tổn thất từ Garage và kết quả giám định của từng hồ sơ.</p></div>${hasUserPermission('list','add')?`<div class="inspection-hero-actions"><button type="button" class="btn-premium inspection-create" onclick="navigateHeaderTab('create')">${inspectionRegisterIcon('plus')}<span>Tạo hồ sơ giám định</span></button></div>`:''}</header>
    <div class="inspection-metrics" role="group" aria-label="Lọc nhanh hồ sơ theo trạng thái">${metricCards}</div>
    <div class="inspection-register"><div class="transfer-register-toolbar inspection-toolbar">
      <div class="transfer-register-search">${transferRegisterIcon('search')}<input id="caseSearchInput" class="input-premium" type="search" aria-label="Tìm hồ sơ giám định" autocomplete="off" placeholder="Tìm biển số, Garage, người tạo…" oninput="debouncedExecuteUIRenderCasesTable()"><button type="button" class="transfer-search-clear" aria-label="Xóa tìm kiếm" hidden onclick="clearInspectionSearch()">${transferRegisterIcon('close')}</button></div>
      <select id="inspectionStatusFilter" data-premium-select class="input-premium" aria-label="Lọc trạng thái hồ sơ giám định" onchange="setInspectionFilter(this.value)"><option value="all">Tất cả trạng thái</option><option value="pending">Chờ giám định</option><option value="completed">Đã giám định</option></select>
      <div class="transfer-register-controls"><span class="transfer-register-result" role="status" aria-live="polite"><strong id="casePaginationRange">0–0</strong> / <span id="casePaginationTotal">0</span> hồ sơ</span><select id="inspectionPerPage" data-premium-select class="input-premium" aria-label="Số hồ sơ giám định mỗi trang" onchange="setInspectionPerPage(this.value)">${[10,20,50].map(n=>`<option value="${n}" ${activeCasePerPage===n?'selected':''}>${n}/trang</option>`).join('')}</select><div id="casePaginationControls"></div></div>
    </div><div class="transfer-register-table-shell inspection-table-shell"><table class="p-table inspection-table"><colgroup><col class="inspection-col-status"><col class="inspection-col-vehicle"><col class="inspection-col-creator"><col class="inspection-col-date"><col class="inspection-col-evidence"><col class="inspection-col-actions"></colgroup><thead><tr><th scope="col">Trạng thái</th><th scope="col">Phương tiện &amp; Garage</th><th scope="col">Người tạo</th><th scope="col">Ngày khởi tạo</th><th scope="col">Tiến độ ảnh</th><th scope="col">Thao tác</th></tr></thead><tbody id="tblCasesBodyContainer"></tbody></table></div></div>
  </section>`;
}

function updateInspectionSummary(total,pending,completed) {
  const counts={all:total,pending,completed};
  document.querySelectorAll('[data-inspection-filter]').forEach(card=>{
    const key=card.dataset.inspectionFilter,count=counts[key],share=total?Math.round(count/total*100):0;
    card.setAttribute('aria-pressed',String(activeCaseFilter===key));
    card.setAttribute('aria-label',card.querySelector('.claims-metric-label').textContent+': '+count+' hồ sơ');
    card.querySelector('[data-inspection-share]').textContent=share+'%';card.querySelector('.claims-metric-track i').style.setProperty('--metric-progress',share+'%');
  });
  const select=document.getElementById('inspectionStatusFilter');
  if(select){
    const labels={all:'Tất cả trạng thái',pending:'Chờ giám định',completed:'Đã giám định'};
    [...select.options].forEach(option=>{const text=labels[option.value]+' · '+counts[option.value];if(option.textContent!==text)option.textContent=text;});
    select.value=activeCaseFilter;const widget=adminSelectWidgets.get(select);if(widget)refreshAdminSelect(widget);
  }
  const clear=document.querySelector('.inspection-register .transfer-search-clear');if(clear)clear.hidden=!document.getElementById('caseSearchInput')?.value;
}

function renderInspectionPages(page,totalPages) {
  const pages=new Set([1,totalPages]);
  for(let p=Math.max(1,Math.min(page-1,totalPages-2));p<=Math.min(totalPages,Math.max(page+1,3));p++)pages.add(p);
  let previous=0,buttons='';
  [...pages].sort((a,b)=>a-b).forEach(p=>{if(p-previous>1)buttons+='<span class="transfer-page-gap" aria-hidden="true">…</span>';buttons+=`<button type="button" class="transfer-page" aria-label="Trang ${p}" ${p===page?'aria-current="page"':''} onclick="navigateInspectionPage(${p})">${p}</button>`;previous=p;});
  return `<nav class="transfer-register-pages" aria-label="Phân trang hồ sơ giám định"><button type="button" class="transfer-page" aria-label="Trang trước" ${page===1?'disabled':''} onclick="navigateInspectionPage(${page-1})">${transferRegisterIcon('left')}</button>${buttons}<button type="button" class="transfer-page" aria-label="Trang sau" ${page===totalPages?'disabled':''} onclick="navigateInspectionPage(${page+1})">${transferRegisterIcon('right')}</button></nav>`;
}

function renderInspectionRows(entries) {
  const user=firebase.auth().currentUser,isAdmin=String(activeUserProfile?.role||'').trim().toLowerCase()==='admin';
  return entries.map(([key,item])=>{
    const jsKey=escapeAttributeData(JSON.stringify(key)),plate=String(item.bienSo||'Chưa có biển số'),jsPlate=escapeAttributeData(JSON.stringify(plate));
    const done=item.trangThai===STATUS_COMPLETED,canManage=isAdmin||item.nguoiTao?.uid===user?.uid;
    const date=formatCaseTimestamp(item.createdAt);
    const required=Array.isArray(item.hangMucYeuCauAnh)?item.hangMucYeuCauAnh:Object.values(item.hangMucYeuCauAnh||{}),complete=required.filter(row=>normalizeEvidenceImageUrls(row).length>0).length;
    const total=required.length,images=Number(item.soLuongAnh||0),full=total>0&&complete===total,percent=total?Math.round(complete/total*100):0;
    const evidenceTone=full?'is-complete':(complete>0?'is-partial':'is-empty');
    const creator=String((item.nguoiTao&&(item.nguoiTao.tenHienThi||item.nguoiTao.email))||'—');
    const action=(label,icon,handler,tone='',withText=true)=>`<button type="button" class="inspection-action ${tone}" title="${label}" aria-label="${label} · ${escapeAttributeData(plate)}" onclick="event.stopPropagation();${handler}">${icon}${withText?`<span class="inspection-action-text">${label}</span>`:''}</button>`;
    return `<tr class="inspection-row inspection-row--${done?'done':'pending'}" data-case-id="${escapeAttributeData(key)}" onclick="openInspectionDetail(${jsKey})">
      <td class="inspection-cell-status"><span class="inspection-status inspection-status--${done?'done':'pending'}"><i aria-hidden="true"></i><span>${done?'Đã giám định':'Chờ giám định'}</span></span></td>
      <td class="inspection-cell-vehicle"><div class="inspection-vehicle"><span class="inspection-avatar" aria-hidden="true">${inspectionRegisterIcon('car')}</span><div class="inspection-vehicle-copy"><div class="inspection-plate-line"><button type="button" class="inspection-plate" onclick="event.stopPropagation();openInspectionDetail(${jsKey})">${escapeHtmlOutput(plate)}</button>${full?`<span class="inspection-evidence-complete" title="Đã có ảnh cho tất cả hạng mục" aria-label="Đã có ảnh cho tất cả hạng mục">${inspectionRegisterIcon('check')}</span>`:''}</div><span class="inspection-garage" title="${escapeAttributeData(item.tenGara||'Chưa xác định Garage')}">${escapeHtmlOutput(item.tenGara||'Chưa xác định Garage')}</span></div></div></td>
      <td class="inspection-cell-creator"><div class="inspection-creator"><span class="inspection-creator-avatar" aria-hidden="true">${escapeHtmlOutput(inspectionCreatorInitials(creator))}</span><span class="inspection-creator-name" title="${escapeAttributeData(creator)}">${escapeHtmlOutput(creator)}</span></div></td>
      <td class="inspection-cell-date"><div class="inspection-date"><span>${escapeHtmlOutput(date.date)}</span><small>${inspectionRegisterIcon('clock')}${escapeHtmlOutput(date.time)}</small></div></td>
      <td class="inspection-cell-evidence"><div class="inspection-evidence ${evidenceTone}"><span class="inspection-evidence-ring" style="--ring-progress:${percent}%" role="progressbar" aria-label="Hạng mục đã có ảnh" aria-valuenow="${complete}" aria-valuemin="0" aria-valuemax="${total||1}"><b>${total?percent+'%':'—'}</b></span><span class="inspection-evidence-copy"><strong>${total?`${complete}/${total} hạng mục`:'Chưa yêu cầu hạng mục'}</strong><small>${images?`${images} ảnh hiện trường`:'Chưa có ảnh'}</small></span></div></td>
      <td class="inspection-cell-actions"><div class="inspection-actions">${action('Garage',transferRegisterIcon('open'),`navigateToCase(${jsKey})`,'',false)}${action('Kết quả',inspectionRegisterIcon('fileCheck'),`openInspectionDetail(${jsKey})`,'inspection-action--result')}${canManage?action('Sửa hồ sơ',transferRegisterIcon('edit'),`triggerEditCaseFlow(${jsKey})`,'inspection-action--edit',false):''}${canManage?action('Xóa hồ sơ',transferRegisterIcon('trash'),`triggerDestructiveDeleteCase(${jsKey},${jsPlate})`,'inspection-action--danger',false):''}</div></td>
    </tr>`;
  }).join('');
}

function setInspectionFilter(value) {setCaseFilter(value);document.getElementById('inspectionStatusFilter')?.parentElement.querySelector('.admin-select-trigger')?.focus({preventScroll:true});}

function setInspectionPerPage(value) {setCasePerPage(Number(value));document.getElementById('inspectionPerPage')?.parentElement.querySelector('.admin-select-trigger')?.focus({preventScroll:true});}

function navigateInspectionPage(page) {setCasePage(page);document.querySelector('#casePaginationControls [aria-current="page"]')?.focus({preventScroll:true});}

function clearInspectionSearch() {clearTimeout(debounceCaseTimeout);const input=document.getElementById('caseSearchInput');if(input){input.value='';input.focus({preventScroll:true});}activeCasePage=1;executeUIRenderCasesTable();}
