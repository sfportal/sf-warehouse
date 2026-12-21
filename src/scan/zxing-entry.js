// Bộ giải mã vạch dự phòng (ZXing) cho trình duyệt không có BarcodeDetector (iPhone Safari, Firefox, máy tính).
// Đóng gói thành public/app/vendor/zxing.js (window.SFZX) bằng "npm run build:scan"; public/app/scan.js chỉ tải khi cần.
import { MultiFormatReader, BarcodeFormat, DecodeHintType, RGBLuminanceSource, BinaryBitmap, HybridBinarizer } from '@zxing/library';

const FMT = {
  [BarcodeFormat.EAN_13]: 'ean_13', [BarcodeFormat.EAN_8]: 'ean_8', [BarcodeFormat.UPC_A]: 'upc_a', [BarcodeFormat.UPC_E]: 'upc_e',
  [BarcodeFormat.CODE_128]: 'code_128', [BarcodeFormat.CODE_39]: 'code_39', [BarcodeFormat.CODE_93]: 'code_93', [BarcodeFormat.ITF]: 'itf',
  [BarcodeFormat.CODABAR]: 'codabar', [BarcodeFormat.QR_CODE]: 'qr_code', [BarcodeFormat.DATA_MATRIX]: 'data_matrix',
};
const reader = new MultiFormatReader();
const hints = new Map();
hints.set(DecodeHintType.POSSIBLE_FORMATS, Object.keys(FMT).map(Number));
hints.set(DecodeHintType.TRY_HARDER, true);
reader.setHints(hints);

/** Giải mã một khung hình ImageData. Trả về {rawValue, format} hoặc null. */
function decode(img) {
  const { data, width, height } = img, lum = new Uint8ClampedArray(width * height);
  for (let i = 0, j = 0; j < lum.length; i += 4, j++) lum[j] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
  try {
    const r = reader.decodeWithState(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(lum, width, height))));
    return { rawValue: r.getText(), format: FMT[r.getBarcodeFormat()] || 'unknown' };
  } catch (_) { return null; } finally { reader.reset(); }
}
window.SFZX = { decode };
