// Giờ làm việc Việt Nam: thứ Hai đến thứ Sáu, 08:00-12:00 và 13:00-17:00. Dùng để tính hạn trả lời.
// Ngày nghỉ năm 2027 theo thông báo nghỉ lễ, Tết của Bộ Nội vụ. Sang năm khác phải thêm ngày nghỉ của năm đó.
export const NGAY_NGHI = ['2027-01-01', '2027-02-04', '2027-02-05', '2027-02-08', '2027-02-09', '2027-02-10', '2027-04-16', '2027-04-30', '2027-05-03', '2027-09-02', '2027-09-03', '2027-11-24'];
const VN = 7 * 36e5, DAY = 864e5, SHIFTS = [[8, 12], [13, 17]];
const vn = (ms) => new Date(ms + VN).toISOString();
export const vnDay = (ms = Date.now()) => vn(ms).slice(0, 10);
export const vnMonth = (ms = Date.now()) => vn(ms).slice(0, 7);
export const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
export const nextMonth = (p, n = 1) => { const d = new Date(p + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
export const isWorkday = (day) => !NGAY_NGHI.includes(day) && ![0, 6].includes(new Date(day + 'T00:00:00Z').getUTCDay());
/** Thời điểm sau `hours` giờ làm việc kể từ `ms`. 8 giờ là một ngày làm việc. */
export function addWorkHours(ms, hours) {
  let left = hours * 36e5, day = vnDay(ms);
  for (let i = 0; i < 400; i++, day = addDays(day, 1)) {
    if (!isWorkday(day)) continue;
    const base = Date.parse(day + 'T00:00:00Z') - VN;
    for (const [a, b] of SHIFTS) {
      const from = Math.max(ms, base + a * 36e5), to = base + b * 36e5;
      if (from >= to) continue;
      if (left <= to - from) return from + left;
      left -= to - from;
    }
  }
  return ms + hours * 36e5;
}
/** Giờ dạng SQLite (UTC), so sánh được bằng chuỗi với datetime('now'). */
export const sqlTime = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
