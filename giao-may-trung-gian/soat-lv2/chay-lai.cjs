// Chạy lại luật mới trên các mục "cần soát" cũ. Đọc JSON từ stdin: [{so,k,nhan,vao}], in bảng trước/sau.
// Chỉ đọc, không ghi gì. nhan: that (lệch thật, phải còn), sai (báo sai, phải hết), nham (ảnh/xe nhầm, phải còn
// nhưng đúng lý do), chua (chưa đọc được, mục phụ), chua_bb (chưa đọc được, mục bắt buộc), khong_ro (chưa rõ).
const S = require('./soat-lv2-dung-sai.js');
const P = (ten, r, batBuoc) => Object.assign({ ten, batBuoc: !!batBuoc }, r);
const xet = {
  giu: () => ({ st: 'soat', ghi: ['luật giữ nguyên'] }),
  gplx_diem: (v) => S.gplxConHieuLuc(v.text) === true ? { st: 'ok', ghi: [] } : { st: 'soat', ghi: ['chưa thấy trạng thái'] },
  gplx_anh: (v) => S.hangCoTrong(v.heThong, v.anh) ? { st: 'ok', ghi: [] } : { st: 'soat', ghi: ['lệch hạng'] },
  dk_anh: (v) => S.ketLuan([
    v.hieuLucTu && P('hiệu lực từ', v.hieuLucTu[1] ? S.ngayGan(v.hieuLucTu[0], v.hieuLucTu[1]) : { kq: 'chua' }),
    v.hieuLucDen ? P('hiệu lực đến', v.hieuLucDen[1] ? S.ngayGan(v.hieuLucDen[0], v.hieuLucDen[1]) : { kq: 'chua' })
      : (!v.hieuLucTu ? P('hiệu lực', { kq: 'khop' }) : null),
    P('số tem', v.tem && v.tem[1] ? S.soMaIn(v.tem[0], v.tem[1], 'tem') : { kq: 'chua', ghi: 'chưa đọc được số tem' })
  ].filter(Boolean), true),
  dk_xe: (v) => {
    const p = [];
    if (v.bien) p.push(P('biển số', S.nhamBienSoVoiSoMay(v.bien[1], v.may && v.may[0]) ? { kq: 'chua', ghi: 'ảnh đọc nhầm số máy vào ô biển số' }
      : (S.chuanMa(v.bien[0]) === S.chuanMa(v.bien[1]) ? { kq: 'khop' } : { kq: 'lech' })));
    if (v.khung) p.push(P('số khung', S.soMaIn(v.khung[0], v.khung[1], 'so_khung')));
    if (v.may) p.push(P('số máy', S.soMaIn(v.may[0], v.may[1], 'so_may')));
    return S.ketLuan(p, true);
  },
  cavet: (v) => {
    if (v.khung && v.may && S.laMaXeMay(v.khung[1], v.may[1])) return { st: 'soat', ghi: ['ảnh cà vẹt là của xe máy, lấy nhầm ảnh: đọc lại ảnh cà vẹt khác'] };
    const p = [];
    if (v.chuXe) p.push(P('chủ xe', S.chuXe(v.chuXe[0], v.chuXe[1])));
    if (v.khung) p.push(P('số khung', S.soMaIn(v.khung[0], v.khung[1], 'so_khung')));
    if (v.may) p.push(P('số máy', S.soMaIn(v.may[0], v.may[1], 'so_may')));
    return S.ketLuan(p, true);
  },
  lop: (v) => S.ketLuan([P('cỡ lốp', S.soLop(v.dk, v.docs))], false),
  tbtn_thoigian: (v) => S.ketLuan([P('ngày giờ', S.ngayGioGan(v.gio[0], v.gio[1])), P('địa điểm', S.diaDiemKhop(v.diaDiem[0], v.diaDiem[1]))], true),
  tbtn_giayto: (v) => {
    if (v.bien && S.laXeBenKia(v.bien[1], v.bien[0], v.loiKhai)) return { st: 'soat', ghi: ['TBTN đọc nhầm xe bên kia: đọc lại theo xe ' + v.bien[0]] };
    const dk = v.dangKiem[1] && S.laSoGcn(v.dangKiem[1], v.gcn) ? { kq: 'chua', ghi: 'khách ghi số GCN vào ô đăng kiểm' } : S.soMaTay(v.dangKiem[0], v.dangKiem[1]);
    const gp = S.soMaTay(v.gplx[0], v.gplx[1]);
    let hang = null;
    if (v.hang) {
      const a = S.chuanMa(v.hang[0]), b = S.chuanMa(v.hang[1]);
      hang = a === b ? { kq: 'khop' } : (v.gplxAnhKhop && a.indexOf(b) === 0 ? { kq: 'gan', ghi: 'TBTN ghi ' + b + ', ảnh GPLX khớp ' + a } : { kq: 'lech' });
    }
    const p = [P('số GPLX', gp), P('số đăng kiểm', dk), P('biển số', S.chuanMa(v.bien[0]) === S.chuanMa(v.bien[1]) ? { kq: 'khop' } : { kq: 'lech' })];
    if (hang) p.push(P('hạng GPLX', hang));
    const r = S.ketLuan(p, true);
    const coGiay = [gp, dk].some((x) => x.kq === 'khop' || x.kq === 'gan');
    if (r.st === 'ok' && !coGiay) return { st: 'soat', ghi: r.ghi.concat(['chưa xác nhận được GPLX hay đăng kiểm trên TBTN']) };
    return r;
  },
  tbtn_dienbien: (v) => S.ketLuan([P('nguyên nhân', S.nguyenNhanKhop(v.nguyenNhan[0], v.nguyenNhan[1]), true)], true),
  tbtn_ky: (v) => {
    if (v.bien && S.laXeBenKia(v.bien[1], v.bien[0], v.loiKhai)) return { st: 'soat', ghi: ['TBTN đọc nhầm xe bên kia'] };
    return S.ketLuan([
      P('người ký', S.nguoiKy(v.ky, v)),
      P('chữ ký', { kq: v.coChuKy ? 'khop' : 'lech' }),
      P('biển số', S.chuanMa(v.bien[0]) === S.chuanMa(v.bien[1]) ? { kq: 'khop' } : { kq: 'lech' })
    ], true);
  }
};
let raw = ''; process.stdin.on('data', (c) => (raw += c)).on('end', () => {
  const ds = JSON.parse(raw), dem = { truoc: ds.length, sau: 0 }, theoNhan = {}, loi = [];
  const dong = ds.map((m) => {
    const f = m.vao.giu ? xet.giu : xet[m.k];
    const r = f(m.vao);
    if (r.st === 'soat') dem.sau++;
    const t = (theoNhan[m.nhan] = theoNhan[m.nhan] || { truoc: 0, sau: 0 }); t.truoc++; if (r.st === 'soat') t.sau++;
    if ((m.nhan === 'that' || m.nhan === 'nham' || m.nhan === 'chua_bb') && r.st !== 'soat') loi.push('MẤT mục phải giữ: ' + m.so + ' ' + m.k);
    if (m.nhan === 'sai' && r.st === 'soat') loi.push('còn báo sai: ' + m.so + ' ' + m.k + ' | ' + r.ghi.join('; '));
    return [m.so, m.k, m.nhan, r.st, r.ghi.join('; ')].join(' | ');
  });
  console.log(dong.join('\n'));
  console.log('\nTỔNG:', JSON.stringify(dem));
  console.log('THEO NHÃN:', JSON.stringify(theoNhan));
  console.log(loi.length ? loi.join('\n') : 'Không mất mục lệch thật nào, không còn mục báo sai nào.');
});
