Giảm báo sai trong bản soát LV2 (extension TPAX trên máy trung gian DESKTOP-C297LUE).

Thư mục: D:\TPAX-Tro-ly-extension-v1.35.72\extension (soat-lv2.js, soat-lv2-luat.js, phần gọi agy/Antigravity).
Kèm theo (repo huyho711997-lgtm/giam-dinh-xe, nhánh claude/project-thread-es62lr, thư mục giao-may-trung-gian/soat-lv2/):
- soat-lv2-dung-sai.js: bộ so khớp có dung sai, hàm thuần, script thường, dùng qua globalThis.SoatDungSai.
- tests/soat-lv2-dung-sai.test.cjs: 13 test (node --test), số liệu giả cùng kiểu lỗi đã gặp.
- chay-lai.cjs: chạy luật mới trên các mục cần soát cũ (đọc JSON từ stdin, chỉ đọc).

Ràng buộc bắt buộc:
- KHÔNG sửa, đăng ký lại hay gỡ gia-han-phien.js, không đụng dòng đăng ký của nó trong manifest.json.
- Không viết bộ luật thứ hai: sửa ngay trong các hàm luật của soat-lv2-luat.js, gọi SoatDungSai.
- Giữ nguyên định dạng tpax_catalog soat:<so_hs> (v:1, at, trinh, du, muc[].{k,t,st,ly_do}, anh, loi, ai, lop_doc...). Chỉ thêm, không đổi tên trường.
- KHÔNG làm yếu các luật đang bắt lệch thật: phi (đóng phí sau hạn), tre (>5 ngày giảm trừ 10%), mdsd, dkbs, bs02, gplx_hang (khối lượng toàn bộ xe tải), cavet chủ xe khác người được bảo hiểm, số khung/số máy đảo ký tự hoặc hụt đuôi.
- Không ghi lên TPAX, không sửa dữ liệu hồ sơ. Thử chỉ bằng lệnh soat_lv2 (ghi soat:) cho hồ sơ còn chờ duyệt.
- Tăng số phiên bản manifest.json; node --check mọi file JS đã sửa, JSON.parse manifest; chạy đủ test cũ của extension + test mới.
- Sao lưu bản hiện tại (thư mục sao-luu-<phiên bản>) trước khi chép đè. Cập nhật cả I:\TPAX-Tro-ly-extension-v1.35.72 nếu ổ I: đang kết nối.

1. Nạp bộ dung sai
- Chép soat-lv2-dung-sai.js vào extension/. Nạp nó TRƯỚC soat-lv2-luat.js ở mọi nơi soat-lv2-luat.js được nạp (importScripts trong service worker, hoặc thẻ script/manifest content_scripts — làm đúng cách file luật đang được nạp, không đổi cách nạp file khác).
- Chép tests/soat-lv2-dung-sai.test.cjs vào thư mục test của extension, sửa đường dẫn require nếu cần.

2. AI Antigravity (lỗi cả 10/10 lần)
Nguyên nhân A (3 lần sáng 30/12, ai.ly_do "agy không có mô hình tên này", ai.app = "gpt-6-luna"): bước soát lấy thẳng tên mô hình app chọn cho phần AI (mô hình GPT) đưa cho agy, trong khi agy chỉ có các mô hình gemini-*/claude-* (ai.co). Sửa: trước khi gọi agy, chọn mô hình bằng SoatDungSai.chonMoHinh(tenMuon, danhSachTuAgyModels, 'gemini-4-carbon-medium'); tên không có thì dùng mặc định và ghi ai.doi_mo_hinh = ly_do, không báo lỗi. Cache danh sách `agy models` 1 giờ.
Nguyên nhân B (7 lần từ chiều 30/12, "print timeout after 3m20s", DEADLINE_EXCEEDED, retryable false): một lần gọi agy --print gửi cả bộ ảnh hồ sơ (6 nhóm, 14–22 ảnh) với effort high cho gemini-4-carbon-high; agy cắt ở 200 giây. Sửa theo thứ tự:
  a) Phần AI soát tổng thể KHÔNG gửi lại ảnh. Gửi văn bản: các mục muc[] đã có (k, st, ly_do) và giá trị đã đọc. Chỉ đính kèm ảnh của các mục đang st='soat', tối đa 4 ảnh, cạnh dài tối đa 1280 px, JPEG ~80.
  b) effort 'medium' cho bước này (giữ high chỉ khi người dùng chọn rõ ở cài đặt).
  c) Giới hạn thời gian riêng 150 giây do extension tự đếm (không dựa vào giới hạn của agy). Quá giờ: thử lại 1 lần với effort 'low' và chỉ phần văn bản; vẫn lỗi thì ghi ai.ly_do ngắn ("AI quá giờ, đã thử lại 1 lần") và KHÔNG đổi st các mục luật.
  d) Nếu agy có cờ đặt thời gian print (xem `agy --help`), đặt bằng giới hạn ở c) + 10 giây. Không có thì bỏ qua.
  e) Đọc phần trả lời dở (partial) nếu có JSON hợp lệ; không có thì coi như lỗi.
  f) Ghi ai.thoi_gian_ms và ai.so_anh vào soat: để lần sau so được.

3. Lấy nhầm ảnh
- Cỡ lốp (lop): đổi luật sang SoatDungSai.soLop(coLopDangKiem, lop_doc, NHOM_LOP). NHOM_LOP mặc định ['TPAX/GTTL/18'] (Thông số lốp). Kiểm trên TPAX xem TPAX/GTTL/58 là nhóm gì; nếu là Thông số lốp/Toàn cảnh có lốp thì thêm vào. TPAX/GTTL/16 (Số máy) chỉ được dùng để xác nhận khớp, lệch từ nhóm này thì bỏ. Hai lần đọc khác nhau trên cùng ảnh, hoặc cỡ lốp xe con trên xe tải (đăng kiểm dạng 7.50-16, 11.00-20) thì bỏ cách đọc đó. Không còn cách đọc hợp lệ: st='ok', ly_do "Chưa so được cỡ lốp: <lý do>".
- Cà vẹt (cavet): nếu SoatDungSai.laMaXeMay(soKhungAnh, soMayAnh) trên hồ sơ ô tô thì bỏ ảnh đó, đọc ảnh cà vẹt còn lại của nhóm dkx. Hết ảnh thì st='soat', ly_do "Ảnh cà vẹt là của xe máy, có thể lấy nhầm ảnh".
- TBTN nhiều xe (tbtn_giayto, tbtn_ky): sửa lời nhắc AI đọc TBTN: trả về danh sách mọi xe ghi trên TBTN (biển, loại xe, người lái, số GPLX, số đăng kiểm, người ký) thay vì một xe. Luật chọn xe có biển gần biển TPAX nhất (khoangCach ≤ 1, '?' khớp mọi ký tự). Nếu xe AI chọn là xe bên kia (SoatDungSai.laXeBenKia) thì st='soat', ly_do "TBTN đọc nhầm xe bên kia, cần đọc lại theo xe <biển>".
- Số tem đăng kiểm (dk_anh, 8/10 lần "chưa đọc được"): đọc số tem riêng: lấy ảnh nhóm Tem đăng kiểm và ảnh Giấy chứng nhận kiểm định ở độ phân giải gốc (không thu nhỏ), hỏi riêng 1 câu "số sê-ri tem". Số tem là sê-ri tem kiểm định (dạng XA-0123456), không phải số phiếu.

4. Luật so quá cứng (thay phép so bằng hàm dung sai; kết luận mục bằng SoatDungSai.ketLuan)
Quy tắc chung: một phần lệch thì mục cần soát. Không phần nào lệch và có phần khớp thì hợp lệ, ghi chú phần gần khớp/chưa đọc được vào ly_do. Không phần nào so được: cần soát với mục bắt buộc (tbtn_giayto, tbtn_dienbien phần nguyên nhân, dk_xe, dk_anh khi cả hiệu lực lẫn tem đều không đọc được, gplx_hang), hợp lệ kèm ghi chú với mục phụ (lop, người ký khi đã có chữ ký và khớp biển).
- tbtn_giayto: số GPLX, số đăng kiểm, biển số viết tay so bằng soMaTay (gộp ký tự dễ nhầm R/B, O/0..., '?' khớp mọi ký tự, chịu lệch 1 ký tự với mã ≤ 8, 2 ký tự với mã ≥ 9). Ô số đăng kiểm ghi số GCN (laSoGcn, so với GCN trên TPAX) thì phần đăng kiểm = chưa so, ghi "khách ghi số GCN vào ô đăng kiểm", không phải lệch. Hạng TBTN là tiền tố hạng TPAX (C với C1) mà ảnh GPLX đã khớp thì gần khớp. Phải xác nhận được ít nhất GPLX hoặc đăng kiểm, không thì cần soát. Bỏ câu "số đăng kiểm: chưa đọc được trên ảnh đăng kiểm để so" khỏi lý do cần soát (chỉ ghi chú).
- dk_anh: hiệu lực từ/đến lệch đúng 1 ngày là gần khớp (ngayGan). Chưa đọc được số tem mà hiệu lực khớp thì hợp lệ, ghi chú "chưa đọc được số tem".
- dk_xe và cavet: số khung/số máy so bằng soMaIn: chỉ chấp nhận thừa/thiếu đúng 1 ký tự (VIN đọc ra 18 ký tự, CANNN/CANN). Thay ký tự khác, đảo ký tự (FA/AF), hụt đuôi vẫn là lệch. Ô biển số trên ảnh không đúng dạng biển mà giống số máy (nhamBienSoVoiSoMay) thì phần biển số = chưa so, ghi "ảnh đọc nhầm số máy vào ô biển số". Chủ xe dùng chuXe: AI đọc nhiều tên thì mọi tên phải khớp (không nới).
- tbtn_thoigian: ngày giờ bằng ngayGioGan (cùng ngày, lệch ≤ 30 phút là gần khớp; khác ngày vẫn lệch). Địa điểm bằng diaDiemKhop (cùng tỉnh sau khi quy tên tỉnh cũ về tên mới 2025, có chung ít nhất một địa danh dưới cấp tỉnh, so không dấu và bỏ khoảng trắng).
- tbtn_dienbien: chỉ xét nguyên nhân (nguyenNhanKhop: lời kể dài chứa ≥ 60% từ khoá của dòng ngắn TPAX, hoặc cùng nhắc một biển xe bên kia). Nơi xảy ra chỉ xét ở tbtn_thoigian, không báo hai lần.
- tbtn_ky: người ký bằng nguoiKy, hợp lệ khi là người lái, chủ xe hoặc người được bảo hiểm (tên so không dấu, lệch ≤ 2 ký tự).
- gplx_diem: trạng thái "Đang hoạt động", "Đang sử dụng", "Còn hiệu lực" đều là còn hiệu lực (gplxConHieuLuc).
- gplx_anh: hạng hệ thống có trong danh sách hạng trên ảnh ("A, C1" chứa "C1") là khớp (hangCoTrong).

5. Kiểm lại
- Chạy test mới + toàn bộ test cũ.
- Chạy luật mới trên 10 bản soat: gần nhất trong tpax_catalog (CHỈ ĐỌC, không ghi đè soat: cũ), đếm số mục cần soát trước/sau, và kiểm các mục phải còn: phi đóng phí sau hạn (2 hồ sơ), tre khai báo trễ 20 ngày (1 hồ sơ), mdsd/dkbs/bs02 (hồ sơ đăng kiểm ghi kinh doanh vận tải), gplx_hang (xe tải chưa đọc được khối lượng), cavet chủ xe khác người được bảo hiểm (2 hồ sơ, một hồ sơ chủ xe là công ty vận tải), dk_xe/cavet số máy hụt đuôi hoặc đảo FA/AF (2 hồ sơ), địa điểm TBTN khác tỉnh / khác tuyến đường (2 hồ sơ). Số dự kiến: 57 xuống khoảng 26, không mục nào trong danh sách phải-còn bị mất. Dùng chay-lai.cjs: dựng JSON [{so,k,nhan,vao}] từ các mục st='soat' (xem các hàm xet trong file để biết vao cần gì), đưa vào stdin.
- Sau đó gửi 1 lệnh soat_lv2 cho một hồ sơ đang chờ duyệt để thử AI không còn quá giờ (xem ai.thoi_gian_ms).
- Xong thì nhắc: brave://extensions bấm Tải lại ở extension TPAX, rồi F5 tab claim.tpax.vn.
