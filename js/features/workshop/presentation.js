// Giao diện cổng Garage nay nằm ở app-flow.js; file này chỉ giữ hook đồng bộ cho các hàm cũ còn gọi tới.
function syncWorkshopDisclosures() {
  if (typeof syncGarageAppFlow === 'function') syncGarageAppFlow();
}
