// Yer adı → harita noktası. Siteden konum gelirse o kullanılır; gelmezse ad tanınırsa yaklaşık merkez.
// Harita dışındaki iller için yolun haritadan çıktığı nokta verilir (rota o yöne çizilir), disari: true.
const YERLER = [
  ['adnan menderes', 38.2924, 27.157], ['havaliman', 38.2924, 27.157], ['kuşadası liman', 37.8625, 27.2565], ['kuşadası marina', 37.8705, 27.263], ['güvercinada', 37.8632, 27.251],
  ['kadınlar deniz', 37.8385, 27.247], ['davutlar', 37.7195, 27.2925], ['güzelçamlı', 37.7135, 27.2375], ['dilek yarımadası', 37.69, 27.17], ['milli park', 37.69, 27.17], ['soğucak', 37.8, 27.31], ['pamucak', 37.938, 27.283],
  ['efes', 37.941, 27.341], ['şirince', 37.943, 27.432], ['selçuk', 37.951, 27.369], ['söke', 37.751, 27.406], ['ortaklar', 37.886, 27.5], ['germencik', 37.872, 27.6], ['torbalı', 38.155, 27.362], ['özdere', 38.012, 27.13], ['gümüldür', 38.07, 27.01],
  ['menderes', 38.25, 27.134], ['gaziemir', 38.322, 27.132], ['kuşadası', 37.858, 27.261],
  ['didim', 37.615, 27.44, 1], ['milas', 37.615, 27.47, 1], ['bodrum', 37.615, 27.47, 1], ['muğla', 37.615, 27.47, 1], ['çeşme', 38.3, 26.87, 1], ['urla', 38.33, 26.88, 1], ['seferihisar', 38.19, 26.87, 1], ['tire', 38.09, 27.63, 1], ['ödemiş', 38.12, 27.63, 1],
  ['nazilli', 37.875, 27.63, 1], ['denizli', 37.875, 27.63, 1], ['efeler', 37.875, 27.63, 1], ['aydın', 37.875, 27.63, 1], ['izmir', 38.335, 27.13, 1], ['manisa', 38.335, 27.2, 1], ['istanbul', 38.335, 27.2, 1]
];
const kucuk = (s) => String(s || '').toLocaleLowerCase('tr-TR');
const sayi = (v) => v !== null && v !== undefined && v !== '' && !isNaN(+v);
export function yerBul(y) {
  if (!y) return null;
  if (sayi(y.enlem) && sayi(y.boylam) && +y.enlem) { const a = +y.enlem, b = +y.boylam; if (a > 37.6 && a < 38.35 && b > 26.85 && b < 27.65) return { enlem: a, boylam: b }; }
  // Önce en dar tanım (adres), sonra ilçe, en son il
  for (const m of [y.adres && String(y.adres).split(',')[0], y.ilce, y.adres, y.il]) { const k = kucuk(m), e = k && YERLER.find((x) => k.includes(x[0])); if (e) return { enlem: e[1], boylam: e[2], yaklasik: true, disari: !!e[3] }; }
  return null;
}
