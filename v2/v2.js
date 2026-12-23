// Kokpit v2 arayüzü. Giriş, canlı veri, alarm sesi ve komutlar app.js'ten gelir (KOPRU); burada yalnız görünüm var.
import { yerBul } from './yerler.js';

const OK = '<svg viewBox="0 0 100 116" aria-hidden="true"><path fill="FF" stroke="FF" stroke-width="8" stroke-linejoin="round" d="M50 6 94 100Q96 110 86 107L50 96 14 107Q4 110 6 100Z"/></svg>';
const ok = (r = 'currentColor') => OK.replaceAll('FF', r);
const SERIT = [['operasyon', 'Operasyon'], ['destek', 'Destek'], ['soforler', 'Şoförler'], ['rapor', 'Rapor'], ['sosyal', 'Sosyal'], ['diger', 'Diğer']];

export async function ac(K) {
  const { S, C, DEMO, ADMIN, esc, ik, once, trSaat, sayiMi, yerYaz, yerDetay, seviye, bildir, komutGonder } = K;
  // Cihazda animasyon kapalıysa v2 de durgun açılır; kullanıcı buradan isterse açar (seçim hatırlanır)
  let hsec = null; try { hsec = localStorage.getItem('sb_v2_hareket'); } catch (e) { /* önemsiz */ }
  const azHareket = hsec ? hsec === '0' : matchMedia('(prefers-reduced-motion:reduce)').matches, dar = matchMedia('(max-width:899px)');
  const V = { bolum: 'operasyon', alt: null, son: {}, dunya: null, kapandi: false, imza: '' };
  const yonetici = () => S.ekip && S.ekip.rol === 'yonetici';
  const kimYaz = (k) => k.yazi.replace(/\s*·\s*/g, ', ');
  const telNo = (t) => String(t || '').replace(/[^\d+]/g, '');

  /* ---------- iskelet ---------- */
  const stil = document.getElementById('v2stil') || await new Promise((tm, ret) => { const l = document.createElement('link'); l.id = 'v2stil'; l.rel = 'stylesheet'; l.href = new URL('v2.css?v=4', import.meta.url); l.onload = () => tm(l); l.onerror = () => { l.remove(); ret(new Error('v2.css yüklenemedi')); }; document.head.appendChild(l); });
  if (!document.getElementById('v2yazi')) { const l = document.createElement('link'); l.id = 'v2yazi'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Overpass:wght@400;600;700;800;900&display=swap'; document.head.appendChild(l); }
  void stil;
  const kok = document.createElement('div'); kok.className = 'v2'; kok.dataset.bolum = V.bolum;
  kok.innerHTML = '<canvas class="dunya" role="img" aria-label="Kuşadası ve çevresinin canlı 3 boyutlu haritası"></canvas>' +
    '<header class="ust"><button class="marka" data-is="merkez" aria-label="Kokpit, haritayı ortala"><svg viewBox="0 0 240 240" aria-hidden="true"><rect width="240" height="240" fill="#00b621"/><g fill="#fff"><circle cx="94" cy="52" r="19"/><circle cx="146" cy="52" r="19"/><path d="M42 158A78 78 0 0 1 198 158L155 158A35 35 0 0 0 85 158Z"/><path d="M120 142 172 206Q175 215 165 213L120 199 75 213Q65 215 68 206Z" stroke="#fff" stroke-width="4" stroke-linejoin="round"/></g><g class="bebek" fill="#13261a"><circle cx="94" cy="52" r="7.5"/><circle cx="146" cy="52" r="7.5"/></g></svg><span class="kim"><b>Kokpit</b><small></small></span></button>' +
    '<div class="vms" role="status" aria-live="polite"><span></span></div><button class="saat" data-is="gun" title="24 saati oynat" aria-label="Saat. Dokununca haritada bir gün hızlıca geçer"><span></span><small></small></button></header>' +
    '<a class="atif" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>' +
    '<main class="pano"><div class="direk"></div></main>' +
    '<nav class="yol" aria-label="Bölümler"><span class="ok">' + ok('#00d02c') + '</span>' + SERIT.map(([k, a]) => '<button data-bolum="' + k + '">' + a + '</button>').join('') + '</nav>' +
    '<button class="donus" data-is="eski" aria-label="Eski Kokpit\'e dön" title="Eski Kokpit\'e dön">v1<span>, eski Kokpit</span></button>';
  const $$ = (s) => kok.querySelector(s), direk = $$('.direk'), pano = $$('.pano'), tuval = $$('canvas');
  const pencere = document.createElement('dialog'); pencere.className = 'v2d';
  pencere.addEventListener('click', (e) => { if (e.target === pencere) pencere.close(); });

  /* ---------- veri ---------- */
  function oku() {
    const d = S.durum || {}, now = Date.now(), es = d.esikler || {}, e = { soft: +es.soft || 3, alarm: +es.alarm || 5, acil: +es.acil || 10 };
    const bayat = !S.guncelleme || now - S.guncelleme > C.bayatSn * 1000, dizi = (x) => (Array.isArray(x) ? x : []);
    const talepler = dizi(d.talepler).map((t) => { const dk = (now - t.olusma) / 60000; return { ...t, yasDk: dk, dk: Math.max(0, Math.floor(dk)), sv: seviye(dk, e)[0] }; }).sort((a, b) => (!!a.sessiz - !!b.sessiz) || (a.olusma - b.olusma));
    const od = d.odemeler || {}, soforler = dizi(d.soforler);
    return { d, now, e, bayat, talepler, aktif: talepler.filter((t) => !t.sessiz), soforler, musait: soforler.filter((s) => s.durum === 'Müsait'), odeme: Math.max(+od.rozet || 0, dizi(od.iban).length), iban: dizi(od.iban),
      sos: dizi(d.sos), sosAcik: dizi(d.sos).filter((x) => x.durum !== 'İnceleniyor' && x.durum !== 'Çözüldü'), isler: dizi(d.isler), rez: dizi(d.rezervasyonlar).slice().sort((a, b) => (a.zaman || 9e15) - (b.zaman || 9e15)),
      basv: dizi(d.basvurular), destek: dizi(d.destek).filter((t) => !S.tikler[K.destekAnahtar(t)]), hsil: dizi(d.hesap_silme), ehl: dizi(d.sofor_kayit && d.sofor_kayit.ehliyet), kayit: dizi(d.sofor_kayit && d.sofor_kayit.kayitlar), kamp: Array.isArray(d.kampanyalar) ? d.kampanyalar : null,
      sus: d.alarm && d.alarm.susturma_bitis > now ? Math.ceil((d.alarm.susturma_bitis - now) / 60000) : 0 };
  }
  const bekleyen = (tur, id, tip) => S.komutlar.some((k) => k.tur === tur && String(k.ilan_id) === String(id) && k.durum === 'bekliyor' && (!tip || k.ilan_tipi === tip));
  const rezleri = (v, s) => v.rez.filter((r) => r.sofor_id && String(r.sofor_id) === String(s.id)).map((r) => gunSaat(r.zaman));
  const nokta = (y) => { const p = yerBul(y); return p && V.dunyaya ? V.dunyaya(p.enlem, p.boylam) : null; };
  const yolKm = (a, b) => { const p = yerBul(a), q = yerBul(b); if (!p || !q || q.disari || !V.dunya) return null; const k = V.dunya.rota(V.dunyaya(p.enlem, p.boylam), V.dunyaya(q.enlem, q.boylam)); return k > .5 ? k : null; };
  const ileri = (ms) => { const m = Math.round(ms / 60000); return m <= 0 ? 'şimdi' : m < 60 ? m + ' dk sonra' : m < 1440 ? Math.floor(m / 60) + ' sa ' + (m % 60 ? m % 60 + ' dk ' : '') + 'sonra' : Math.round(m / 1440) + ' gün sonra'; };
  const gunSaat = (z) => (z ? new Date(z).toLocaleDateString('tr-TR', { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'Europe/Istanbul' }) + ', ' + trSaat(z) : 'Saati belli değil');

  /* ---------- parçalar ---------- */
  const sinir = (t) => '<button class="sinir ' + t.sv + '" data-is="goster" data-tur="talep" data-id="' + esc(t.id) + '" aria-label="' + t.dk + ' dakikadır bekliyor, haritada göster"><b>' + Math.min(t.dk, 999) + '</b><small>dakika</small></button>';
  const plaka = (s, is) => { const renk = !s.cevrimici ? '#6d757c' : s.durum === 'Müsait' ? '#0b4fa0' : '#b97800'; return '<' + (is ? 'button data-is="goster" data-tur="sofor" data-id="' + esc(s.id) + '"' : 'span') + ' class="plaka" style="--p:' + renk + '"><i>ŞB</i><span>' + esc(s.ad || 'Şoför') + '</span></' + (is ? 'button' : 'span') + '>'; };
  const ara = (tel, yazi, sinif = 'dg ufak') => (telNo(tel) ? '<a class="' + sinif + '" href="tel:' + esc(telNo(tel)) + '">' + ik('tel') + esc(yazi) + '</a>' : '');
  const levha = (renk, ic, ek = '') => '<section class="lv ' + renk + '"' + ek + '>' + ic + '</section>';
  const site = (yol, simge, baslik, alt, renk = '') => '<a class="sat" href="' + ADMIN + yol + '" target="_blank" rel="noopener"><span class="simge ' + renk + '">' + ik(simge) + '</span><span class="govde"><b>' + esc(baslik) + '</b>' + (alt ? '<small>' + esc(alt) + '</small>' : '') + '</span></a>';
  const git = (is, simge, baslik, alt, renk = '') => '<button class="sat" data-is="' + is + '"><span class="simge ' + renk + '">' + ik(simge) + '</span><span class="govde"><b>' + esc(baslik) + '</b>' + (alt ? '<small>' + esc(alt) + '</small>' : '') + '</span></button>';

  function talepLevha(t, v, ilk) {
    const km = yolKm(t.nereden, t.nereye), bek = bekleyen('ata', t.id);
    return '<section class="lv talep ' + (t.sv === 'acil' && !t.sessiz ? 'kirmizi' : 'yesil') + (ilk ? '' : ' ufak') + (t.sessiz ? ' pasif' : '') + '"><div class="ic">' + sinir(t) + '<div class="yon"><span class="nerden">' + esc(yerYaz(t.nereden)) + ' çıkışı</span><span class="nereye">' + esc(yerYaz(t.nereye)) + '</span>' +
      '<div class="bilgi">' + [km ? 'yaklaşık ' + Math.round(km) + ' km' : '', t.tutar ? esc(t.tutar) + ' TL' : '', t.sessiz ? 'uyarı dışı' : ''].filter(Boolean).map((x) => '<span>' + x + '</span>').join('') + '</div></div></div>' +
      '<div class="dgler">' + (bek ? '<button class="dg" disabled>Şoför atanıyor…</button>' : '<button class="dg" data-is="ata" data-id="' + esc(t.id) + '">Şoför ata</button>') + '<button class="dg ikinci" data-is="talep" data-id="' + esc(t.id) + '">Ayrıntı</button></div></section>';
  }

  /* ---------- bölümler ---------- */
  const B = {
    operasyon(v) {
      const h = [];
      v.sos.forEach((x) => { const bek = bekleyen('sos_durum', x.id), konum = sayiMi(x.enlem) && sayiMi(x.boylam);
        h.push('<section class="lv kirmizi sos"><div class="ic"><button class="sekiz" data-is="goster" data-tur="sos" data-id="' + esc(x.id) + '" aria-label="SOS, haritada göster" style="border:0;padding:0;background:none;cursor:pointer"><b>SOS</b></button><div style="min-width:0"><h2>' + esc(x.neden || 'Yardım istiyor') + '</h2><p>' + esc(x.bildiren || 'Bir kullanıcı') + (x.kullanici_tipi ? ' (' + esc(x.kullanici_tipi) + ')' : '') + (x.zaman ? ', ' + once(x.zaman) : '') + '</p><p class="soluk">' + [x.is_id ? 'İş ' + esc(x.is_id) : '', x.sofor ? 'Şoför: ' + esc(x.sofor) : '', x.durum === 'İnceleniyor' ? 'İnceleniyor' : ''].filter(Boolean).join(', ') + '</p></div></div>' +
          '<div class="dgler">' + ara(x.bildiren_tel, x.bildiren || 'Bildiren', 'dg') + (telNo(x.sofor_tel) !== telNo(x.bildiren_tel) ? ara(x.sofor_tel, 'Şoför', 'dg') : '') + (konum ? '<a class="dg ikinci" href="' + esc(K.harita(x)) + '" target="_blank" rel="noopener">' + ik('harita') + 'Yol tarifi</a>' : '') + '</div><div class="dgler">' +
          (bek ? '<button class="dg ikinci" disabled>Güncelleniyor…</button>' : (x.durum === 'Aktif' ? '<button class="dg ikinci" data-is="sosdurum" data-id="' + esc(x.id) + '" data-d="İnceleniyor">İnceleniyor yap</button>' : '') + '<button class="dg ikinci" data-is="sosdurum" data-id="' + esc(x.id) + '" data-d="Çözüldü">Çözüldü yap</button>') + '</div></section>'); });
      v.talepler.forEach((t, i) => h.push(talepLevha(t, v, i === 0 && !t.sessiz)));
      if (v.aktif.length || v.odeme || v.sosAcik.length) h.push(levha('beyaz', '<h2>' + (v.sus ? 'Alarm ' + v.sus + ' dakika sustu' : 'Alarmı kim aldı?') + '</h2><p class="soluk">Gördüm alarmı 5 dakika susturur. İlgileniyorum ekibe haber verir.</p><div class="dgler"><button class="dg ikinci" data-is="kom" data-k="gordum">Gördüm</button><button class="dg" data-is="kom" data-k="ilgileniyorum">İlgileniyorum</button></div>'));
      if (!v.aktif.length && !v.sos.length) h.unshift(v.bayat ? '' : levha('yesil sakin', '<div class="ic">' + K.maskot('yolunda') + '<div><h2>Yol açık</h2><p>Bekleyen talep yok. ' + (v.musait.length ? v.musait.length + ' şoför hazır.' : 'Şu an müsait şoför de yok.') + '</p></div></div>'));
      h.push('<div class="uclu"><button class="say" style="--r:var(--t-mavi)" data-is="bolum" data-b="soforler"><b><i>P</i>' + v.musait.length + '</b><span>müsait şoför</span></button><button class="say" style="--r:var(--t-yesil)" data-is="kay" data-y="isler"><b>' + v.isler.length + '</b><span>yolculuk sürüyor</span></button><a class="say" style="--r:' + (v.odeme ? 'var(--t-sari);--k:var(--ink);color:var(--ink)' : 'var(--t-yesil)') + ';text-decoration:none" href="' + ADMIN + 'admin/odemeler" target="_blank" rel="noopener"><b>' + v.odeme + '</b><span>ödeme onayı</span></a></div>');
      const y = yapilacak(v); if (y.length) h.push(levha('beyaz', '<h2>Kontrol et</h2>' + y.join('')));
      const rz = v.rez, atanmamis = rz.filter((r) => !r.sofor_id).length;
      if (rz.length) h.push(levha('asfalt', '<h2>Önümüzdeki yol<small>' + rz.length + ' rezervasyon</small></h2><ol class="yolcizgi"><li class="simdi" style="--ara:' + Math.round(14 + 9 * Math.log2(1 + Math.max(0, (rz[0].zaman || v.now) - v.now) / 36e5)) + 'px">' + ok('#00d02c') + 'Şu an buradayız</li>' + rz.map((r) => '<li><button class="rz' + (r.sofor_id ? '' : ' bos') + '" data-is="rez" data-id="' + esc(r.id) + '"><span class="zam"><span>' + esc(gunSaat(r.zaman)) + '</span><span>' + (r.zaman ? ileri(r.zaman - v.now) : '') + '</span></span><b>' + esc(yerDetay(r.nereye)) + '</b><small>' + esc(yerDetay(r.nereden)) + ' çıkışı</small><small>' + (bekleyen('ata', r.id, 'rezervasyon') ? 'Şoför atanıyor…' : r.sofor_id ? 'Atandı: ' + esc(r.sofor || '#' + r.sofor_id) : 'Şoför atanmadı') + '</small></button></li>').join('') + '</ol>' + (atanmamis ? '<p style="font-size:14px;color:var(--lsoluk);margin-top:6px">Atanmamış olana dokunup şoför seçebilirsin.</p>' : '')));
      if (v.isler.length) h.push(levha('beyaz', '<h2>Süren yolculuklar</h2>' + v.isler.map((j) => '<div class="sat" style="flex-wrap:wrap"><span class="govde" style="flex-basis:100%"><b>' + esc(yerYaz(j.nereden)) + ' çıkışı, ' + esc(yerYaz(j.nereye)) + '</b><small>' + [j.durum, 'iş ' + j.id, j.tutar ? j.tutar + ' TL' : ''].filter(Boolean).map(esc).join(', ') + '</small><small>Müşteri: ' + esc(j.musteri || 'bilinmiyor') + '</small><small>Şoför: ' + esc(j.sofor || 'bilinmiyor') + '</small></span>' + ara(j.sofor_tel, 'Şoför') + ara(j.musteri_tel, 'Müşteri') + '</div>').join(''), ' id="v2isler"'));
      if (v.iban.length) h.push(levha('beyaz', '<h2>IBAN ödemeleri</h2>' + v.iban.map((p) => site('admin/odemeler', 'kart', (p.ref || 'Ödeme') + (p.tutar ? ', ' + p.tutar : ''), Math.floor(p.yas_dk || 0) + ' dakikadır onay bekliyor', 'sari')).join('')));
      const son = S.komutlar.filter((k) => k.tur !== 'ara').slice(0, 5);
      if (son.length) h.push(levha('beyaz', '<h2>Son işlemler</h2>' + son.map((k) => '<div class="sat"><span class="govde"><b>' + esc(k.kim) + ': ' + esc(neYapti(k)) + '</b><small>' + trSaat(Date.parse(k.olusturma)) + (k.mesaj && (k.durum === 'hata' || k.tur === 'ata') ? ', ' + esc(k.mesaj) : '') + '</small></span><span class="et ' + ({ tamam: 'yesil', hata: 'kirmizi' }[k.durum] || 'sari') + '">' + ({ tamam: 'yapıldı', hata: 'yapılamadı' }[k.durum] || 'bekliyor') + '</span></div>').join('')));
      return h;
    },
    destek(v) {
      const h = [levha('sakin', v.destek.length ? '<h2>' + v.destek.length + ' kişi cevap bekliyor</h2><p>Cevabı hazır yazdım; okuyup düzelt, gönder.</p>' : '<div class="ic">' + K.maskot('yolunda') + '<div><h2>Cevaplar tamam</h2><p>Cevap bekleyen kimse yok.</p></div></div>')];
      v.destek.forEach((t, i) => { const son = (t.mesajlar || []).filter((m) => m.kim === 'kisi').slice(-1)[0], kim = K.kimlik(t, v.basv);
        h.push(levha('beyaz', '<h2>' + esc(t.ad || 'Kişi') + '</h2><p class="soluk">' + esc(kimYaz(kim)) + '</p><p style="margin-top:9px;font-size:17px;overflow-wrap:anywhere">' + esc(son ? (son.metin.length > 170 ? son.metin.slice(0, 170) + '…' : son.metin) : '') + '</p><p class="soluk">' + esc([t.konu, t.son_hareket].filter(Boolean).join(', ')) + '</p><div class="dgler">' + (bekleyen('destek_cevap', t.id) ? '<button class="dg" disabled>Gönderiliyor…</button>' : '<button class="dg" data-is="yanit" data-i="' + i + '">Cevapla</button>') + '</div>')); });
      if (v.hsil.length) h.push(levha('sari', '<h2>' + v.hsil.length + ' hesap silme talebi</h2><p>Onaylanan hesap silinmez, pasife alınır.</p><div class="dgler"><button class="dg" data-is="alt" data-a="hsil">Taleplere bak</button></div>'));
      if (yonetici()) h.push('<div class="hizmet">' + hizmet('bildirim', 'duyuru', 'Üyelere bildirim gönder') + hizmet('kampanya', 'kupon', 'Kampanyalar', v.kamp ? v.kamp.filter((x) => x.durum === 'Aktif').length + ' aktif' : '') + '</div>');
      return h;
    },
    soforler(v) {
      const sira = { 'Müsait': 0, 'Meşgul': 1 }, l = v.soforler.slice().sort((a, b) => (sira[a.durum] ?? 2) - (sira[b.durum] ?? 2)), h = [];
      h.push('<div class="uclu"><div class="say" style="--r:var(--t-mavi);cursor:default"><b><i>P</i>' + v.musait.length + '</b><span>müsait</span></div><div class="say" style="--r:var(--t-sari);--k:var(--ink);color:var(--ink);cursor:default"><b>' + v.soforler.filter((s) => s.durum === 'Meşgul').length + '</b><span>yolda</span></div><div class="say" style="--r:var(--asfalt);cursor:default"><b>' + v.soforler.filter((s) => s.durum !== 'Müsait' && s.durum !== 'Meşgul').length + '</b><span>çevrimdışı</span></div></div>');
      h.push(levha('beyaz', '<h2>Şu an</h2>' + (l.length ? l.map((s) => '<div class="sofor">' + plaka(s, true) + ara(s.telefon, 'Ara') + '<small>' + esc([s.durum || 'durumu bilinmiyor', s.hiz != null ? s.hiz + ' km/sa' : '', s.konum_ms ? 'konum ' + once(s.konum_ms) : 'konumu yok'].filter(Boolean).join(', ')) + rezleri(v, s).map((z) => '<br><b style="color:var(--yesil)">Rezervasyonu var: ' + esc(z) + '</b>').join('') + (s.hiz_uyari ? '<br><b style="color:var(--kirmizi)">Hız uyarısı: ' + esc(s.hiz_uyari.kmh) + ' km/sa</b>' : '') + '</small></div>').join('') : '<p class="soluk">Şoför bilgisi henüz gelmedi.</p>')));
      if (v.ehl.length) h.push(levha('sari', '<h2>Ehliyet yenileme</h2>' + v.ehl.map((x) => '<div class="sat" style="border-color:#0003;flex-wrap:wrap"><span class="govde"><b>' + esc(x.ad || 'Şoför') + '</b><small style="color:inherit">Yeni bitiş ' + esc(x.yeni || '?') + ' (eskisi ' + esc(x.mevcut || '?') + ')</small></span>' + (bekleyen('ehliyet_karar', x.no) ? '<span class="et">işleniyor…</span>' : yonetici() && /^\d+$/.test(String(x.no)) ? '<button class="dg ufak" data-is="ehliyet" data-id="' + esc(x.no) + '" data-d="onayla" data-ad="' + esc(x.ad || 'Şoför') + '">Onayla</button><button class="dg ufak ikinci" data-is="ehliyet" data-id="' + esc(x.no) + '" data-d="reddet" data-ad="' + esc(x.ad || 'Şoför') + '">Reddet</button>' : '') + '</div>').join('') + '<p style="font-size:14px">Karardan önce belgeyi <a style="color:inherit;font-weight:700" href="' + ADMIN + 'admin/soforler" target="_blank" rel="noopener">sitede aç</a>.</p>'));
      if (v.basv.length) { const bak = v.basv.filter((b) => S.tikler[String(b.no)]).length;
        h.push(levha('beyaz', '<h2>Başvurular<small>' + bak + '/' + v.basv.length + ' bakıldı</small></h2>' + v.basv.map((b, i) => [b, i]).sort((a, c) => !!S.tikler[String(a[0].no)] - !!S.tikler[String(c[0].no)]).map(([b, i]) => { const t = S.tikler[String(b.no)], eks = [!b.src && 'SRC', !b.psiko && 'psikoteknik'].filter(Boolean).join(' ve ');
          return '<div class="sat"><button class="govde" data-is="basvuru" data-i="' + i + '" style="background:none;border:0;padding:0;font:inherit;color:inherit;text-align:left;cursor:pointer"><b>' + esc(b.ad || 'Başvuru') + '</b><small>' + esc([b.tarih, b.arac].filter(Boolean).join(', ')) + '</small><small>' + (t ? esc(t.kim) + ' baktı, ' + trSaat(Date.parse(t.zaman)) : eks ? eks + ' yok' : 'belgeler tamam') + '</small></button><button class="dg ufak ' + (t ? 'ikinci' : '') + '" data-is="tik" data-i="' + i + '" aria-pressed="' + !!t + '">' + (t ? ik('tamam') + 'Bakıldı' : 'Baktım') + '</button></div>'; }).join(''))); }
      if (v.kayit.length) { const eks = (k) => (k.belgeler || []).filter((b) => !b.var).map((b) => b.ad);
        h.push(levha('beyaz', '<h2>Belgeler<small>' + v.kayit.length + ' kayıtlı şoför</small></h2>' + v.kayit.slice().sort((a, b) => eks(b).length - eks(a).length).map((k) => { const e = eks(k); return '<div class="sat"><span class="govde"><b>' + esc(k.ad || 'Şoför') + '</b><small>' + esc(k.arac || 'araç bilinmiyor') + (k.durum && k.durum !== 'Aktif' ? ', ' + esc(k.durum) : '') + '</small><small style="color:' + (e.length ? 'var(--sari)' : 'var(--yesil)') + ';font-weight:700">' + (e.length ? 'Eksik: ' + esc(e.join(', ')) : 'Belgeler tamam') + '</small></span>' + ara(k.tel, 'Ara') + '</div>'; }).join('') + site('admin/soforler', 'belge', 'Belgeleri sitede aç'))); }
      return h;
    },
    rapor(v) {
      const k = S.karne, h = [], x = (k && k.veri) || null, okudum = k && S.ekip && k.okuyanlar.includes(S.ekip.ad);
      if (!x) h.push(levha('beyaz', '<h2>Haftalık rapor hazırlanıyor</h2><p>İlk rapor pazartesi sabahı burada olur.</p>'));
      else {
        const fark = x.onceki_talep > 0 ? Math.round((x.talep - x.onceki_talep) / x.onceki_talep * 100) : null, virgul = (n) => (n == null ? '–' : String(n).replace('.', ','));
        h.push(levha('yesil', '<h2>' + String(k.hafta).split('-').reverse().join('.') + ' haftası</h2><div class="buyukler"><div><b>' + (x.talep || 0) + '</b><span>talep' + (fark != null ? '<br>geçen haftadan %' + Math.abs(fark) + (fark >= 0 ? ' çok' : ' az') : '') + '</span></div><div><b>' + virgul(x.ort_dk) + '</b><span>dakikada atandı (ortalama)</span></div><div><b>' + (x.acil || 0) + '</b><span>kez 10 dakikayı geçti</span></div></div><p style="font-weight:600">' + (x.talep ? 'Taleplerin %' + Math.round(x.hizli / x.talep * 100) + ' kadarı ilk 5 dakikada atandı.' : '') + '</p>'));
        if (x.ilceler && x.ilceler.length) h.push('<div class="koyler">' + x.ilceler.slice(0, 6).map((i) => '<button class="koy" data-is="goster" data-tur="ilce" data-id="' + esc(i.ad) + '"><b>' + esc(i.ad) + '</b><span>' + esc(i.n) + ' talep</span></button>').join('') + '</div>');
        if (x.saatler && x.saatler.length === 24) h.push(levha('beyaz', '<h2>Günün hangi saati yoğun?</h2>' + kadran(x.saatler)));
        if (x.gunler && x.gunler.length === 7) { const en = Math.max(1, ...x.gunler); h.push(levha('beyaz', '<h2>Günler</h2><div class="haftalik" role="img" aria-label="Günlere göre talep">' + x.gunler.map((n, i) => '<div>' + n + '<i style="height:' + n / en * 70 + '%"></i><span>' + ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'][i] + '</span></div>').join('') + '</div>')); }
        const al = (l, a) => ((l || []).find((q) => q.kim === a) || {}).n || 0, ekip = [...new Set([...(k.ekip || []), ...[x.gordum, x.panel_atama, x.basvuru_tik, x.destek && x.destek.cevaplayan].flatMap((l) => (l || []).map((q) => q.kim))])];
        h.push(levha('beyaz', '<h2>Ekip</h2><table class="tablo"><thead><tr><th>Kim</th><th>Gördüm</th><th>Atama</th><th>Başvuru</th><th>Cevap</th><th>Raporu okudu</th></tr></thead><tbody>' + ekip.map((a) => '<tr><td>' + esc(a) + '</td><td>' + al(x.gordum, a) + '</td><td>' + al(x.panel_atama, a) + '</td><td>' + al(x.basvuru_tik, a) + '</td><td>' + al(x.destek && x.destek.cevaplayan, a) + '</td><td>' + (k.okuyanlar.includes(a) ? 'evet' : 'hayır') + '</td></tr>').join('') + '</tbody></table><div class="dgler">' + (okudum ? '' : '<button class="dg" id="okudum">Okudum</button>') + '<button class="dg ikinci" id="karnePdf">PDF indir</button></div>'));
      }
      if (v.d.gunsonu && v.d.gunsonu.metin) h.push('<div class="eski"><div class="kart" style="margin:0"><h2>' + esc(K.gunYaz(v.d.gunsonu.tarih)) + '</h2>' + K.gunlukRapor(String(v.d.gunsonu.metin)) + '</div></div>');
      return h;
    },
    diger(v) {
      const H = [hizmet('kayit', 'ara', 'Kayıtlarda ara')];
      if (yonetici()) H.push(hizmet('bildirim', 'duyuru', 'Üyelere bildirim gönder'), hizmet('kampanya', 'kupon', 'Kampanyalar', v.kamp ? v.kamp.filter((x) => x.durum === 'Aktif').length + ' aktif' : ''));
      H.push(hizmet('hsil', 'sofor', 'Hesap silme', v.hsil.length || ''), hizmet('ofis', 'ofis', 'Yapay zekâ ofisi'));
      if (yonetici()) H.push(hizmet('ekip', 'anahtar', 'Ekip'));
      H.push(hizmet('cihaz', 'arac', 'Ekip cihazları'), '<a href="' + ADMIN + 'admin/" target="_blank" rel="noopener">' + ik('kart') + 'Yönetim sitesi</a>');
      const h = ['<div class="hizmet">' + H.join('') + '</div>'];
      if (S.bildirim === 'kapali') h.push(levha('sari', '<h2>Alarm telefonunda çalsın mı?</h2><p>Kokpit kapalıyken de haber alırsın.</p><div class="dgler"><button class="dg" id="bildirimAc" data-is="bildirimac">Bildirimleri aç</button></div>'));
      if (S.bildirim === 'ios') h.push(levha('sari', '<h2>Bildirim için ana ekrana ekle</h2><p>Safari\'de Paylaş düğmesine, sonra Ana Ekrana Ekle\'ye dokun. Kokpit\'i oradan aç.</p>'));
      if (S.bildirim === 'engelli') h.push(levha('sari', '<h2>Bildirimler engelli</h2><p>Telefon ayarlarından Kokpit\'e bildirim izni ver.</p>'));
      h.push(levha('beyaz', '<h2>Görünüm</h2><button class="sat" data-is="hareket" aria-pressed="' + !V.dur + '"><span class="simge yesil">' + ik('harita') + '</span><span class="govde"><b>' + (V.dur ? '3 boyutlu haritayı aç' : '3 boyutlu haritayı durdur') + '</b><small>' + (V.dur ? 'Şu an sade görünüm açık.' : 'Cihaz ısınıyor ya da yavaşlıyorsa durdur.') + '</small></span></button>' + '<button class="sat" data-is="canli" data-d="' + (azHareket ? 1 : 0) + '"><span class="simge yesil">' + ik('foto') + '</span><span class="govde"><b>' + (azHareket ? 'Hareketleri aç' : 'Hareketleri durdur') + '</b><small>' + (azHareket ? 'Yollar akar, gemi ve uçak hareket eder.' : 'Harita kalır, animasyonlar durur.') + '</small></span></button>' + git('eski', 'op', 'Eski Kokpit\'e dön', 'Sağ alttaki v2 ile yine buraya gelirsin') + (window.ReactNativeWebView ? git('zilayar', 'zil', 'Telefonun bildirim ayarları') : '') + (DEMO ? '' : git('cikis', 'cikis', 'Çıkış yap', S.kul && S.kul.email))));
      return h;
    },
    sosyal() { return null; }
  };
  const hizmet = (a, i, ad, em) => '<button data-is="alt" data-a="' + a + '">' + ik(i) + '<span>' + esc(ad) + '</span>' + (em ? '<em>' + esc(em) + '</em>' : '') + '</button>';
  const neYapti = (k) => ({ ata: 'şoför atadı', bildirim: 'bildirim gönderdi', gordum: 'alarmı gördü', ilgileniyorum: 'ilgileniyor', sos_durum: 'SOS ' + k.ilan_id + ', ' + (k.metin || ''), destek_cevap: 'destek cevabı yazdı', hesap_karar: 'hesap silme talebine baktı', ehliyet_karar: 'ehliyeti ' + (k.metin === 'onayla' ? 'onayladı' : 'reddetti'), kampanya: 'kampanyayı değiştirdi' }[k.tur] || k.tur);

  function yapilacak(v) {
    const y = [], n = v.d.sayilar || {}, alan = Math.ceil((K.ALAN_BITIS - v.now) / 864e5);
    if (v.d.sayfa === 'logout' && !v.bayat) y.push(site('admin/', 'anahtar', 'Yönetim sitesinin oturumu kapanmış', 'İzleyen cihazda tekrar giriş yapılmalı', 'kirmizi'));
    if (alan <= 90) y.push('<div class="sat"><span class="simge ' + (alan <= 30 ? 'kirmizi' : 'sari') + '">' + ik('uyari') + '</span><span class="govde"><b>' + (alan > 0 ? 'soforbey.com ' + alan + ' gün sonra bitiyor' : 'soforbey.com süresi doldu') + '</b><small>Alan adını yenileyin</small></span></div>');
    if (!v.bayat) v.soforler.filter((s) => s.hiz_uyari).forEach((s) => y.push('<button class="sat" data-is="bolum" data-b="soforler"><span class="simge kirmizi">' + ik('uyari') + '</span><span class="govde"><b>' + esc(s.ad || 'Şoför') + ' ' + esc(s.hiz_uyari.kmh) + ' km/sa hıza çıktı</b><small>' + (s.hiz != null ? 'Şu an ' + esc(s.hiz) + ' km/sa' : '') + '</small></span></button>'));
    if (+n.aktif_sos > 0 && !v.sos.length) y.push(site('admin/operasyon-merkezi', 'uyari', n.aktif_sos + ' SOS bildirimi var', 'Ayrıntısı sitede', 'kirmizi'));
    if (v.aktif.length && !v.musait.length) y.push('<button class="sat" data-is="bolum" data-b="soforler"><span class="simge sari">' + ik('sofor') + '</span><span class="govde"><b>Müsait şoför yok</b><small>Şoförleri arayıp sor</small></span></button>');
    if (S.karne && S.ekip && !S.karne.okuyanlar.includes(S.ekip.ad)) y.push('<button class="sat" data-is="bolum" data-b="rapor"><span class="simge yesil">' + ik('karne') + '</span><span class="govde"><b>Haftalık rapor hazır</b><small>Okuyunca Okudum\'a dokun</small></span></button>');
    if (v.destek.length) y.push('<button class="sat" data-is="bolum" data-b="destek"><span class="simge">' + ik('destek') + '</span><span class="govde"><b>' + v.destek.length + ' destek mesajı cevap bekliyor</b></span></button>');
    if (v.hsil.length) y.push('<button class="sat" data-is="alt" data-a="hsil"><span class="simge">' + ik('sofor') + '</span><span class="govde"><b>' + v.hsil.length + ' hesap silme talebi bekliyor</b></span></button>');
    const bm = v.basv.filter((b) => !S.tikler[String(b.no)]).length + v.ehl.length; if (bm) y.push('<button class="sat" data-is="bolum" data-b="soforler"><span class="simge">' + ik('belge') + '</span><span class="govde"><b>' + bm + ' başvuru ya da ehliyet bakılmayı bekliyor</b></span></button>');
    return y;
  }
  // 24 saat kadranı: gece yarısı üstte; dilim uzunluğu talep sayısı
  function kadran(s) {
    const en = Math.max(1, ...s), p = (r, a) => [(150 + r * Math.sin(a)).toFixed(1), (150 - r * Math.cos(a)).toFixed(1)], yg = s.indexOf(Math.max(...s)), su = +new Date().toLocaleTimeString('en-GB', { hour: '2-digit', timeZone: 'Europe/Istanbul' }).slice(0, 2);
    return '<svg class="kadran" viewBox="0 0 300 300" role="img" aria-label="En yoğun saat ' + yg + ':00">' + s.map((n, i) => { const a = (i + .06) / 24 * 2 * Math.PI, b = (i + .94) / 24 * 2 * Math.PI, r0 = 52, r1 = r0 + 6 + n / en * 62; return '<path d="M' + p(r0, a) + 'L' + p(r1, a) + 'A' + r1 + ' ' + r1 + ' 0 0 1 ' + p(r1, b) + 'L' + p(r0, b) + 'A' + r0 + ' ' + r0 + ' 0 0 0 ' + p(r0, a) + 'Z" fill="' + (n === en ? '#c4162a' : 'var(--yesil)') + '" opacity="' + (n ? 1 : .22) + '"><title>' + i + ':00, ' + n + ' talep</title></path>'; }).join('') +
      [0, 3, 6, 9, 12, 15, 18, 21].map((i) => { const [x, y] = p(137, i / 24 * 2 * Math.PI); return '<text x="' + x + '" y="' + (+y + 5) + '" text-anchor="middle">' + String(i).padStart(2, '0') + '</text>'; }).join('') + '<g transform="rotate(' + (su + .5) * 15 + ' 150 150)"><path d="M150 103l6 9-6-3-6 3z" fill="var(--lyazi)"/></g><text x="150" y="147" text-anchor="middle" style="font-size:27px;font-weight:900">' + String(yg).padStart(2, '0') + ':00</text><text x="150" y="166" text-anchor="middle" style="font-weight:600">en yoğun</text></svg>';
  }

  const A = {   // Diğer'in altındaki sayfalar
    hsil: (v) => [levha('beyaz', '<h2>Hesap silme talepleri</h2><p class="soluk">Onaylanan hesap silinmez, pasife alınır.</p>' + (v.hsil.length ? v.hsil.map((x) => '<div class="sat" style="flex-wrap:wrap"><span class="govde" style="flex-basis:100%"><b>' + esc(x.ad || 'Üye') + '</b><small>' + esc([x.tarih, x.eposta].filter(Boolean).join(', ')) + '</small></span>' + (bekleyen('hesap_karar', x.no) ? '<span class="et sari">işleniyor…</span>' : (x.tel ? ara('0' + String(x.tel).replace(/\D/g, ''), 'Ara', 'dg ufak ikinci') : '') + (yonetici() ? '<button class="dg ufak tehlike" data-is="hesap" data-id="' + esc(x.no) + '" data-d="pasife_al" data-ad="' + esc(x.ad || 'Üye') + '">Pasife al</button><button class="dg ufak ikinci" data-is="hesap" data-id="' + esc(x.no) + '" data-d="reddet" data-ad="' + esc(x.ad || 'Üye') + '">Reddet</button>' : '<small class="soluk">Kararı yönetici verir.</small>')) + '</div>').join('') : '<p>Bekleyen talep yok.</p>'))],
    kampanya: (v) => [levha('beyaz', '<h2>Kampanyalar</h2>' + (!v.kamp ? '<p>Liste gelmedi. İzleyen cihaz' + (v.d.merkez ? ' (' + esc(v.d.merkez) + ')' : '') + ' kampanyaları göndermiyor. Bilgisayarda Operasyon Merkezi\'ni aç, birkaç dakika içinde burada görünür.</p>' + site('admin/kampanyalar', 'kupon', 'Kampanyaları sitede aç') : v.kamp.map((x) => '<div class="sat" style="flex-wrap:wrap"><span class="govde"><b>' + esc(x.kupon) + '</b><small>' + esc(x.isletme) + ', %' + esc(x.yuzde) + ' indirim, ' + esc(x.kullanim || 0) + ' kullanım</small></span><span class="et ' + (x.durum === 'Aktif' ? 'yesil' : '') + '">' + esc(x.durum) + '</span>' + (bekleyen('kampanya', x.id) ? '<span class="et sari">işleniyor…</span>' : '<button class="dg ufak ikinci" data-is="kampdurum" data-id="' + esc(x.id) + '">' + (x.durum === 'Aktif' ? 'Pasif yap' : 'Aktif yap') + '</button><button class="dg ufak ikinci" data-is="kampduzenle" data-id="' + esc(x.id) + '">Düzenle</button>') + '</div>').join('')) + (v.kamp ? '<div class="dgler"><button class="dg" data-is="kampduzenle">Yeni kampanya</button></div>' : ''))],
    ekip: () => [levha('beyaz', '<h2>Ekip</h2><p class="soluk">Kokpit\'e kimler girebilir</p>' + (DEMO ? '<p>Demoda ekip listesi gösterilmez.</p>' : !S.ekipListe ? '<p>Yükleniyor…</p>' : S.ekipListe.map((x) => { const ben = String(x.email).toLowerCase() === String((S.kul && S.kul.email) || '').toLowerCase(); return '<div class="sat"><span class="govde"><b>' + esc(x.ad) + (ben ? ' (siz)' : '') + '</b><small>' + esc(x.email) + '</small><small>' + (x.rol === 'yonetici' ? 'Yönetici' : 'Üye') + ', ' + (x.bildirim || 0) + ' bildirim cihazı, ' + (x.cihaz || 0) + ' Android</small></span>' + (ben ? '' : '<button class="dg ufak ikinci" data-is="ekipcikar" data-e="' + esc(x.email) + '" data-ad="' + esc(x.ad) + '">Çıkar</button>') + '</div>'; }).join('') + '<div class="dgler"><button class="dg" data-is="ekipekle">Ekibe kişi ekle</button></div>'))],
    cihaz: () => ['<div class="eski">' + (K.cihazKarti() || '<div class="kart">Cihaz kaydı yok.</div>') + '</div>']
  };
  const GOMULU = { sosyal: K.sosyalEl, kayit: K.kayitEl, bildirim: K.kayitEl, ofis: K.ofisEl };   // kendi içinde yaşayan bölümler: bir kez takılır, yeniden çizilmez

  /* ---------- çizim ---------- */
  function ciz(gel) {
    if (V.kapandi) return;
    const v = oku(); ustCiz(v); dunyaVer(v); seritCiz(v);
    const ad = V.alt || V.bolum, gom = GOMULU[ad]; kok.toggleAttribute('data-genis', !!gom);
    if (V.imza !== ad) { V.imza = ad; V.html = null; gel = true; }
    if (gom) { if (V.html !== 'gom') { V.html = 'gom'; direk.innerHTML = (V.alt ? GERI : '') + '<div class="eski"></div>'; direk.lastElementChild.appendChild(gom()); if (ad === 'bildirim') setTimeout(() => { const b = K.KY.bk; if (b) pano.scrollTop += b.getBoundingClientRect().top - 110; }, 60); } }
    else {
      const uyari = V.alt ? [] : izleme(v).concat(azHareket && !hsec && !V.dur && V.bolum === 'operasyon' ? levha('sari', '<h2>Harita şu an duruyor</h2><p>Bu cihazda animasyonlar kapalı. Yolların akmasını, geminin ve uçağın hareket etmesini ister misin?</p><div class="dgler"><button class="dg" data-is="canli" data-d="1">Hareketleri aç</button><button class="dg ikinci" data-is="canli" data-d="0">Böyle kalsın</button></div>') : []), html = (V.alt ? GERI : '') + uyari.concat((V.alt ? A[V.alt] : B[V.bolum])(v)).filter(Boolean).join('');
      if (html !== V.html) { const odak = document.activeElement && direk.contains(document.activeElement) ? [...direk.querySelectorAll('button,a')].indexOf(document.activeElement) : -1; V.html = html; direk.innerHTML = html; if (odak >= 0) { const o = direk.querySelectorAll('button,a')[odak]; if (o) o.focus({ preventScroll: true }); } }
      if (ad === 'rapor') K.karneBagla();
    }
    if (gel) { pano.scrollTop = 0; [...direk.children].forEach((c, i) => c.style.setProperty('--n', Math.min(i, 7))); kok.classList.remove('gel'); void kok.offsetWidth; kok.classList.add('gel'); clearTimeout(V.gt); V.gt = setTimeout(() => kok.classList.remove('gel'), 1500); }
  }
  const GERI = '<button class="dg geri" data-is="geri">Geri</button>';
  function izleme(v) {
    if (!S.guncelleme) return [levha('sari sevron', '<h2>Henüz veri gelmedi</h2><p>Bir bilgisayarda Operasyon Merkezi ya da bir telefonda izleme açık olmalı.</p>')];
    if (v.bayat) return [levha('kirmizi sevron', '<h2>İzleme kapalı</h2><p>Son bilgi ' + once(S.guncelleme) + ' geldi; aşağıdakiler eski.' + (v.d.merkez ? ' En son izleyen: ' + esc(v.d.merkez) + '.' : '') + '</p><p>İzleyen telefonda yönetim girişine bak ya da bir bilgisayarda Operasyon Merkezi\'ni aç.</p>')];
    if (v.d.sayfa && v.d.sayfa !== 'atama' && v.d.sayfa !== 'logout') return [levha('sari sevron', '<h2>Talepler izlenmiyor olabilir</h2><p>Bilgisayarda Operasyon Merkezi sayfasını aç.</p>')];
    return [];
  }
  function ustCiz(v) {
    const s = $$('.marka small'); s.className = v.bayat ? 'kapali' : ''; s.innerHTML = '<i></i>' + (DEMO ? 'Örnek veri' : S.guncelleme ? (v.bayat ? 'Son izleyen: ' : 'İzleyen: ') + esc(v.d.merkez || 'bilinmiyor') : 'veri bekleniyor'); s.title = v.d.merkez || '';
    const kisa = dar.matches, t = v.aktif[0], m = v.sosAcik.length ? 'SOS, ' + (v.sosAcik[0].bildiren || 'yardım bekliyor') : v.bayat ? 'İzleme kapalı' : t ? yerYaz(t.nereden) + ', ' + t.dk + ' dk bekliyor' : v.odeme ? v.odeme + ' ödeme onay bekliyor' : kisa ? 'Yol açık' : 'Yol açık, ' + v.musait.length + ' şoför müsait';
    const k = $$('.vms'); k.classList.toggle('alarm', !!(v.sosAcik.length || v.bayat || (t && t.sv === 'acil'))); if (V.vms !== m) { V.vms = m; k.innerHTML = '<span></span>'; k.firstChild.textContent = m; }
    saatCiz({ ms: V.ms || Date.now() });
  }
  function saatCiz(o) { const s = $$('.saat'), a = trSaat(o.ms), g = new Date(o.ms).toLocaleDateString('tr-TR', { day: 'numeric', month: dar.matches ? 'short' : 'long', timeZone: 'Europe/Istanbul' }); if (V.saat !== a + g) { V.saat = a + g; s.firstChild.textContent = a; s.lastChild.textContent = g; } }
  function seritCiz(v) {
    const say = { operasyon: v.sosAcik.length ? 'SOS' : v.aktif.length, destek: v.destek.length, soforler: v.ehl.length + v.basv.filter((b) => !S.tikler[String(b.no)]).length, rapor: S.karne && S.ekip && !S.karne.okuyanlar.includes(S.ekip.ad) ? 1 : 0, sosyal: K.soTakipAcik(), diger: v.hsil.length };
    kok.querySelectorAll('.yol button').forEach((b, i) => { const k = b.dataset.bolum, n = say[k], h = SERIT[i][1] + (n ? '<em' + (k === 'operasyon' ? ' class="acil"' : '') + '>' + n + '</em>' : ''); if (b.dataset.h !== h) { b.dataset.h = h; b.innerHTML = h; } b.setAttribute('aria-current', String(k === V.bolum)); });
  }
  function bolumAc(b, alt = null) {
    const y = kok.querySelector('.yol'), i = SERIT.findIndex((x) => x[0] === b), e = SERIT.findIndex((x) => x[0] === V.bolum);
    if (i !== e) { y.style.setProperty('--don', (i > e ? 58 : -58) + 'deg'); clearTimeout(V.dt); V.dt = setTimeout(() => y.style.setProperty('--don', '0deg'), 340); }
    y.style.setProperty('--i', i); V.bolum = b; V.alt = alt; V.imza = ''; kok.dataset.bolum = b; S.sekme = b === 'rapor' ? 'karne' : 'ozet';
    if (alt === 'ekip' && !DEMO) K.ekipYukle();
    if (V.dunya) V.dunya.yonel(b); ciz(true); if (V.dunya) V.dunya.yonel(b);
  }

  /* ---------- dünya ---------- */
  function dunyaVer(v) {
    if (!V.dunya) return;
    const gor = v.bayat ? [] : v.aktif, il = ((S.karne && S.karne.veri && S.karne.veri.ilceler) || []).map((x) => ({ ad: x.ad, n: +x.n || 0, yer: nokta({ ilce: x.ad }) })).filter((x) => x.yer);
    // Aynı merkeze düşen (konumu bilinmeyen) kayıtlar üst üste binmesin
    const say = {}, yay = (p) => { const a = p.map((x) => x.toFixed(1)).join(), n = say[a] = (say[a] || 0) + 1; return n === 1 ? p : [p[0] + Math.cos(n * 2.4) * .9 * Math.sqrt(n - 1), p[1] + Math.sin(n * 2.4) * .9 * Math.sqrt(n - 1)]; };
    const talepler = gor.map((t) => ({ id: t.id, dk: t.dk, sv: t.sv, ad: yerYaz(t.nereden), yer: nokta(t.nereden), hedef: nokta(t.nereye) })).filter((t) => t.yer); if (talepler[0]) talepler[0].ilk = true; talepler.forEach((t) => { t.yer = yay(t.yer); });
    const veri = { talepler, sos: v.sosAcik.map((x) => ({ id: x.id, yer: sayiMi(x.enlem) ? nokta(x) : null })).filter((x) => x.yer), isler: v.isler.map((j) => ({ id: j.id, yer: nokta(j.nereden), hedef: nokta(j.nereye) })), ilceler: il, enCok: Math.max(1, ...il.map((x) => x.n)),
      soforler: v.soforler.filter((s) => sayiMi(s.enlem) && sayiMi(s.boylam)).map((s) => ({ id: s.id, ad: s.ad, durum: s.durum, acik: s.cevrimici, eski: !s.konum_ms || v.now - s.konum_ms > 18e5, yer: nokta(s) })).filter((s) => s.yer) };
    V.dunya.guncelle(veri);
    const im = talepler.map((t) => t.id).join() + '|' + veri.sos.map((s) => s.id).join(); if (V.dimza !== im) { V.dimza = im; V.dunya.yonel(); }
  }
  function cerceve() { if (!V.dunya) return; const h = innerHeight, g = GOMULU[V.alt || V.bolum]; V.dunya.cerceve(dar.matches ? { sol: 0, sag: 0, ust: 60, alt: h * .56 } : { sol: g ? 0 : 420, sag: 0, ust: 20, alt: 30 }); }
  async function dunyaKur() {
    const dusuk = dar.matches || matchMedia('(pointer:coarse)').matches || (navigator.deviceMemory || 8) <= 4;
    try {
      const m = await import('./dunya.js?v=3'); V.dunyaya = m.dunyaya;
      await Promise.race([Promise.all([document.fonts.load('800 40px Overpass', 'Şğ'), document.fonts.load('900 40px Overpass')]), new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
      const d = await m.kur(tuval, { dusuk, azHareket, sec: (tur, id) => { if (tur === 'talep') { d.odakla(tur, id); talepAc(id); } else if (tur === 'sofor') { d.odakla(tur, id); soforAc(id); } else d.odakla(tur, id); } });
      if (V.kapandi) return; V.dunya = d;
      d.koptu = () => { kok.classList.remove('hazir'); V.dunya = null; bildir('3 boyutlu harita bu cihazda durdu. Diğer her şey çalışıyor.'); };
      d.yavas = () => { if (!V.dur) { IS.hareket(); bildir('Bu cihazda harita yavaş kaldı, sade görünüme geçtim. Diğer bölümünden açabilirsin.'); } };
      d.dinle((o) => { V.ms = o.oynuyor || /[?&]saat=/.test(location.search) ? o.ms : 0; const g = o.yuk < -1 ? 'gece' : 'gunduz'; if (document.body.dataset.isik !== g) document.body.dataset.isik = g; saatCiz({ ms: V.ms || Date.now() }); });
      cerceve(); dunyaVer(oku()); d.yonel(V.bolum); if (!azHareket) d.giris(); d.baslat(); requestAnimationFrame(() => kok.classList.add('hazir')); V.html = null; ciz();
    } catch (e) { console.warn('v2 dünyası açılmadı', e); V.dunya = null; }
  }

  /* ---------- pencereler ---------- */
  const pen = (ic, renk = 'beyaz') => { pencere.innerHTML = '<div class="lv ' + renk + '">' + ic + '</div>'; if (!pencere.open) pencere.showModal(); return pencere; };
  const kapatD = '<button class="dg ikinci" data-is="kapat">Kapat</button>';
  const onay = (baslik, metin, evet, tehlike, yaz) => new Promise((r) => {
    pen('<h2>' + esc(baslik) + '</h2><p>' + esc(metin) + '</p>' + (yaz ? '<label for="v2yaz">Onay için adını yaz: ' + esc(yaz) + '</label><input type="text" id="v2yaz" autocomplete="off">' : '') + '<div class="dgler"><button class="dg ikinci" data-o="0">Vazgeç</button><button class="dg' + (tehlike ? ' tehlike' : '') + '" data-o="1">' + esc(evet) + '</button></div>');
    let c = false; pencere.querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => { if (b.dataset.o === '1' && yaz && pencere.querySelector('#v2yaz').value.trim() !== yaz) { pencere.querySelector('#v2yaz').focus(); return; } c = b.dataset.o === '1'; pencere.close(); }; });
    pencere.addEventListener('close', () => r(c), { once: true });
  });
  const dl = (l) => '<dl>' + l.filter((x) => x[1]).map(([a, b]) => '<dt>' + a + '</dt><dd>' + esc(b) + '</dd>').join('') + '</dl>';
  const tamYer = (y) => (y ? y.adres || [y.ilce, y.il].filter(Boolean).join(', ') : '');
  function talepAc(id) {
    const v = oku(), t = v.talepler.find((x) => String(x.id) === String(id)); if (!t) return; const km = yolKm(t.nereden, t.nereye);
    pen('<h2>' + esc(yerYaz(t.nereye)) + '</h2><p>' + esc(yerYaz(t.nereden)) + ' çıkışı, ' + t.dk + ' dakikadır bekliyor</p>' + dl([['Alış', tamYer(t.nereden)], ['Varış', tamYer(t.nereye)], ['Mesafe', km && 'yaklaşık ' + Math.round(km) + ' km (ana yollardan)'], ['Tutar', t.tutar && t.tutar + ' TL'], ['Geliş saati', trSaat(t.olusma)], ['Tür', { anlik: 'Anlık', planli: 'Planlı' }[t.tip]]]) +
      '<div class="dgler"><button class="dg" data-is="ata" data-id="' + esc(t.id) + '"' + (bekleyen('ata', t.id) ? ' disabled' : '') + '>Şoför ata</button><a class="dg ikinci" href="' + esc(K.harita(t.nereden || {})) + '" target="_blank" rel="noopener">Google Haritalar</a><a class="dg ikinci" href="' + ADMIN + 'admin/ilanlar/' + encodeURIComponent(t.tip || 'anlik') + '/' + encodeURIComponent(t.id) + '" target="_blank" rel="noopener">Sitede aç</a>' + kapatD + '</div>');
  }
  function soforAc(id) {
    const v = oku(), s = v.soforler.find((x) => String(x.id) === String(id)); if (!s) return;
    pen('<h2>' + esc(s.ad) + '</h2>' + dl([['Durum', s.durum], ['Uygulama', s.cevrimici ? 'açık' : 'kapalı'], ['Hız', s.hiz != null && s.hiz + ' km/sa'], ['Konum', s.konum_ms ? once(s.konum_ms) + ' alındı' : 'yok'], ['Rezervasyon', rezleri(v, s).join('; ')], ['Telefon', s.telefon]]) + '<div class="dgler">' + ara(s.telefon, 'Ara', 'dg') + (sayiMi(s.enlem) ? '<a class="dg ikinci" href="' + esc(K.harita(s)) + '" target="_blank" rel="noopener">Google Haritalar</a>' : '') + kapatD + '</div>');
  }
  const AT = { t: null, sec: null, tumu: false };
  function ataAc(t, tumu) { AT.t = t; AT.sec = null; AT.tumu = !!tumu; ataCiz(); }
  function ataCiz() {
    const t = AT.t, v = oku(), l = v.soforler.filter((s) => AT.tumu || s.durum === 'Müsait').map((s) => ({ s, k: sayiMi(s.enlem) && nokta(t.nereden) && (yolKm(s, t.nereden) ?? K.km(...((p, q) => [p.enlem, p.boylam, q.enlem, q.boylam])(yerBul(s) || { enlem: +s.enlem, boylam: +s.boylam }, yerBul(t.nereden)))) || null })).sort((a, b) => (a.k == null) - (b.k == null) || (a.k || 0) - (b.k || 0));
    pen('<h2>Kim gitsin?</h2><p>' + esc(yerYaz(t.nereden)) + ' çıkışı, ' + esc(yerYaz(t.nereye)) + (t.tip === 'rezervasyon' ? '. ' + esc(gunSaat(t.zaman)) : '') + '</p>' + (l.length ? l.map(({ s, k }) => '<button class="secenek" data-is="sec" data-id="' + esc(s.id) + '" aria-pressed="' + (AT.sec === String(s.id)) + '">' + plaka(s) + '<small>' + esc([s.durum !== 'Müsait' ? s.durum : '', k ? '~' + K.kmYaz(k) + ' uzakta' : '', s.konum_ms ? 'konum ' + once(s.konum_ms) : 'konumu yok'].filter(Boolean).join(', ')) + '</small></button>').join('') : '<p style="margin-top:12px;font-weight:700">Müsait şoför yok.</p>') +
      '<p style="margin-top:12px"><button data-is="tumu" style="background:none;border:0;padding:10px 0;font:inherit;font-weight:700;color:var(--mavi);text-decoration:underline;text-underline-offset:3px;cursor:pointer">' + (AT.tumu ? 'Yalnız müsaitleri göster' : 'Meşgul ve çevrimdışı şoförleri de göster') + '</button></p><div class="dgler"><button class="dg ikinci" data-is="kapat">Vazgeç</button><button class="dg" data-is="atayap"' + (AT.sec ? '' : ' disabled') + '>Şoförü ata</button></div><p class="soluk" style="margin-top:12px">Atamayı izleyen cihaz siteye yazar, birkaç saniye sürer.</p>');
  }
  function yanitAc(t, basv) {
    const metin = K.yanitOner(t, basv);
    pen('<h2>' + esc(t.ad || 'Kişi') + '</h2><p class="soluk">' + esc(kimYaz(K.kimlik(t, basv))) + '</p><div class="sohbet">' + (t.mesajlar || []).map((m) => '<div class="soz' + (m.kim === 'destek' ? ' biz' : '') + '">' + esc(m.metin) + '<small>' + esc(m.zaman) + '</small></div>').join('') + '</div><label for="v2yanit">Cevabın</label><textarea id="v2yanit" rows="8" maxlength="3000"' + (metin ? '' : ' placeholder="Yalnız teşekkür etmiş, cevap gerekmiyor."') + '></textarea>' +
      '<div class="dgler"><button class="dg" id="v2gonder">Cevabı gönder</button><button class="dg ikinci" id="v2gerekmez">Cevap gerekmiyor</button><a class="dg ikinci" href="' + ADMIN + 'admin/destek-talepleri/' + encodeURIComponent(t.tip) + '/' + encodeURIComponent(t.id) + '" target="_blank" rel="noopener">Sitede aç</a>' + kapatD + '</div>');
    const m = pencere.querySelector('#v2yanit'); m.value = metin;
    pencere.querySelector('#v2gonder').onclick = (e) => { const x = m.value.trim(); if (!x) { m.focus(); return; } pencere.close(); komutGonder({ tur: 'destek_cevap', ilan_tipi: t.tip, ilan_id: String(t.id), metin: x }, e.target, t.ad || 'Kişi'); };
    pencere.querySelector('#v2gerekmez').onclick = async (e) => { await K.tikle({ no: K.destekAnahtar(t), ad: t.ad || 'Talep' }, e.target); pencere.close(); };
  }
  async function ekipEkle() {
    pen('<h2>Ekibe kişi ekle</h2><p class="soluk">Bu e-postayla Kokpit\'e kayıt olup girer.</p><label for="ekE">E-posta</label><input id="ekE" type="email" autocomplete="off"><label for="ekA">Ad</label><input id="ekA" type="text" maxlength="30"><label for="ekR">Yetki</label><select id="ekR"><option value="uye">Üye</option><option value="yonetici">Yönetici (kişi ekleyip çıkarabilir)</option></select><div class="dgler"><button class="dg ikinci" data-is="kapat">Vazgeç</button><button class="dg" id="ekT">Ekibe ekle</button></div>');
    pencere.querySelector('#ekT').onclick = async (o) => { const q = (i) => pencere.querySelector(i), e = q('#ekE').value.trim(), a = q('#ekA').value.trim(); if (!e) return q('#ekE').focus(); if (!a) return q('#ekA').focus(); o.target.disabled = true; const { error } = await S.db.rpc('ekip_ekle', { p_email: e, p_ad: a, p_rol: q('#ekR').value }); pencere.close(); bildir(error ? 'Eklenemedi: ' + error.message : a + ' ekibe eklendi'); K.ekipYukle(); };
  }

  /* ---------- dokunuşlar ---------- */
  const IS = {
    merkez: () => V.dunya && V.dunya.yonel(V.bolum), gun: () => { if (V.dunya) V.dunya.gunuOynat(); }, eski: () => kapat(), geri: () => bolumAc(V.bolum), kapat: () => pencere.close(),
    bolum: (d) => bolumAc(d.b), alt: (d) => bolumAc(d.a === 'hsil' && V.bolum === 'destek' ? 'destek' : d.a === 'bildirim' || d.a === 'kampanya' ? V.bolum : 'diger', d.a),
    kay: (d) => { const e = document.getElementById('v2' + d.y); if (e) e.scrollIntoView({ behavior: azHareket ? 'auto' : 'smooth', block: 'center' }); else bildir('Şu an süren yolculuk yok'); },
    goster: (d) => { if (dar.matches) pano.scrollTo({ top: 0, behavior: 'smooth' }); if (!V.dunya || !V.dunya.odakla(d.tur, d.id)) { if (d.tur === 'sofor') soforAc(d.id); else if (d.tur === 'talep') talepAc(d.id); else bildir('Haritada yeri bilinmiyor'); } },
    talep: (d) => { if (V.dunya) V.dunya.odakla('talep', d.id); talepAc(d.id); }, ata: (d) => { const t = oku().talepler.find((x) => String(x.id) === d.id); if (t) ataAc(t); },
    rez: (d) => { const r = oku().rez.find((x) => String(x.id) === d.id); if (!r) return; pen('<h2>' + esc(yerDetay(r.nereye)) + '</h2><p>' + esc(gunSaat(r.zaman)) + '</p>' + dl([['Alış', tamYer(r.nereden)], ['Varış', tamYer(r.nereye)], ['Müşteri', r.musteri], ['Tutar', r.tutar && r.tutar + ' TL'], ['Ödeme', r.odeme], ['Şoför', r.sofor_id ? r.sofor || '#' + r.sofor_id : 'atanmadı'], ['Rezervasyon', '#' + r.id]]) + '<div class="dgler">' + (r.sofor_id || bekleyen('ata', r.id, 'rezervasyon') ? '' : '<button class="dg" data-is="rezata" data-id="' + esc(r.id) + '">Şoför ata</button>') + kapatD + '</div>'); },
    rezata: (d) => { const r = oku().rez.find((x) => String(x.id) === d.id); if (r) ataAc({ ...r, tip: 'rezervasyon' }, true); },
    sec: (d) => { AT.sec = d.id; ataCiz(); }, tumu: () => { AT.tumu = !AT.tumu; ataCiz(); },
    atayap: (d, b) => { const s = oku().soforler.find((x) => String(x.id) === AT.sec); if (!s) return; pencere.close(); komutGonder({ tur: 'ata', ilan_tipi: AT.t.tip, ilan_id: String(AT.t.id), sofor_id: String(s.id) }, b, s.ad); },
    kom: (d, b) => { if (d.k === 'gordum') { K.SES.susYerel = Date.now() + 3e5; K.sesKontrol(); } komutGonder({ tur: d.k }, b); },
    async sosdurum(d, b) { if (d.d === 'Çözüldü' && !await onay('SOS çözüldü mü?', 'SOS ' + d.id + ' kapatılacak.', 'Çözüldü yap')) return; komutGonder({ tur: 'sos_durum', ilan_id: d.id, metin: d.d }, b, 'SOS #' + d.id); },
    yanit: (d) => { const v = oku(), t = v.destek[+d.i]; if (t) yanitAc(t, v.basv); },
    basvuru: (d) => { const b = oku().basv[+d.i]; if (b) pen('<h2>' + esc(b.ad || 'Başvuru') + '</h2>' + dl([['Başvuru', '#' + b.no], ['Tarih', b.tarih], ['Araç', b.arac], ['Ehliyet bitişi', b.ehliyet_bitis], ['SRC', b.src ? 'var' : 'yok'], ['Psikoteknik', b.psiko ? 'var' : 'yok'], ['Telefon', b.telefon]]) + '<div class="dgler">' + ara(b.telefon, 'Ara', 'dg') + '<a class="dg ikinci" href="' + ADMIN + 'admin/sofor-basvurulari" target="_blank" rel="noopener">Sitede aç</a>' + kapatD + '</div><p class="soluk" style="margin-top:12px">Onay ve ret sitede yapılır; belgeler orada.</p>'); },
    tik: (d, b) => { const x = oku().basv[+d.i]; if (x) K.tikle(x, b); },
    async ehliyet(d, b) { const on = d.d === 'onayla'; if (await onay(on ? 'Ehliyet onaylansın mı?' : 'Ehliyet reddedilsin mi?', d.ad + (on ? '. Belgeyi sitede kontrol ettiğinden emin ol.' : ' yeni ehliyetini tekrar yüklemek zorunda kalır.'), on ? 'Onayla' : 'Reddet', !on)) komutGonder({ tur: 'ehliyet_karar', ilan_id: d.id, metin: d.d }, b, d.ad); },
    async hesap(d, b) { const p = d.d === 'pasife_al'; if (await onay(p ? 'Hesap pasife alınsın mı?' : 'Talep reddedilsin mi?', d.ad + (p ? ' uygulamaya giremez. Hesap silinmez.' : ' adlı üyenin hesabı açık kalır.'), p ? 'Pasife al' : 'Reddet', p)) komutGonder({ tur: 'hesap_karar', ilan_id: d.id, metin: d.d }, b, d.ad); },
    async kampdurum(d, b) { const x = (oku().kamp || []).find((q) => String(q.id) === d.id); if (!x) return; const y = x.durum === 'Aktif' ? 'Pasif' : 'Aktif'; if (await onay(x.kupon + (y === 'Aktif' ? ' açılsın mı?' : ' kapatılsın mı?'), y === 'Aktif' ? 'Müşteriler kodu kullanabilecek.' : 'Kod artık kullanılamayacak.', y + ' yap')) komutGonder({ tur: 'kampanya', ilan_tipi: 'durum', ilan_id: String(x.id), metin: JSON.stringify({ durum: y }) }, b, x.kupon); },
    kampduzenle: (d) => K.kampanyaForm(d.id ? (oku().kamp || []).find((q) => String(q.id) === d.id) : null), ekipekle: ekipEkle,
    async ekipcikar(d) { if (!await onay(d.ad + ' ekipten çıkarılsın mı?', 'Kokpit girişi, bildirimleri ve telefondaki izlemesi hemen kapanır.', 'Ekipten çıkar', true, d.ad)) return; const { error } = await S.db.rpc('ekip_cikar', { p_email: d.e }); bildir(error ? 'Çıkarılamadı: ' + error.message : d.ad + ' ekipten çıkarıldı'); K.ekipYukle(); },
    bildirimac: () => K.bildirimAc(), zilayar: () => window.ReactNativeWebView.postMessage('bildirim-ayar'), cikis: async () => { if (await onay('Çıkış yapılsın mı?', 'Bu cihaza artık bildirim gelmez.', 'Çıkış yap')) K.cikisYap(); },
    canli: (d) => { try { localStorage.setItem('sb_v2_hareket', d.d); } catch (e) { /* önemsiz */ } kapat(); document.getElementById('v2Dugme').click(); },
    hareket: () => { V.dur = !V.dur; try { localStorage.setItem('sb_v2_sade', V.dur ? '1' : ''); } catch (e) { /* önemsiz */ } if (V.dur) { if (V.dunya) V.dunya.durdur(); kok.classList.remove('hazir'); isikSaat(); } else if (V.dunya) { V.dunya.baslat(); kok.classList.add('hazir'); } else dunyaKur(); V.html = null; ciz(); }
  };
  const dokun = (e) => { const b = e.target.closest('[data-is],[data-bolum]'); if (!b || b === kok || b.disabled) return; if (b.dataset.is && IS[b.dataset.is]) IS[b.dataset.is](b.dataset, b); else if (b.closest('.yol') && b.dataset.bolum) bolumAc(b.dataset.bolum); };
  kok.addEventListener('click', dokun); pencere.addEventListener('click', dokun);
  // Dünya kapalıyken gece/gündüz kabaca saatten
  const isikSaat = () => { const s = +new Date().toLocaleTimeString('en-GB', { hour: '2-digit', timeZone: 'Europe/Istanbul' }).slice(0, 2); document.body.dataset.isik = s >= 19 || s < 8 ? 'gece' : 'gunduz'; };

  /* ---------- logodaki gözler fareye bakar ---------- */
  const bebek = $$('.bebek'), fare = (e) => { if (e.pointerType !== 'mouse') return; const r = bebek.ownerSVGElement.getBoundingClientRect(), a = Math.atan2(e.clientY - r.top - 14, e.clientX - r.left - 30); bebek.setAttribute('transform', 'translate(' + (Math.cos(a) * 8).toFixed(1) + ' ' + (Math.sin(a) * 8).toFixed(1) + ')'); };
  const boy = () => { cerceve(); if (V.dunya) V.dunya.boyut(); };
  const tus = (e) => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || pencere.open || e.ctrlKey || e.metaKey || e.altKey) return; const n = +e.key; if (n >= 1 && n <= 6) bolumAc(SERIT[n - 1][0]); };
  addEventListener('pointermove', fare, { passive: true }); addEventListener('resize', boy); addEventListener('keydown', tus);

  function kapat() {
    V.kapandi = true; pencere.close(); removeEventListener('pointermove', fare); removeEventListener('resize', boy); removeEventListener('keydown', tus);
    if (V.dunya) V.dunya.bitir(); kok.remove(); pencere.remove(); document.body.classList.remove('v2-acik', 'v2-az'); delete document.body.dataset.isik; S.sekme = 'ozet'; K.kapat();
  }

  /* ---------- açılış ---------- */
  async function giris(hazir) {
    if (azHareket) return;
    const g = document.createElement('div'); g.className = 'v2gir';
    // Yeşil perde; kemerin altındaki boşluk delik. Ok delikten geçer, perde büyür ve kendimizi haritada buluruz.
    g.innerHTML = '<svg viewBox="-200 -200 640 640" preserveAspectRatio="xMidYMid slice"><defs><mask id="v2delik"><rect x="-4000" y="-4000" width="8000" height="8000" fill="#fff"/><path class="dl" d="M85 158A35 35 0 0 1 155 158Z" fill="#000" style="transform-origin:120px 158px;transform:scaleY(0)"/></mask></defs><g class="hep" style="transform-origin:120px 146px"><rect x="-4000" y="-4000" width="8000" height="8000" fill="#00b621" mask="url(#v2delik)"/><g fill="#fff"><g class="gz"><circle cx="94" cy="52" r="19"/><circle cx="146" cy="52" r="19"/></g><path d="M42 158A78 78 0 0 1 198 158L155 158A35 35 0 0 0 85 158Z"/></g></g><path class="ok" fill="#fff" stroke="#fff" stroke-width="4" stroke-linejoin="round" d="M120 142 172 206Q175 215 165 213L120 199 75 213Q65 215 68 206Z"/></svg>';
    document.body.appendChild(g); const q = (s) => g.querySelector(s), an = (e, k, o) => e.animate(k, { fill: 'both', ...o });
    an(q('.gz'), [{ transform: 'translateY(-14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300 });
    await Promise.all([new Promise((r) => setTimeout(r, 420)), Promise.race([hazir, new Promise((r) => setTimeout(r, 4000))])]);   // harita görünmeden kemer açılmasın
    an(q('.dl'), [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 420, easing: 'cubic-bezier(.3,1.2,.4,1)' });
    q('.ok').style.transformOrigin = '120px 158px';
    an(q('.ok'), [{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(16px) scale(1.06)', offset: .3 }, { transform: 'translateY(-26px) scale(.10)', opacity: 1, offset: .92 }, { transform: 'translateY(-28px) scale(.05)', opacity: 0 }], { duration: 820, delay: 100, easing: 'cubic-bezier(.5,0,.4,1)' });
    return an(q('.hep'), [{ transform: 'scale(1)' }, { transform: 'scale(60)' }], { duration: 1150, delay: 700, easing: 'cubic-bezier(.7,0,.75,.35)' }).finished.then(() => g.remove(), () => g.remove());
  }

  document.getElementById('uygulama').innerHTML = '';   // aynı kimlikli düğmeler iki yerde olmasın; dönünce yeniden çizilir
  document.body.append(kok, pencere); document.body.classList.add('v2-acik'); document.body.classList.toggle('v2-az', azHareket); isikSaat();
  try { V.dur = localStorage.getItem('sb_v2_sade') === '1'; } catch (e) { /* önemsiz */ }
  S.v2 = () => ciz();
  // Harita üstünde de liste kaysın: tekerlek listeye gider; telefonda harita boşluğu panonun parçasıdır, yana sürükleme ve dokunma haritaya iletilir
  tuval.addEventListener('wheel', (e) => { if (!e.ctrlKey) pano.scrollTop += e.deltaY * (e.deltaMode ? 30 : 1); }, { passive: true });
  pano.addEventListener('pointerdown', (e) => { if (e.target === pano && dar.matches) tuval.dispatchEvent(new PointerEvent('pointerdown', e)); });
  // Sosyal/Ofis içindeki düğmeler pencereyi değil panoyu başa sarsın
  direk.addEventListener('click', (e) => { if (dar.matches && e.target.closest('[data-hesap],[data-hesapcik],[data-gun],[data-gonderi],[data-geri]')) pano.scrollTop = 0; });
  new MutationObserver(() => cerceve()).observe(kok, { attributes: true, attributeFilter: ['data-genis'] });
  if (/[?&]bolum=(\w+)/.test(location.search) && SERIT.some((x) => x[0] === RegExp.$1)) { V.bolum = RegExp.$1; $$('.yol').style.setProperty('--i', SERIT.findIndex((x) => x[0] === V.bolum)); }
  ciz(true);
  giris(V.dur ? null : dunyaKur()).then(() => ciz(true));
}
