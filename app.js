/* Şoför Bey Kokpit (web paneli)
   Veri: eklentinin buluta yazdığı özet (durum tablosu). Panelden yapılan işler komutlar tablosuna yazılır,
   açık olan eklenti yürütür (şoför atama dahil). Demo: adrese ?demo=1 eklenir (bulut kullanılmaz). */
(function () {
  'use strict';
  const C = window.SB_CONFIG;
  const ADMIN = 'https://soforbey.com/';
  const LOGO = C.logo || 'ikon-192.png';
  const DEMO = /[?&]demo=1/.test(location.search);
  // Panelin "Yenilikler" kartı (her yeni sürümde surum değişir, maddeler yenilenir)
  const YENILIK = {
    surum: '2026-12-25', tarih: '25 Aralık',
    maddeler: [
      ['Videolar bölümü geldi. ', 'Sosyal > Videolar: ham çekimi yükle, bilgisayardan indir, bitmiş videoyu metniyle Instagram\'a gönder ya da linkini ver.'],
      ['Kepli Bey durumu gösteriyor. ', 'Yeni talep, geciken talep, SOS, ödeme ve müsait şoför olmaması tek bakışta anlaşılır.'],
      ['Özet sadeleşti. ', 'Yapılacaklar tek listede, sayılar satırın sağında.']
    ]
  };
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const S = { db: null, kul: null, ekip: null, durum: null, guncelleme: 0, komutlar: [], tikler: {}, ata: null, secili: null, tumu: false, sekme: 'ozet' };
  try { S.sekme = localStorage.getItem('sb_sekme') || 'ozet'; } catch (e) { /* önemsiz */ }
  if (S.sekme === 'harita') S.sekme = 'talep';
  if (S.sekme === 'post') S.sekme = 'sosyal';   // 2026-12-13: Post Onayı kaldırıldı, yerini Sosyal aldı   // v3: Harita artık Operasyon'un içinde

  /* ---------------- yardımcılar ---------------- */
  const trSaat = (ms) => new Date(ms).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });
  function sure(ms) {
    const m = Math.max(0, Math.floor(ms / 60000));
    if (m < 1) return 'az önce';
    if (m < 60) return m + ' dk';
    if (m < 1440) return Math.floor(m / 60) + ' saat';
    return Math.floor(m / 1440) + ' gün';
  }
  // v3: zaman damgasından Türkçe "8 dakika önce" (dayjs); kütüphane yüklenmediyse eski yazım
  const DJ = window.dayjs && window.dayjs_plugin_relativeTime ? (dayjs.extend(window.dayjs_plugin_relativeTime), dayjs.locale('tr'), dayjs) : null;
  function once(t) {
    const ms = typeof t === 'number' ? t : Date.parse(t);
    if (!sayiMi(ms)) return '';
    if (Date.now() - ms < 60000) return 'az önce';
    return DJ ? DJ(Math.min(ms, Date.now())).fromNow() : sure(Date.now() - ms) + ' önce';
  }
  function km(a1, o1, a2, o2) {
    const R = 6371, r = Math.PI / 180;
    const x = Math.sin((a2 - a1) * r / 2) ** 2 + Math.cos(a1 * r) * Math.cos(a2 * r) * Math.sin((o2 - o1) * r / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  const kmYaz = (k) => (k < 10 ? k.toFixed(1).replace('.', ',') : String(Math.round(k))) + ' km';
  const sayiMi = (v) => v !== null && v !== undefined && v !== '' && !isNaN(+v);
  const ikon = (ad) => '<svg aria-hidden="true"><use href="#i-' + ad + '"/></svg>';
  // Maskot "Kepli Bey" (logodan: noktalar göz, kemer omuz, ok gövde). Pozlar: yolunda, sos, bekliyor, uyku.
  const maskot = (poz) => {
    const gece = poz === 'uyku';
    const kep = '<use href="#m-kep" fill="' + (gece ? '#00b621' : '#0a5a1c') + '"' + (poz === 'sos' ? ' transform="translate(0 -8)"' : gece ? ' transform="rotate(-12 120 30)"' : '') + '/>';
    const goz = (cx, bx, by, r) => '<g class="m-goz"><circle cx="' + cx + '" cy="74" r="' + (r || 17) + '" fill="#fff"/><circle cx="' + bx + '" cy="' + by + '" r="6.5" fill="#13261a"/></g>';
    const yuz = {
      yolunda: '<path d="M79 80 Q94 62 109 80M131 80 Q146 62 161 80" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/><path d="M104 96 Q120 116 136 96 Z" fill="#13261a" stroke="#13261a" stroke-width="3" stroke-linejoin="round"/>',
      sos: '<circle cx="94" cy="76" r="20" fill="#fff"/><circle cx="94" cy="76" r="5" fill="#13261a"/><circle cx="146" cy="76" r="20" fill="#fff"/><circle cx="146" cy="76" r="5" fill="#13261a"/><ellipse cx="120" cy="106" rx="7" ry="9" fill="#13261a"/>',
      bekliyor: goz(94, 89, 68) + goz(146, 141, 68) + '<path d="M110 100 H130" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>',
      uyku: '<path d="M80 76 Q94 88 108 76M132 76 Q146 88 160 76" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/><circle cx="120" cy="102" r="5" fill="#13261a"/><text x="180" y="62" font-size="26" font-weight="800" fill="#fff" font-family="Barlow,sans-serif">z</text>'
    }[poz] || '';
    return '<svg class="maskot" viewBox="0 0 240 240" aria-hidden="true"><rect width="240" height="240" fill="' + (gece ? '#06401a' : '#00b621') + '"/>' +
      '<g transform="translate(18 14) scale(.85)">' + kep + yuz + '<use href="#m-govde"/></g></svg>';
  };
  const maskotBos = (poz, baslik, alt) => '<div class="maskot-bos">' + maskot(poz) + '<b>' + esc(baslik) + '</b>' + (alt ? '<span>' + esc(alt) + '</span>' : '') + '</div>';
  const ALAN_BITIS = Date.parse('2027-08-10T23:59:00+03:00');   // soforbey.com alan adı son günü
  const ik = (ad) => '<svg class="ik" aria-hidden="true"><use href="#i-' + ad + '"/></svg>'; // yazı içi ikon (eski emojilerin yerine)
  let bildTimer = 0;
  function bildir(t) {
    const b = $('bildirim');
    b.textContent = t;
    b.classList.add('goster');
    clearTimeout(bildTimer);
    bildTimer = setTimeout(() => b.classList.remove('goster'), 3500);
  }
  function seviye(yasDk, e) {
    if (yasDk >= e.acil) return ['acil', 'ACİL', 'var(--kirmizi)'];
    if (yasDk >= e.alarm) return ['alarm', 'ALARM', 'var(--turuncu)'];
    if (yasDk >= e.soft) return ['uyari', 'UYARI', 'var(--sari)'];
    return ['ok', 'yeni', 'var(--yesil)'];
  }
  // Mahalle/semt ve sokakla: "Davutlar, 09430 Kuşadası/Aydın, Türkiye" → "Davutlar, Kuşadası". Adreste ilçeden fazlası yoksa yalnız ilçe.
  function yerDetay(y) {
    if (!y || !y.adres) return yerYaz(y);
    const ilce = y.ilce || '', il = y.il || '', genel = [ilce, il, ilce + '/' + il, 'Türkiye', 'Turkey'].map(kucukTr);
    const p = String(y.adres).split(',').map((x) => x.trim().replace(/^[2-9CFGHJMPQRVWX]{4,8}\+[2-9CFGHJMPQRVWX]{2,3}\s*/, ''))   // baştaki Google konum kodu (V7X5+8Q)
      .filter((x) => x && !/^\d{5}(\s|$)/.test(x) && !genel.includes(kucukTr(x)));
    return p.length ? p.concat(ilce || []).join(', ') : yerYaz(y);
  }
  function yerYaz(y) {
    if (!y) return '?';
    return y.ilce || y.il || y.adres || '?';
  }

  /* ---------------- çizim ---------------- */
  // adim: giris | kayit | unuttum | yenisifre | bilgi
  function cizGiris(adim, email, mesaj, iyi) {
    const baslik = { giris: 'Giriş', kayit: 'İlk kez: hesap oluştur', unuttum: 'Şifremi unuttum', yenisifre: 'Yeni şifre belirle', bilgi: '' }[adim];
    let h = '<div class="giris"><img class="logo" src="' + LOGO + '" alt="Şoför Bey"><h1>Şoför Bey Kokpit</h1><p>' + esc(baslik) + '</p>';
    if (adim !== 'yenisifre' && adim !== 'bilgi') {
      h += '<input id="eposta" type="email" autocomplete="email" placeholder="E-posta" value="' + esc(email || '') + '">';
    }
    if (adim === 'giris' || adim === 'kayit' || adim === 'yenisifre') {
      h += '<input id="sifre" type="password" autocomplete="' + (adim === 'giris' ? 'current-password' : 'new-password') + '" placeholder="' + (adim === 'giris' ? 'Şifre' : 'Şifre (en az 8 karakter)') + '">';
    }
    if (adim !== 'bilgi') {
      h += '<button class="btn mavi" id="tamam">' + { giris: 'Giriş yap', kayit: 'Hesap oluştur', unuttum: 'Sıfırlama bağlantısı gönder', yenisifre: 'Kaydet' }[adim] + '</button>';
    }
    h += '<div class="hata" id="hata" style="' + (iyi ? 'color:#8fe3b0' : '') + '">' + esc(mesaj || '') + '</div>';
    if (adim === 'giris') h += '<p style="margin-top:14px"><a href="#" data-git="kayit" style="color:var(--mavi)">İlk kez mi giriyorsun? Hesap oluştur</a><br><a href="#" data-git="unuttum" style="color:var(--soluk);font-size:13px">Şifremi unuttum</a></p>';
    else if (adim !== 'yenisifre') h += '<p style="margin-top:14px"><a href="#" data-git="giris" style="color:var(--mavi)">Girişe dön</a></p>';
    $('uygulama').innerHTML = h + '</div>';
    document.querySelectorAll('[data-git]').forEach((a) => { a.onclick = (e) => { e.preventDefault(); cizGiris(a.dataset.git, $('eposta') ? $('eposta').value : email); }; });
    const btn = $('tamam');
    if (!btn) return;
    const calis = () => girisIslem(adim);
    btn.onclick = calis;
    document.querySelectorAll('.giris input').forEach((i) => { i.onkeydown = (e) => { if (e.key === 'Enter') calis(); }; });
  }
  async function girisIslem(adim) {
    const email = $('eposta') ? $('eposta').value.trim().toLowerCase() : '';
    const sifre = $('sifre') ? $('sifre').value : '';
    const hata = (t) => { $('hata').textContent = t; $('tamam').disabled = false; };
    if (adim !== 'yenisifre' && !/^\S+@\S+\.\S+$/.test(email)) return hata('Geçerli bir e-posta yazın.');
    if ((adim === 'kayit' || adim === 'yenisifre') && sifre.length < 8) return hata('Şifre en az 8 karakter olmalı.');
    $('tamam').disabled = true;
    const donus = location.origin + location.pathname;
    if (adim === 'giris') {
      const { error } = await S.db.auth.signInWithPassword({ email, password: sifre });
      if (error) return hata(/confirm/i.test(error.message) ? 'Önce e-postana gelen onay bağlantısına tıkla.' : 'E-posta ya da şifre yanlış.');
      return basla();
    }
    if (adim === 'kayit') {
      const { data, error } = await S.db.auth.signUp({ email, password: sifre, options: { emailRedirectTo: donus } });
      if (error) return hata(/registered|exists/i.test(error.message) ? 'Bu e-postayla hesap zaten var, giriş yapın.' : /rate|seconds/i.test(error.message) ? 'Çok sık denendi, biraz bekleyin.' : 'Olmadı: ' + error.message);
      if (data.session) return basla();
      return cizGiris('giris', email, 'Onay e-postası gönderildi. E-postadaki bağlantıya tıkla, sonra buradan giriş yap.', true);
    }
    if (adim === 'unuttum') {
      const { error } = await S.db.auth.resetPasswordForEmail(email, { redirectTo: donus });
      if (error) return hata(/rate|seconds/i.test(error.message) ? 'Çok sık denendi, biraz bekleyin.' : 'Olmadı: ' + error.message);
      return cizGiris('giris', email, 'Sıfırlama bağlantısı gönderildi. E-postadaki bağlantıya tıkla.', true);
    }
    if (adim === 'yenisifre') {
      const { error } = await S.db.auth.updateUser({ password: sifre });
      if (error) return hata('Olmadı: ' + error.message);
      history.replaceState(null, '', donus);
      basladi = false;
      return basla();
    }
  }

  // ---- Alarm sesi (2026-11-23): panel açıkken alarm aktifse "Gördüm" denene kadar tekrarlayan uyarı sesi ----
  // Kütüphanesiz (Web Audio). Telefon uygulamasının içinde çalmaz: orada telefon kendisi çalar (1.8.0).
  // Tarayıcı sesi ancak bir dokunuştan sonra açar → "Alarm sesini aç" düğmesi; seçim sb_ses'te hatırlanır.
  const SES = { ctx: null, zaman: null, susYerel: 0 };
  const sesIzinli = () => { try { return localStorage.getItem('sb_ses') === '1'; } catch (e) { return false; } };
  function sesAc() {
    try {
      SES.ctx = SES.ctx || new (window.AudioContext || window.webkitAudioContext)();
      try { localStorage.setItem('sb_ses', '1'); } catch (e) { }
      if (SES.ctx.state !== 'running') { SES.ctx.resume().then(sesKontrol, () => { }); return; }
    } catch (e) { }
    sesKontrol();
  }
  function sesBip() {
    const c = SES.ctx; if (!c || c.state !== 'running') return;
    const g = c.createGain(); g.connect(c.destination);
    const t0 = c.currentTime;
    for (let i = 0; i < 6; i++) {   // iki tonlu siren, ~1,5 sn
      const o = c.createOscillator(); o.type = 'square'; o.frequency.value = i % 2 ? 660 : 880;
      o.connect(g); o.start(t0 + i * 0.25); o.stop(t0 + i * 0.25 + 0.22);
    }
    g.gain.setValueAtTime(0.18, t0);
  }
  function sesKontrol() {
    if (window.ReactNativeWebView || C.uygulama || DEMO && !/[?&]ses=1/.test(location.search)) return;
    const d = S.durum || {}; const al = d.alarm || {}; const now = Date.now();
    const bayat = !S.guncelleme || now - S.guncelleme > C.bayatSn * 1000;
    const calsin = !bayat && al.aktif === true && !(al.susturma_bitis > now) && SES.susYerel < now;
    const hazir = SES.ctx && SES.ctx.state === 'running';
    let dugme = document.getElementById('sesAcDugme');
    const goster = !hazir && (calsin || !sesIzinli());
    if (goster && !dugme) {
      dugme = document.createElement('button');
      dugme.id = 'sesAcDugme'; dugme.type = 'button';
      dugme.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:84px;z-index:60;border:0;border-radius:999px;padding:10px 18px;font-weight:600;font-size:15px;font-family:inherit;color:#fff;background:#00B621;box-shadow:0 4px 14px rgba(0,0,0,.25)';
      dugme.onclick = sesAc;
      document.body.appendChild(dugme);
    }
    if (dugme) {
      if (!goster) dugme.remove();
      else { dugme.textContent = calsin ? 'Alarm çalıyor, sesi açmak için dokun' : 'Alarm sesini aç'; dugme.style.background = calsin ? '#d92d20' : '#00B621'; }
    }
    if (calsin && hazir && !SES.zaman) { sesBip(); SES.zaman = setInterval(sesBip, 2500); }
    if ((!calsin || !hazir) && SES.zaman) { clearInterval(SES.zaman); SES.zaman = null; }
  }
  // Daha önce izin verildiyse sayfadaki ilk dokunuş sesi yeniden açar (tarayıcı kuralı)
  document.addEventListener('pointerdown', () => { if (sesIzinli() && !(SES.ctx && SES.ctx.state === 'running')) sesAc(); }, { capture: true });

  function ciz() {
    // v3 tanıtım turu açıkken menü yeniden çizilirse tur yerini kaybeder; tur bitince bir kez çizilir
    if (S.turAcik) { S.turBekleyen = true; return; }
    if (soYaziyor()) { SO.bekleyen = true; return; }   // metin yazılırken yeniden çizim telefonda klavyeyi kapatıyordu; yazı bitince çizilir
    if (ofYaziyor()) { OF.bekleyen = true; return; }   // Ofis görev kutusu için de aynısı
    sesKontrol();
    v2Dugme();
    if (S.v2) { S.v2(); return; }   // Kokpit v2 açıkken ekranı o çizer; veri, ses ve komutlar burada kalır
    const d = S.durum || {};
    const now = Date.now();
    const es = d.esikler || {}, e = { soft: +es.soft || 3, alarm: +es.alarm || 5, acil: +es.acil || 10 };   // buluttan gelir, HTML'e basılır: yalnız sayı
    const yas = S.guncelleme ? now - S.guncelleme : Infinity;
    const bayat = yas > C.bayatSn * 1000;
    const talepler = (d.talepler || []).map((t) => Object.assign({}, t, { yasDk: (now - t.olusma) / 60000 }))
      .sort((a, b) => (!!a.sessiz - !!b.sessiz) || (a.olusma - b.olusma));
    const aktif = talepler.filter((t) => !t.sessiz);
    const soforler = d.soforler || [];
    const musait = soforler.filter((s) => s.durum === 'Müsait');
    const od = d.odemeler || {};
    const odSayi = Math.max(+od.rozet || 0, (od.iban || []).length);

    let h = '';
    if (DEMO) h += '<div class="etiket">DEMO · örnek veri</div>';
    const sosList = Array.isArray(d.sos) ? d.sos : [];
    // Üst yeşil bant (logodaki kemerle biter). SOS varsa beyaz şerit bandın içinde; Operasyon'da kartın kendisi görünür.
    h += '<div class="bant"><header><img class="logo" src="' + LOGO + '" alt="Şoför Bey"><div><h1>Kokpit</h1><small>' +
      esc(S.ekip ? S.ekip.ad : '') + (d.merkez ? '<br>' + (S.guncelleme && !bayat ? 'İzleyen: ' : 'Son izleyen: ') + esc(d.merkez) : '') + '</small></div>' +
      '<div class="saat">' + trSaat(now) + '<br><small>' + (S.guncelleme ? (yas < 60000 ? 'az önce güncellendi' : once(S.guncelleme) + ' güncellendi') : 'veri yok') + '</small></div>' +
      '<button class="ikonbtn' + (S.sekme === 'kayit' ? ' on' : '') + '" data-sekme="kayit" id="kayitAc" title="Kayıtlarda ara" aria-label="Kayıtlarda ara">' + ikon('ara') + '</button>' +
      '<button class="ikonbtn' + (S.sekme === 'ofis' ? ' on' : '') + '" data-sekme="ofis" id="ofisAc" title="Ofis (yapay zekâ ekibi)" aria-label="Ofis">' + ikon('ofis') + '</button>' +
      (window.ReactNativeWebView ? '<button class="ikonbtn" id="bildAyar" title="Bildirim ayarları" aria-label="Bildirim ayarları">' + ikon('zil') + '</button>' : '') +
      (DEMO ? '' : '<button class="ikonbtn" id="cikis" title="Çıkış" aria-label="Çıkış">' + ikon('cikis') + '</button>') + '</header>' +
      (sosList.length && S.sekme !== 'talep' && !(S.sekme === 'ozet' && sosList.some((x) => x.durum !== 'İnceleniyor' && x.durum !== 'Çözüldü')) ? '<a class="sos-bant" href="#" data-sekme="talep">' + ikon('uyari') + (sosList.length > 1 ? sosList.length + ' SOS bildirimi var' : 'SOS bildirimi var') + '<u>Aç</u></a>' : '') +
      (ALAN_BITIS - now < 30 * 86400000 ? '<a class="sos-bant" href="#" data-sekme="ozet">' + ikon('uyari') + 'soforbey.com alan adı ' + (ALAN_BITIS > now ? Math.ceil((ALAN_BITIS - now) / 86400000) + ' gün içinde bitiyor' : 'SÜRESİ DOLDU') + '<u>Yenile</u></a>' : '') +
      '</div>';

    // Yenilikler: panel güncellenince her telefonda bir kez (Tamam'a basılana kadar) görünür.
    // Yeni sürümde YENILIK.surum değiştirilir ve maddeler yazılır.
    let yenilikGordu = '';
    try { yenilikGordu = localStorage.getItem('sb_yenilik_gordu') || ''; } catch (e) { yenilikGordu = YENILIK.surum; }
    const sosAktif = sosList.filter((x) => x.durum !== 'İnceleniyor' && x.durum !== 'Çözüldü');
    let yenilikH = '';
    if (yenilikGordu !== YENILIK.surum) {
      yenilikH += '<div class="kart yenilik"><button class="satir yap" id="yenilikAc" aria-expanded="' + !!S.yenilikAc + '"><div class="ad">Yenilikler, ' + esc(YENILIK.tarih) + '</div><span class="ok">' + (S.yenilikAc ? '⌃' : '›') + '</span></button>' +
        (S.yenilikAc ? '<ul>' + YENILIK.maddeler.map((m) => '<li><b>' + esc(m[0]) + '</b>' + esc(m[1]) + '</li>').join('') +
          '</ul><button class="btn yesil" id="yenilikTamam">Tamam</button>' : '') + '</div>';
    }

    // Telefon bildirimi
    if (S.bildirim === 'kapali') h += '<div class="serit sari" style="display:flex;align-items:center;gap:10px"><span style="flex:1">' + ik('zil') + 'Alarm gelince telefonun çalsın mı?</span><button class="atabtn" id="bildirimAc">Bildirimleri aç</button></div>';
    else if (S.bildirim === 'ios') h += '<div class="serit sari">' + ik('zil') + 'Bildirim için: Safari\'de alttaki Paylaş düğmesi → <b>Ana Ekrana Ekle</b>, sonra paneli ana ekrandaki simgeden açın.</div>';
    else if (S.bildirim === 'engelli') h += '<div class="serit sari">' + ik('zil') + 'Bildirimler engellenmiş. Telefon ayarlarından bu uygulamaya bildirim izni verin.</div>';

    // Uyarı şeritleri
    if (!S.guncelleme) h += '<div class="serit kirmizi">' + ik('uyari') + 'Henüz veri gelmedi. Bir bilgisayarda Şoför Bey eklentisi açık olmalı.</div>';
    else if (bayat) h += '<div class="serit kirmizi">' + ik('uyari') + 'İzleme kapalı: ' + sure(yas) + ' önceden beri veri gelmiyor.' + (d.merkez ? ' En son izleyen: <b>' + esc(d.merkez) + '</b>.' : '') + ' İzleyen telefonda admin girişini kontrol edin ya da bir bilgisayarda Operasyon Merkezi\'ni açın. Aşağıdaki bilgiler eski.</div>';
    if (!bayat && d.sayfa === 'logout') h += '<div class="serit kirmizi">' + ik('uyari') + 'Bilgisayardaki panel oturumu kapanmış, tekrar giriş yapılmalı.</div>';
    else if (!bayat && d.sayfa && d.sayfa !== 'atama') h += '<div class="serit sari">Bilgisayarda Operasyon Merkezi sayfası açık değil; talepler izlenmiyor olabilir.</div>';

    // SOS (v9.30 özeti): ayrıntı kartı Operasyon'un en üstünde. Durum değişikliği komutla, eklenti siteye yazar.
    const telA = (t, yazi) => (t ? '<a class="tel" href="tel:' + esc(String(t).replace(/[^\d+]/g, '')) + '">' + yazi + '</a>' : '');
    let sosH = '';
    if (sosList.length) {
      sosH += '<div class="kart sos-kart"><h2><b class="sos-bas">' + maskot('sos') + 'SOS</b><span>' + sosList.length + ' kayıt</span></h2>';
      sosList.forEach((x) => {
        const bek = S.komutlar.find((k) => k.tur === 'sos_durum' && String(k.ilan_id) === String(x.id) && k.durum === 'bekliyor');
        const aktifMi = x.durum === 'Aktif';
        sosH += '<div class="sos-satir"><b>SOS #' + esc(x.id) + (x.is_id ? ' · iş #' + esc(x.is_id) : '') + ' <span class="rozet ' + (aktifMi ? 'r-acil' : 'r-uyari') + '">' + esc(x.durum || '?') + '</span></b>' +
          '<small>' + (x.zaman ? trSaat(x.zaman) + ' · ' : '') + 'Bildiren: ' + esc(x.bildiren || '-') + (x.kullanici_tipi ? ' (' + esc(x.kullanici_tipi) + ')' : '') +
          (x.musteri ? ' · Müşteri: ' + esc(x.musteri) : '') + (x.sofor ? ' · Şoför: ' + esc(x.sofor) : '') + '</small>' +
          (x.neden ? '<p>' + esc(x.neden) + '</p>' : '') +
          '<div class="sos-dugme">' + telA(x.bildiren_tel, ik('tel') + 'Bildiren') + telA(x.musteri_tel, ik('tel') + 'Müşteri') + telA(x.sofor_tel, ik('tel') + 'Şoför') +
          (sayiMi(x.enlem) && sayiMi(x.boylam) ? '<a class="tel" href="https://www.google.com/maps?q=' + (+x.enlem) + ',' + (+x.boylam) + '" target="_blank" rel="noopener">' + ik('harita') + 'Konum</a>' : '') + '</div>' +
          (bek ? '<span class="rozet r-gri">güncelleniyor…</span>' : '<div class="ikili">' +
            (aktifMi ? '<button class="btn" data-sos="' + esc(x.id) + '" data-sosd="İnceleniyor">' + ik('ara') + 'İnceleniyor</button>' : '') +
            '<button class="btn kirmizi" data-sos="' + esc(x.id) + '" data-sosd="Çözüldü">' + ik('tamam') + 'Çözüldü</button></div>') + '</div>';
      });
      sosH += '</div>';
    }

    // Bölümler: §ad§ işaretinden sonrası o sekmeye ait; işaretten öncesi (başlık + uyarı şeritleri) her sekmede görünür
    h += '§ozet§';
    // Ana durum kartı
    const enEski = aktif[0];
    const al = d.alarm || {};
    const susKalan = al.susturma_bitis && al.susturma_bitis > now ? Math.ceil((al.susturma_bitis - now) / 60000) : 0;
    // Kepli Bey durumu gösterir (2026-12-24): görseller web-panel/kepli, çizim tanitim/blender/haller.py
    const kepli = (hal) => '<div class="kp-yer" id="kepliYer" data-hal="' + hal + '"></div>';
    const susH = susKalan ? '<p class="sus">Alarm ' + susKalan + ' dakika susturuldu</p>' : '';
    const ilgiH = '<div class="ikili"><button class="btn saydam" data-kom="gordum">Gördüm</button><button class="btn beyaz" data-kom="ilgileniyorum">İlgileniyorum</button></div>';
    const musaitYazi = musait.length + ' şoför müsait';
    // SOS en üstte (kırmızı renk yalnız SOS için). Ayrıntı ve durum düğmeleri Operasyon'da.
    if (sosAktif.length) {
      const x = sosAktif[0];
      const tel = x.bildiren_tel || x.sofor_tel || x.musteri_tel;
      h += '<div class="durum ana sos-ana kp">' + kepli('sos') +
        '<b>' + esc(x.bildiren || 'Bir kullanıcı') + ' SOS bildirdi</b>' +
        '<p>' + esc([x.neden, x.is_id ? 'İş #' + x.is_id : '', x.zaman ? once(x.zaman) : ''].filter(Boolean).join(', ') || 'Ayrıntı Operasyon\'da') + '</p>' +
        (sosAktif.length > 1 ? '<p>' + (sosAktif.length - 1) + ' SOS daha var</p>' : '') + susH +
        '<div class="ikili"><button class="btn saydam" data-kom="gordum">Gördüm</button>' +
        (tel ? '<a class="btn beyaz" href="tel:' + esc(String(tel).replace(/[^\d+]/g, '')) + '">Ara</a>' : '<button class="btn beyaz" data-sekme="talep">Ayrıntı</button>') +
        '</div></div>';
    }
    if (enEski) {
      const sv = seviye(enEski.yasDk, e)[0], dk = Math.floor(enEski.yasDk), sofYok = !musait.length;
      const bekler = dk < 1 ? 'Az önce geldi' : (aktif.length > 1 ? 'En eskisi ' : '') + dk + ' dakikadır bekliyor';
      h += '<div class="durum ana' + (sosAktif.length ? ' ikinci' : sv === 'acil' ? ' acil' : '') + ' kp">' +
        (sosAktif.length ? '' : kepli(sofYok ? 'soforyok' : sv === 'acil' || sv === 'alarm' ? 'gecikti' : 'talep')) +
        '<b>' + (sofYok ? 'Müsait şoför yok' : aktif.length > 1 ? aktif.length + ' talep bekliyor' : dk < 1 ? 'Yeni talep geldi' : '1 talep bekliyor') + '</b>' +
        '<p>' + (sofYok ? aktif.length + ' talep var. ' + bekler : bekler + ', ' + musaitYazi) + '</p>' +
        '<p class="rota"><i></i><span>' + esc(yerYaz(enEski.nereden)) + '</span><span class="hat"></span><s></s><span>' + esc(yerYaz(enEski.nereye)) + '</span></p>' +
        (sosAktif.length ? '' : susH) + ilgiH + '</div>';
    } else if (odSayi && !sosAktif.length) {
      h += '<div class="durum ana kp">' + kepli('odeme') + '<b>' + odSayi + ' ödeme onay bekliyor</b><p>Onayı Ödemeler sayfasında verilir</p>' + susH + ilgiH + '</div>';
    } else if (!sosAktif.length) {
      // Son 5 dakikada yapılan atama kısa süre kutlanır
      const atama = S.komutlar.find((k) => k.tur === 'ata' && k.durum === 'tamam' && now - Date.parse(k.olusturma) < 300000);
      h += (!S.guncelleme || bayat)
        ? '<div class="durum ana kp">' + kepli('uyku') + '<b>İzleme kapalı</b><p>Bilgisayardaki eklentiden haber gelmiyor</p></div>'
        : atama ? '<div class="durum ana kp">' + kepli('atandi') + '<b>Şoför atandı</b><p>' + esc(atama.kim || 'Ekip') + ' atadı. Bekleyen talep yok</p></div>'
          : '<div class="durum ana kp">' + kepli('sakin') + '<b>Her şey yolunda</b><p>Bekleyen talep yok, ' + musaitYazi + '</p></div>';
    }
    // Admin panelde bakılması gerekenler (dokununca ilgili sayfa açılır)
    const say = d.sayilar || {};
    const yap = [];
    if (!bayat && d.sayfa === 'logout') yap.push(['anahtar', 'Bilgisayardaki panel oturumu kapanmış: tekrar giriş yap', 'admin/']);
    if (+say.aktif_sos > 0 && !sosList.length) yap.push(['uyari', say.aktif_sos + ' SOS bildirimi var', 'admin/operasyon-merkezi']);
    if (odSayi) yap.push(['kart', odSayi + ' ödeme onay bekliyor', 'admin/odemeler', 'Ödeme', 'Onay bekliyor', odSayi]);
    if (aktif.some((t) => t.yasDk >= e.acil)) yap.push(['arac', 'ACİL: ' + aktif.filter((t) => t.yasDk >= e.acil).length + ' talep ' + e.acil + ' dk\'dan uzun süredir şoför bekliyor', 'admin/operasyon-merkezi', 'Acil talep', e.acil + ' dakikayı geçti', aktif.filter((t) => t.yasDk >= e.acil).length]);
    if (aktif.length && !musait.length) yap.push(['uyari', 'Müsait şoför yok; şoförleri arayın', 'admin/soforler', 'Müsait şoför yok', 'Şoförleri arayın']);
    if (!bayat) soforler.filter((s) => s.hiz_uyari).forEach((s) => yap.unshift(['uyari', 'Hız uyarısı: ' + (s.ad || 'Şoför') + ' ~' + s.hiz_uyari.kmh + ' km/s' + (s.hiz != null ? ' (şu an ' + s.hiz + ')' : ''), 'admin/operasyon-merkezi', 'Hız uyarısı', (s.ad || 'Şoför') + ', yaklaşık ' + s.hiz_uyari.kmh + ' km/s' + (s.hiz != null ? ' (şu an ' + s.hiz + ')' : '')]));
    if (+say.incelenen_sos > 0 && !sosList.length) yap.push(['ara', say.incelenen_sos + ' SOS incelemede', 'admin/operasyon-merkezi']);
    const basv = Array.isArray(d.basvurular) ? d.basvurular : [];
    // "Cevap gerekmiyor" işaretlenenler kişi yeniden yazana kadar gizli (anahtar son mesaja bağlı)
    const destek = (Array.isArray(d.destek) ? d.destek : []).filter((t) => !S.tikler[destekAnahtar(t)]);
    if (destek.length) yap.push(['destek', destek.length + ' destek talebi cevap bekliyor', '#destek', 'Destek talebi', 'Cevap bekliyor', destek.length]);
    // Hesap silme talepleri (2026-11-28): yalnız bekleyenler gelir; null = kaynak henüz okumuyor
    const hsil = Array.isArray(d.hesap_silme) ? d.hesap_silme : null;
    if (hsil && hsil.length) yap.push(['sofor', hsil.length + ' hesap silme talebi bekliyor', '#destek', 'Hesap silme talebi', 'Bekliyor', hsil.length]);
    if (S.karne && S.ekip && S.karne.okuyanlar.indexOf(S.ekip.ad) === -1) yap.unshift(['karne', 'Haftalık rapor hazır: okuyup "Okudum" de', '#karne', 'Haftalık rapor hazır', 'Okuyup "Okudum" de']);
    const bakilmamis = basv.filter((b) => !S.tikler[String(b.no)]).length;
    if (bakilmamis) yap.push(['belge', bakilmamis + ' şoför başvurusuna henüz bakılmadı', 'admin/sofor-basvurulari', 'Şoför başvurusu', 'Henüz bakılmadı', bakilmamis]);
    // Alan adı (soforbey.com) bitişi 10.08.2027 (kullanıcı, 2026-12-04). Yenilenince ALAN_BITIS'i yeni tarihe çek.
    // 90 gün kala listede, 30 gün kala listenin başında ve her sekmede kırmızı şerit.
    const alanGun = Math.ceil((ALAN_BITIS - now) / 86400000);
    if (alanGun <= 90) yap[alanGun <= 30 ? 'unshift' : 'push'](['uyari', alanGun > 0 ? 'soforbey.com alan adının süresi ' + alanGun + ' gün sonra bitiyor (10 Ağustos 2027): yenileyin' : 'soforbey.com alan adının SÜRESİ DOLDU: hemen yenileyin', '#ozet']);
    const vs = vdSor().length;
    if (vs || vdDolu()) yap.push(['uyari', vs ? vs + ' ham video 15 gündür Drive\'da: silinsin mi?' : 'Drive dolmak üzere', '#video', vs ? 'Ham video' : 'Drive dolmak üzere', vs ? 'Silinsin mi?' : 'Eski hamları sil', vs]);
    if (yap.length) {
      h += '<div class="kp-liste">' + yap.map((y) =>
        (y[2] === '#video' ? '<a class="satir yap" href="#" data-sekme="sosyal" data-video="1">' : y[2] === '#karne' ? '<a class="satir yap" href="#" data-sekme="karne">' : y[2] === '#destek' ? '<a class="satir yap" href="#" data-sekme="destek">' : '<a class="satir yap" href="' + ADMIN + y[2] + '" target="_blank" rel="noopener">') +
        '<div class="ad">' + esc(y[3] || y[1]) + (y[4] ? '<small>' + esc(y[4]) + '</small>' : '') + '</div>' + (y[5] ? '<span class="kp-n">' + esc(y[5]) + '</span>' : '<span class="ok">›</span>') + '</a>').join('') + '</div>';
    }

    // İleri rezervasyonlar Özet'te de görünür (kullanıcı, 2026-12-22): en yakın 3; dokununca Operasyon (atama orada)
    const rz = (Array.isArray(d.rezervasyonlar) ? d.rezervasyonlar : []).slice().sort((a, b) => (a.zaman || 9e15) - (b.zaman || 9e15));
    const atanmamis = rz.filter((r) => !r.sofor_id).length;
    const rzBaslik = '<div class="kart"><h2>İleri rezervasyonlar <span>' + rz.length + (atanmamis ? ' · ' + atanmamis + ' atanmamış' : '') + '</span></h2>';
    const rzGun = (r) => (r.zaman ? new Date(r.zaman).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', weekday: 'short', timeZone: 'Europe/Istanbul' }) + ' ' + trSaat(r.zaman) : '-');
    const rzYol = (r) => esc(yerDetay(r.nereden)) + ' → ' + esc(yerDetay(r.nereye));
    const rzAcil = (r) => !r.sofor_id && r.zaman && r.zaman - now < 2 * 3600000;
    if (rz.length) {
      h += rzBaslik + rz.slice(0, 3).map((r) => '<a class="satir yap" href="#" data-sekme="talep"><div class="ad">' + esc(rzGun(r)) + '<small>' + rzYol(r) + '</small><small>' + esc([r.musteri, r.tutar ? r.tutar + ' TL' : '', r.odeme, r.sofor_id ? 'Şoför: ' + (r.sofor || '#' + r.sofor_id) : ''].filter(Boolean).join(' · ')) + '</small></div>' +
        (r.sofor_id ? '<span class="rozet r-ok">atandı</span>' : '<span class="rozet ' + (rzAcil(r) ? 'r-acil' : 'r-uyari') + '">atanmamış</span>') + '</a>').join('') +
        (rz.length > 3 ? '<a class="satir yap" href="#" data-sekme="talep"><div class="ad">' + (rz.length - 3) + ' rezervasyon daha</div><span class="ok">›</span></a>' : '') + '</div>';
    }

    h += yenilikH;
    // 2026-11-22: "Aktif şoförler" Özet'ten kaldırıldı (kullanıcı: Özet ile Operasyon aynı); şoför listesi yalnız Operasyon'da

    // Harita (talepler + şoförler). Harita bir kez kurulur, her çizimde yerine taşınır (yeniden yüklenmesin)
    // v3: Harita ayrı sekme değil, Operasyon'da; 2026-11-23'ten beri sekmenin EN ALTINDA (ödemelerin altı)
    let haritaH = '';
    if (window.L) {
      haritaH += '<div class="kart"><h2>Harita <span>' + talepler.filter((t) => t.nereden && sayiMi(t.nereden.enlem)).length + ' talep · ' +
        soforler.filter((s) => sayiMi(s.enlem)).length + ' şoför</span></h2><div id="haritaYer"></div>' +
        '<div class="hr-lejant"><span><i style="background:var(--kirmizi)"></i>ACİL</span><span><i style="background:var(--turuncu)"></i>alarm</span>' +
        '<span><i style="background:var(--sari)"></i>uyarı</span><span><i style="background:#fff;border:2px solid var(--yesil)"></i>müsait şoför</span>' +
        '<span><i style="background:#fff;border:2px solid var(--sari)"></i>meşgul</span><span>kesik çizgi = eski konum</span></div></div>';
    }

    // Talepler
    h += '§talep§';
    h += sosH;
    h += '<div class="kart"><h2>Atama bekleyen talepler <span>' + e.soft + ' · ' + e.alarm + ' · ' + e.acil + ' dk</span></h2>';
    if (!talepler.length) h += maskotBos('yolunda', 'Bekleyen talep yok', 'Yeni talep gelince burada görünür.');
    talepler.forEach((t, i) => {
      const sv = seviye(t.yasDk, e);
      const yuzde = Math.min(100, (t.yasDk / e.acil) * 100);
      const on = oneri(t, musait);
      const kom = S.komutlar.find((k) => k.tur === 'ata' && String(k.ilan_id) === String(t.id) && k.durum === 'bekliyor');
      h += '<div class="satir' + (t.sessiz ? ' soluk' : '') + '"><div class="ad tikla" data-detay="' + i + '">' + esc(yerYaz(t.nereden)) + ' → ' + esc(yerYaz(t.nereye)) +
        '<small>' + Math.floor(t.yasDk) + ' dk' + (t.tutar ? ' · ' + esc(t.tutar) + ' TL' : '') + (t.sessiz ? ' · uyarı dışı' : '') + '</small>' +
        (on ? '<div class="oneri">' + on + '</div>' : '') +
        (t.sessiz ? '' : '<div class="cubuk"><i style="width:' + yuzde + '%;background:' + sv[2] + '"></i></div>') + '</div>' +
        (kom ? '<span class="rozet r-gri">atanıyor…</span>' : '<button class="atabtn" data-ata="' + i + '">Şoför ata</button>') + '</div>';
    });
    h += '</div>';

    // Aktif yolculuklar ve ileri rezervasyonlar (v9.30 özeti; eski eklentide bu alanlar yok → kart çıkmaz)
    const guz = (x) => esc(yerYaz(x.nereden)) + ' → ' + esc(yerYaz(x.nereye));
    if (Array.isArray(d.isler)) {
      h += '<div class="kart"><h2>Aktif yolculuklar <span>' + d.isler.length + '</span></h2>';
      if (!d.isler.length) h += '<div class="bos">Şu an aktif yolculuk yok.</div>';
      d.isler.forEach((j) => {
        h += '<div class="satir"><div class="ad">İş #' + esc(j.id) + ' · ' + guz(j) +
          '<small>' + esc(j.durum || '-') + ' · Şoför: ' + esc(j.sofor || '-') + ' · Müşteri: ' + esc(j.musteri || '-') + (j.tutar ? ' · ' + esc(j.tutar) + ' TL' : '') + '</small></div>' +
          telA(j.sofor_tel, 'Şoför') + telA(j.musteri_tel, 'Müşteri') + '</div>';
      });
      h += '</div>';
    }
    if (Array.isArray(d.rezervasyonlar)) {
      h += rzBaslik;
      if (!rz.length) h += '<div class="bos">İleri rezervasyon yok.</div>';
      rz.forEach((r) => {
        h += '<div class="satir"><div class="ad">' + esc(rzGun(r)) + ' · ' + rzYol(r) +
          '<small>#' + esc(r.id) + ' · Müşteri: ' + esc(r.musteri || '-') + (r.tutar ? ' · ' + esc(r.tutar) + ' TL' : '') + (r.odeme ? ' · ' + esc(r.odeme) : '') + (r.sofor_id ? ' · Şoför: ' + esc(r.sofor || '#' + r.sofor_id) : '') + '</small></div>' +
          (r.sofor_id ? '<span class="rozet r-ok">atandı</span>' :
            S.komutlar.find((k) => k.tur === 'ata' && k.ilan_tipi === 'rezervasyon' && String(k.ilan_id) === String(r.id) && k.durum === 'bekliyor') ? '<span class="rozet r-gri">atanıyor…</span>' :
            '<span class="rozet ' + (rzAcil(r) ? 'r-acil' : 'r-uyari') + '">atanmamış</span><button class="atabtn" data-rata="' + esc(r.id) + '">Şoför ata</button>') + '</div>';
      });
      h += '</div>';
    }

    // Ödemeler
    if (odSayi) {
      h += '<div class="kart"><h2>Ödeme bildirimleri <span>menüde ' + (+od.rozet || 0) + '</span></h2>';
      (od.iban || []).forEach((p) => {
        h += '<a class="satir yap" href="' + ADMIN + 'admin/odemeler" target="_blank" rel="noopener"><div class="ad">' + esc(p.ref || 'Ödeme') + (p.tutar ? ' · ' + esc(p.tutar) : '') + '<small>Onay bekleniyor · ' + Math.floor(p.yas_dk || 0) + ' dk</small></div>' +
          '<span class="rozet ' + ((p.yas_dk || 0) >= 10 ? 'r-uyari' : 'r-ok') + '">' + ((p.yas_dk || 0) >= 10 ? '10 dk geçti' : 'yeni') + '</span></a>';
      });
      if (!(od.iban || []).length) h += '<div class="bos">Ayrıntı için bilgisayarda Ödemeler sayfasını açın.</div>';
      h += '</div>';
    }
    // Harita en altta (2026-11-23 kullanıcı: üstte durunca alttaki talepler/işler görünmüyordu)
    h += haritaH;

    // Şoförler sekmesi: ehliyet yenilemeleri, anlık durum, başvurular, kayıtlar (yalnızca görüntüleme; işlem sitede)
    h += '§sofor§';
    const sk = d.sofor_kayit && typeof d.sofor_kayit === 'object' ? d.sofor_kayit : null;
    const ehl = sk && Array.isArray(sk.ehliyet) ? sk.ehliyet : [];
    const skOku = sk && sk.at ? ' · ' + once(sk.at) + ' okundu' : '';
    if (ehl.length) {
      h += '<div class="kart"><h2>Ehliyet yenileme <span>' + ehl.length + ' onay bekliyor</span></h2>';
      const yon = S.ekip && S.ekip.rol === 'yonetici';
      ehl.forEach((x) => {
        const kom = S.komutlar.find((k) => k.tur === 'ehliyet_karar' && String(k.ilan_id) === String(x.no) && k.durum === 'bekliyor');
        h += '<div class="hsil-satir"><a class="satir yap" href="' + ADMIN + 'admin/soforler" target="_blank" rel="noopener">' + ik('belge') + '<div class="ad">' + esc(x.ad || 'Şoför') +
          '<small>#' + esc(x.no) + ' · ' + esc(x.mevcut || '?') + ' → <b>' + esc(x.yeni || '?') + '</b> · talep ' + esc(x.talep || '') + '</small></div><span class="ok">›</span></a>' +
          (kom ? '<span class="rozet r-gri">işleniyor…</span>'
            : yon && /^\d+$/.test(String(x.no)) ? '<div class="ikili"><button class="btn" data-ek="' + esc(x.no) + '" data-ekk="onayla" data-eka="' + esc(x.ad || 'Şoför') + '">Onayla</button>' +
              '<button class="btn kirmizi" data-ek="' + esc(x.no) + '" data-ekk="reddet" data-eka="' + esc(x.ad || 'Şoför') + '">Reddet</button></div>' : '') + '</div>';
      });
      h += '<div class="bos" style="padding-top:6px">' + (yon ? 'Belgeyi görmek için satıra dokunun, sitede açılır.' : 'Onay ve red yönetici yetkisi ister; satıra dokununca site açılır.') + '</div></div>';
    }
    // Şoför kayıtları (soforbey.com /admin/soforler): eksik belgeler önce. Kullanıcı isteğiyle sekmenin üstünde (başvuruların altında kalıyordu)
    const kay = sk && Array.isArray(sk.kayitlar) ? sk.kayitlar : [];
    const eksikler = (k) => (k.belgeler || []).filter((b) => !b.var).map((b) => b.ad);
    h += '<div class="kart"><h2>Şoför kayıtları <span>' + kay.length + skOku + '</span></h2>';
    if (!sk) h += maskotBos('bekliyor', 'Kayıtlar henüz gelmedi', 'Bilgisayardaki eklenti 5 dakikada bir okur.');
    kay.slice().sort((a, b) => eksikler(b).length - eksikler(a).length).forEach((k) => {
      const ek = eksikler(k);
      const tel = String(k.tel || '').replace(/[^\d+]/g, '');
      h += '<div class="sf"><span class="nokta" style="background:' + (ek.length ? 'var(--sari)' : 'var(--yesil)') + '"></span><div class="ad">' + esc(k.ad || 'Şoför') +
        '<small>#' + esc(k.no) + ' · ' + esc(k.arac || '?') + (k.durum && k.durum !== 'Aktif' ? ' · ' + esc(k.durum) : '') + '</small>' +
        '<small style="color:' + (ek.length ? 'var(--sari)' : 'var(--yesil)') + '">' + (ek.length ? 'Eksik: ' + esc(ek.join(', ')) : 'Belgeler tamam') + '</small>' +
        (k.edevlet ? '<small>e-Devlet: ' + esc(k.edevlet) + (k.edevlet_kontrol ? ' · ' + esc(k.edevlet_kontrol) : '') + '</small>' : '') + '</div>' +
        (tel ? '<a class="tel" href="tel:' + esc(tel) + '">' + ik('tel') + 'Ara</a>' : '') + '</div>';
    });
    if (sk) h += '<a class="satir yap" href="' + ADMIN + 'admin/soforler" target="_blank" rel="noopener">' + ik('belge') + '<div class="ad">Belgeleri ve düzenlemeyi sitede aç</div><span class="ok">›</span></a>';
    h += '</div>';
    const sira = { 'Müsait': 0, 'Meşgul': 1 };
    h += '<div class="kart"><h2>Anlık durum <span>' + musait.length + ' müsait / ' + soforler.length + '</span></h2>';
    if (!soforler.length) h += '<div class="bos">Şoför bilgisi yok.</div>';
    const sfSira = soforler.slice().sort((a, b) => (sira[a.durum] ?? 2) - (sira[b.durum] ?? 2));
    sfSira.forEach((s, i) => {
      const renk = s.durum === 'Müsait' ? 'var(--yesil)' : s.durum === 'Meşgul' ? 'var(--sari)' : '#555b69';
      h += '<div class="sf"><span class="nokta" style="background:' + renk + '"></span><div class="ad tikla" data-sofor="' + i + '">' + esc(s.ad) +
        '<small>' + esc(s.durum || '?') + (s.hiz != null ? ' · ' + esc(String(s.hiz)) + ' km/s' : '') + (s.konum_ms ? ' · konum ' + once(s.konum_ms) : '') + '</small></div>' +
        (s.telefon ? '<a class="tel" href="tel:' + esc(String(s.telefon).replace(/[^\d+]/g, '')) + '">Ara</a>' : '') + '</div>';
    });
    h += '</div>';

    // Destek talepleri (son mesajı kişinin yazdığı = cevap bekleyen)
    h += '§destek§';
    // Uygulama bildirimi (yalnız yönetici): Kayıtlar'daki formun aynısı burada da açılır (2026-11-28)
    if (S.ekip && S.ekip.rol === 'yonetici') {
      h += '<button class="btn dbil-ac" id="dbilAc" aria-expanded="' + !!S.dbil + '">' + (S.dbil ? 'Bildirim formunu kapat' : ik('duyuru') + 'Üyelere bildirim gönder') + '</button>' +
        (S.dbil ? '<div id="destekBildirimYer"></div>' : '');
    }
    // Hesap silme talepleri: liste herkese, Pasife al / Reddet yalnız yöneticiye (bulut da yalnız yöneticiye izin verir)
    if (hsil) {
      h += '<button class="btn dbil-ac" id="hsilAc" aria-expanded="' + !!S.hsil + '">' +
        (S.hsil ? 'Hesap silme taleplerini kapat' : ik('sofor') + 'Hesap silme talepleri' + (hsil.length ? ' <span class="rozet r-acil">' + hsil.length + ' bekliyor</span>' : '')) + '</button>';
      if (S.hsil) {
        const yon = S.ekip && S.ekip.rol === 'yonetici';
        h += '<div class="kart" id="hsilKart"><h2>Hesap silme talepleri <span>' + hsil.length + ' bekliyor</span></h2>' +
          '<p class="alt" style="margin:0 0 8px">Onaylanan talepte hesap silinmez, pasife alınır.</p>';
        if (!hsil.length) h += '<div class="bos">Bekleyen hesap silme talebi yok.</div>';
        hsil.forEach((x) => {
          const kom = S.komutlar.find((k) => k.tur === 'hesap_karar' && String(k.ilan_id) === String(x.no) && k.durum === 'bekliyor');
          const tel = x.tel ? '<a href="tel:0' + esc(String(x.tel).replace(/\D/g, '')) + '">0' + esc(x.tel) + '</a>' : '';
          h += '<div class="hsil-satir"><div class="ad">' + esc(x.ad || 'Üye') + (x.uye_no ? ' <small style="display:inline">(üye #' + esc(x.uye_no) + ')</small>' : '') +
            '<small>Talep #' + esc(x.no) + ' · ' + esc(x.tarih || '') + (tel ? ' · ' + tel : '') + (x.eposta ? ' · ' + esc(x.eposta) : '') + '</small></div>' +
            (kom ? '<span class="rozet r-gri">işleniyor…</span>'
              : yon ? '<div class="ikili"><button class="btn kirmizi" data-hk="' + esc(x.no) + '" data-hkk="pasife_al" data-hka="' + esc(x.ad || 'Üye') + '">Hesabı pasife al</button>' +
                '<button class="btn" data-hk="' + esc(x.no) + '" data-hkk="reddet" data-hka="' + esc(x.ad || 'Üye') + '">Talebi reddet</button></div>'
              : '<small class="alt">İşlem için yönetici yetkisi gerekir.</small>') + '</div>';
        });
        h += '</div>';
      }
    }
    // Kampanyalar (eklenti 9.47 özeti, yalnız yönetici): liste + yeni / düzenle (pencere) + aktif/pasif. Siteye eklenti yazar.
    if (S.ekip && S.ekip.rol === 'yonetici') {
      const kl = Array.isArray(d.kampanyalar) ? d.kampanyalar : null;
      h += '<button class="btn dbil-ac" id="kampAc" aria-expanded="' + !!S.kamp + '">' +
        (S.kamp ? 'Kampanyaları kapat' : ik('kupon') + 'Kampanyalar' + (kl ? ' <span class="rozet r-ok">' + kl.filter((x) => x.durum === 'Aktif').length + ' aktif</span>' : '')) + '</button>';
      if (S.kamp) {
        const yeniBek = S.komutlar.some((k) => k.tur === 'kampanya' && k.ilan_tipi === 'ekle' && k.durum === 'bekliyor');
        h += '<div class="kart" id="kampKart"><h2>Kampanyalar <span>' + (kl ? kl.length + ' kayıt' : '') + '</span></h2>';
        if (!kl) h += '<div class="bos">Kampanya listesi henüz gelmedi. Bilgisayardaki eklenti 9.47 ya da üstü olmalı; liste 5 dakikada bir okunur.</div>';
        else if (!kl.length) h += '<div class="bos">Sitede kampanya yok.</div>';
        (kl || []).forEach((x) => {
          const kom = S.komutlar.find((k) => k.tur === 'kampanya' && String(k.ilan_id) === String(x.id) && k.durum === 'bekliyor');
          const aktif = x.durum === 'Aktif';
          h += '<div class="hsil-satir kamp-satir">' + (/^\/static\//.test(x.gorsel || '') ? '<img class="kamp-gorsel" src="' + ADMIN + esc(x.gorsel.slice(1)) + '" alt="" loading="lazy">' : '') +
            '<div class="ad">' + esc(x.kupon) + ' <span class="rozet ' + (aktif ? 'r-ok' : 'r-gri') + '">' + (aktif ? 'Aktif' : 'Pasif') + '</span>' +
            '<small>' + esc(x.isletme) + ' · %' + esc(x.yuzde) + ' indirim · ' + esc(x.kullanim || '0') + ' kullanım' + (x.gorsel ? '' : ' · görsel yok') + '</small></div>' +
            (kom ? '<span class="rozet r-gri">işleniyor…</span>'
              : '<div class="ikili"><button class="btn' + (aktif ? '' : ' yesil') + '" data-kpd="' + esc(x.id) + '">' + (aktif ? 'Pasif yap' : 'Aktif yap') + '</button>' +
                '<button class="btn" data-kpe="' + esc(x.id) + '">Düzenle</button></div>') + '</div>';
        });
        h += '<button class="btn yesil" id="kampYeni" style="margin-top:12px"' + (yeniBek ? ' disabled' : '') + '>' + (yeniBek ? 'Yeni kampanya ekleniyor…' : '+ Yeni kampanya') + '</button>' +
          '<p class="alt" style="margin-top:8px">Değişikliği açık bilgisayardaki eklenti siteye yazar.</p></div>';
      }
    }
    if (!destek.length) h += '<div class="kart">' + maskotBos('yolunda', 'Cevap bekleyen destek talebi yok') + '</div>';
    if (destek.length) {
      h += '<div class="kart" id="destekKart"><h2>Destek talepleri <span>' + destek.length + ' cevap bekliyor</span></h2>';
      destek.forEach((t, i) => {
        const son = (t.mesajlar || []).filter((m) => m.kim === 'kisi').slice(-1)[0];
        const gidiyor = S.komutlar.find((k) => k.tur === 'destek_cevap' && String(k.ilan_id) === String(t.id) && k.durum === 'bekliyor');
        h += '<div class="satir"><div class="ad tikla" data-destek="' + i + '">' + esc(t.ad || 'Kişi') + ' · ' + esc(t.konu) +
          '<small>' + ik(kimlik(t, basv).simge) + esc(kimlik(t, basv).yazi) + ' · ' + esc(son ? son.metin.slice(0, 70) : '') + ' · ' + esc(t.son_hareket || '') + '</small></div>' +
          (gidiyor ? '<span class="rozet r-gri">gönderiliyor…</span>' : '<button class="atabtn" data-destek="' + i + '">Yanıtla</button>') + '</div>';
      });
      h += '</div>';
    }

    // Şoför başvuruları (yalnızca bekleyenler; onay/ret admin panelden) — Şoförler sekmesinde
    h += '§sofor§';
    if (basv.length) {
      const gun = (b) => { const m = String(b.tarih || '').match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/); return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : '?'; };
      const trGun = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
      const bugun = trGun(now), dun = trGun(now - 86400000);
      const gunAd = (g) => g === bugun ? 'Bugün' : g === dun ? 'Dün' : g === '?' ? 'Tarihsiz' : g.split('-').reverse().join('.');
      const bakilan = basv.filter((b) => S.tikler[String(b.no)]).length;
      const bugunku = basv.filter((b) => gun(b) === bugun).length;
      const yuzde = Math.round((bakilan / basv.length) * 100);
      h += '<div class="kart basv"><h2>Şoför başvuruları <span>' + bakilan + '/' + basv.length + ' bakıldı</span></h2>' +
        '<div class="basv-ust">' + (bugunku ? '<b>Bugün ' + bugunku + ' yeni başvuru</b>' : 'Bugün yeni başvuru yok') +
        (bakilan === basv.length ? ' · <b style="color:var(--yesil)">Hepsine bakıldı</b>' : '') + '</div>' +
        '<div class="cubuk" style="margin:6px 0 4px"><i style="width:' + yuzde + '%;background:var(--yesil)"></i></div>';
      const gruplar = {};
      basv.forEach((b, i) => { const g = gun(b); (gruplar[g] = gruplar[g] || []).push([b, i]); });
      Object.keys(gruplar).sort().reverse().forEach((g) => {
        h += '<div class="basv-gun">' + gunAd(g) + ' · ' + gruplar[g].length + '</div>';
        gruplar[g].forEach(([b, i]) => {
          const tik = S.tikler[String(b.no)];
          const eksik = [!b.src ? 'SRC' : '', !b.psiko ? 'psikoteknik' : ''].filter(Boolean).join(', ');
          h += '<div class="satir' + (tik ? ' basv-tamam' : '') + '"><button class="tik' + (tik ? ' on' : '') + '" data-tik="' + i + '" aria-label="Baktım">' + (tik ? '✓' : '') + '</button>' +
            '<div class="ad tikla" data-basvuru="' + i + '">' + esc(b.ad || 'Başvuru') +
            '<small>' + (tik ? '✓ ' + esc(tik.kim) + ' · ' + trSaat(Date.parse(tik.zaman)) + ' · ' : '') + '#' + esc(b.no) + ' · ' + esc(String(b.tarih || '').split(' ')[1] || '') +
            (b.arac ? ' · ' + esc(b.arac) : '') + (eksik ? ' · eksik: ' + eksik : '') + '</small></div></div>';
        });
      });
      h += '</div>';
    }

    // Son işlemler (özet sekmesinde)
    h += '§ozet§';
    const son = S.komutlar.filter((k) => k.tur !== 'ara').slice(0, 6);
    if (son.length) {
      h += '<div class="kart"><h2>Son işlemler</h2>';
      son.forEach((k) => {
        const ne = k.tur === 'ata' ? 'şoför atama' : k.tur === 'bildirim' ? 'uygulama bildirimi: ' + esc(String(k.metin || '').split('\n')[0]) : k.tur === 'sos_durum' ? 'SOS #' + esc(k.ilan_id) + ' → ' + esc(k.metin || '') : k.tur === 'gordum' ? '"Gördüm"' : k.tur === 'destek_cevap' ? 'destek cevabı #' + esc(k.ilan_id) : k.tur === 'hesap_karar' ? 'hesap silme #' + esc(k.ilan_id) + (k.metin === 'pasife_al' ? ' → pasife al' : ' → reddet') : k.tur === 'ehliyet_karar' ? 'ehliyet #' + esc(k.ilan_id) + (k.metin === 'onayla' ? ' → onayla' : ' → reddet') : '"İlgileniyorum"';
        const sonuc = k.durum === 'tamam' ? '<span style="color:var(--yesil)">' + ik('tamam') + 'yapıldı</span>' : k.durum === 'hata' ? '<span style="color:var(--kirmizi)">yapılamadı</span> ' + esc(k.mesaj || '') : 'bekliyor';
        h += '<div class="kom"><b>' + esc(k.kim) + '</b> · ' + ne + ' · ' + trSaat(Date.parse(k.olusturma)) + ' · ' + sonuc + '</div>';
      });
      h += '</div>';
    }
    // Ekip (yalnız yönetici, 2026-11-29): kişi ekle / çıkar. Kurallar bulutta da var (kendini ve son yöneticiyi çıkaramaz).
    if (S.ekip && S.ekip.rol === 'yonetici' && !DEMO) {
      h += '<div class="kart" id="ekipKart"><button class="satir yap" id="ekipAc" aria-expanded="' + !!S.ekipAc + '">' + ik('sofor') + '<div class="ad">Ekip<small>Kokpit\'e kimler girebilir, ekle / çıkar</small></div><span class="ok">' + (S.ekipAc ? '⌃' : '›') + '</span></button>';
      if (S.ekipAc) {
        if (!S.ekipListe) h += '<div class="bos">Yükleniyor…</div>';
        (S.ekipListe || []).forEach((x) => {
          const ben = String(x.email).toLowerCase() === String((S.kul && S.kul.email) || '').toLowerCase();
          h += '<div class="hsil-satir"><div class="ad">' + esc(x.ad) + (ben ? ' <small style="display:inline">(siz)</small>' : '') +
            '<small>' + esc(x.email) + ' · ' + (x.rol === 'yonetici' ? 'Yönetici' : 'Üye') + ' · ' + (x.bildirim || 0) + ' bildirim cihazı · ' + (x.cihaz || 0) + ' Android</small></div>' +
            (ben ? '' : '<button class="btn kirmizi" data-ekc="' + esc(x.email) + '" data-ekca="' + esc(x.ad) + '">Ekipten çıkar</button>') + '</div>';
        });
        h += '<div class="ekip-ekle" style="display:grid;gap:6px;margin-top:10px">' +
          '<input id="ekE" type="email" placeholder="E-posta" autocomplete="off" aria-label="E-posta">' +
          '<input id="ekA" type="text" placeholder="Ad (Kokpit\'te görünür)" maxlength="30" aria-label="Ad">' +
          '<select id="ekR" aria-label="Rol"><option value="uye">Üye</option><option value="yonetici">Yönetici</option></select>' +
          '<button class="btn" id="ekEkle">+ Ekibe ekle</button>' +
          '<small class="alt">Eklenen kişi bu e-postayla Kokpit\'e kayıt olup girer. Çıkarılan kişinin girişi, bildirimleri ve telefondaki izlemesi hemen kapanır.</small></div>';
      }
      h += '</div>';
    }
    h += '<div class="kart"><button class="satir yap" id="turAc">' + ik('ara') + '<div class="ad">Kokpit\'i tanı<small>Hangi bölüm ne işe yarar, 1 dakikalık tur</small></div><span class="ok">›</span></button></div>';

    // Kayıtlar sekmesi (v3): içerik kalıcı bölümdür, çizimden sonra yerine taşınır
    h += '§kayit§<div id="kayitYer"></div>';
    h += '§sosyal§<div id="sosyalYer"></div>';
    h += '§ofis§<div id="ofisYer"></div>';

    // Karne sekmesi
    h += '§karne§';
    // Gün sonu özeti (karne sekmesinde, haftalık karnenin üstünde): eklenti her gün özet saatinde üretir
    if (d.gunsonu && d.gunsonu.metin) {
      h += '<div class="kart"><h2>Günlük rapor <span>' + esc(gunYaz(d.gunsonu.tarih)) + '</span></h2>' + gunlukRapor(String(d.gunsonu.metin)) + '</div>';
    }
    h += '<div class="kart">' + karneIcerik() + '</div>';
    h += cihazKarti();

    // Yalnızca açık sekmeyi göster; alt menü
    const B = S.sekme || 'ozet';
    const parca = h.split(/§(\w+)§/);
    let goster = parca[0];
    for (let i = 1; i < parca.length; i += 2) if (parca[i] === B) goster += parca[i + 1];
    const kOkunmadi = S.karne && S.ekip && S.karne.okuyanlar.indexOf(S.ekip.ad) === -1;
    const sekmeler = [
      ['ozet', 'ozet', 'Özet', yap.length],
      ['talep', 'op', 'Operasyon', sosList.length ? '!' : aktif.length],
      ['destek', 'destek', 'Destek', destek.length],
      ['sofor', 'sofor', 'Şoförler', ehl.length + bakilmamis],
      ['sosyal', 'sosyal', 'Sosyal', SO.satirlar.some((x) => x.durum === 'hata' && x.tarih >= soGunEkle(soBugun(), -7)) ? '!' : soTakipAcik()],
      ['karne', 'karne', 'Rapor', kOkunmadi ? '!' : 0]
    ];
    goster += '<nav class="altmenu">' + sekmeler.map((s) => '<button data-sekme="' + s[0] + '" class="' + (s[0] === B ? 'on' : '') + '"><span class="am-ik">' + ikon(s[1]) +
      (s[3] ? '<em>' + esc(s[3]) + '</em>' : '') + '</span>' + s[2] + '</button>').join('') + '</nav>';

    const eskiHarita = S.haritaEl && S.haritaEl.parentNode ? S.haritaEl.parentNode.removeChild(S.haritaEl) : S.haritaEl;
    const odak = document.activeElement, odakSec = odak && odak.selectionStart;   // yeniden çizimde imleç korunur
    $('uygulama').innerHTML = goster;
    const kpYer = $('kepliYer');
    if (kpYer && kpYer.dataset && kpYer.dataset.hal) {
      const hal = kpYer.dataset.hal;
      if (!S.kepli || S.kepli.dataset.hal !== hal) {   // aynı görsel her 15 sn'lik çizimde yeniden yüklenip baştan başlamasın
        S.kepli = new Image(540, 405); S.kepli.alt = ''; S.kepli.dataset.hal = hal;
        S.kepli.onerror = () => { const y = $('kepliYer'); if (y) y.innerHTML = maskot({ sos: 'sos', uyku: 'uyku', sakin: 'yolunda', atandi: 'yolunda' }[hal] || 'bekliyor'); S.kepli = null; };
        S.kepli.src = 'kepli/' + hal + (matchMedia('(prefers-reduced-motion: reduce)').matches ? '-sabit' : '') + '.webp?v=1';
      }
      kpYer.appendChild(S.kepli);
    }
    if (window.L && $('haritaYer')) haritaCiz(talepler, soforler, e, eskiHarita, musait, sosList);
    // Kayıtlar bölümü ve bildirim kartı yeniden çizimde aynı kalır; yazılan metin ve imleç korunur
    if ($('kayitYer') || $('destekBildirimYer')) kayitKur();
    if ($('kayitYer')) { if (KY.bk) KY.el.appendChild(KY.bk); $('kayitYer').appendChild(KY.el); }
    if ($('destekBildirimYer') && KY.bk) $('destekBildirimYer').appendChild(KY.bk);
    soTakipCiz();   // tik değişince (kendi ya da ekipten) liste güncellensin
    if ($('ofisYer')) { ofKur(); $('ofisYer').appendChild(OF.el); }
    if ($('sosyalYer')) { soKur(); $('sosyalYer').appendChild(SO.el); if (SO.bekleyen) { SO.bekleyen = false; soCiz(); } }
    if (odak && odak !== document.activeElement && ((KY.el && KY.el.contains(odak)) || (KY.bk && KY.bk.contains(odak)))) {
      try { odak.focus(); if (odakSec != null) odak.setSelectionRange(odakSec, odakSec); } catch (e) { /* önemsiz */ }
    }
    if ($('dbilAc')) $('dbilAc').onclick = () => { S.dbil = !S.dbil; ciz(); };
    if ($('hsilAc')) $('hsilAc').onclick = () => { S.hsil = !S.hsil; ciz(); };
    if ($('kampAc')) $('kampAc').onclick = () => { S.kamp = !S.kamp; ciz(); };
    if ($('kampYeni')) $('kampYeni').onclick = () => kampanyaForm(null);
    const kampBul = (id) => ((S.durum && S.durum.kampanyalar) || []).find((x) => String(x.id) === String(id));
    document.querySelectorAll('[data-kpe]').forEach((b) => { b.onclick = () => kampanyaForm(kampBul(b.dataset.kpe)); });
    document.querySelectorAll('[data-kpd]').forEach((b) => {
      b.onclick = () => {
        const x = kampBul(b.dataset.kpd);
        if (!x) return;
        const yeni = x.durum === 'Aktif' ? 'Pasif' : 'Aktif';
        if (!confirm(x.kupon + ' kampanyası ' + (yeni === 'Aktif' ? 'aktif yapılsın mı? Müşteriler kodu kullanabilecek.' : 'pasif yapılsın mı? Kod artık kullanılamayacak.'))) return;
        komutGonder({ tur: 'kampanya', ilan_tipi: 'durum', ilan_id: String(x.id), metin: JSON.stringify({ durum: yeni }) }, b, x.kupon);
      };
    });
    // Özet'teki "hesap silme talebi bekliyor" satırı Destek'te listeyi açık getirir
    document.querySelectorAll('a.satir.yap[data-sekme="destek"]').forEach((a) => { if (/hesap silme/i.test(a.textContent)) a.addEventListener('click', () => { S.hsil = true; }, true); });
    document.querySelectorAll('[data-hk]').forEach((b) => {
      b.onclick = () => {
        const pas = b.dataset.hkk === 'pasife_al', ad = b.dataset.hka;
        if (!confirm(pas ? ad + ' adlı üyenin hesabı pasife alınsın mı?\n\nHesap silinmez, pasife alınır. Üye uygulamaya giremez.' : ad + ' adlı üyenin hesap silme talebi reddedilsin mi?')) return;
        komutGonder({ tur: 'hesap_karar', ilan_id: String(b.dataset.hk), metin: b.dataset.hkk }, b, ad);
      };
    });
    if ($('ekipAc')) $('ekipAc').onclick = () => { S.ekipAc = !S.ekipAc; ciz(); if (S.ekipAc) ekipYukle(); };
    document.querySelectorAll('[data-ekc]').forEach((b) => {
      b.onclick = async () => {
        const ad = b.dataset.ekca;
        if (!confirm(ad + ' ekipten çıkarılsın mı?\n\nKokpit girişi, telefon bildirimleri ve telefondaki izlemesi hemen kapanır.')) return;
        if (prompt('Onaylamak için kişinin adını yazın: ' + ad) !== ad) { bildir('Ad eşleşmedi, çıkarılmadı'); return; }
        b.disabled = true;
        const { error } = await S.db.rpc('ekip_cikar', { p_email: b.dataset.ekc });
        if (error) { bildir('Çıkarılamadı: ' + error.message); b.disabled = false; return; }
        bildir(ad + ' ekipten çıkarıldı');
        ekipYukle();
      };
    });
    if ($('ekEkle')) $('ekEkle').onclick = async () => {
      const e = $('ekE').value.trim(), a = $('ekA').value.trim(), r = $('ekR').value;
      if (!e || !a) { bildir('E-posta ve ad gerekli'); return; }
      if (!confirm(a + ' (' + e + ') ' + (r === 'yonetici' ? 'YÖNETİCİ' : 'üye') + ' olarak ekibe eklensin mi?' + (r === 'yonetici' ? '\n\nYönetici başkalarını ekleyip çıkarabilir.' : ''))) return;
      $('ekEkle').disabled = true;
      const { error } = await S.db.rpc('ekip_ekle', { p_email: e, p_ad: a, p_rol: r });
      if (error) { bildir('Eklenemedi: ' + error.message); $('ekEkle').disabled = false; return; }
      bildir(a + ' ekibe eklendi');
      ekipYukle();
    };
    document.querySelectorAll('[data-ek]').forEach((b) => {
      b.onclick = () => {
        const on = b.dataset.ekk === 'onayla', ad = b.dataset.eka;
        if (!confirm(on ? ad + ' adlı şoförün yeni ehliyeti onaylansın mı?\n\nÖnce belgeyi sitede kontrol ettiğinizden emin olun.' : ad + ' adlı şoförün ehliyet yenilemesi reddedilsin mi?')) return;
        komutGonder({ tur: 'ehliyet_karar', ilan_id: String(b.dataset.ek), metin: b.dataset.ekk }, b, ad);
      };
    });
    document.querySelectorAll('[data-sos]').forEach((b) => {
      b.onclick = () => {
        const durum = b.dataset.sosd;
        if (durum === 'Çözüldü' && !confirm('SOS #' + b.dataset.sos + ' çözüldü olarak kapatılsın mı?')) return;
        komutGonder({ tur: 'sos_durum', ilan_id: String(b.dataset.sos), metin: durum }, b, 'SOS #' + b.dataset.sos);
      };
    });
    if ($('yenilikAc')) $('yenilikAc').onclick = () => { S.yenilikAc = !S.yenilikAc; ciz(); };
    if ($('yenilikTamam')) $('yenilikTamam').onclick = () => { try { localStorage.setItem('sb_yenilik_gordu', YENILIK.surum); } catch (e) { /* önemsiz */ } ciz(); };
    document.querySelectorAll('[data-kom]').forEach((b) => { b.onclick = () => {
      if (b.dataset.kom === 'gordum') { SES.susYerel = Date.now() + 5 * 60000; sesKontrol(); }   // ses hemen kesilsin
      komutGonder({ tur: b.dataset.kom }, b);
    }; });
    document.querySelectorAll('[data-ata]').forEach((b) => { b.onclick = () => ataAc(talepler[+b.dataset.ata]); });
    document.querySelectorAll('[data-rata]').forEach((b) => {   // rezervasyona şoför atama (ileri tarihli: tüm şoförler listelenir)
      b.onclick = () => {
        const r = ((S.durum && S.durum.rezervasyonlar) || []).find((x) => String(x.id) === b.dataset.rata);
        if (r) ataAc(Object.assign({ tip: 'rezervasyon' }, r), true);
      };
    });
    document.querySelectorAll('[data-detay]').forEach((b) => { b.onclick = () => talepDetay(talepler[+b.dataset.detay], musait); });
    document.querySelectorAll('[data-sofor]').forEach((b) => { b.onclick = () => soforDetay(sfSira[+b.dataset.sofor]); });
    document.querySelectorAll('[data-basvuru]').forEach((b) => { b.onclick = () => basvuruDetay(basv[+b.dataset.basvuru]); });
    document.querySelectorAll('[data-tik]').forEach((b) => { b.onclick = () => tikle(basv[+b.dataset.tik], b); });
    document.querySelectorAll('[data-destek]').forEach((b) => { b.onclick = () => destekAc(destek[+b.dataset.destek], basv); });
    if ($('cikis')) $('cikis').onclick = cikisYap;
    if ($('bildirimAc')) $('bildirimAc').onclick = bildirimAc;
    if ($('bildAyar')) $('bildAyar').onclick = () => window.ReactNativeWebView.postMessage('bildirim-ayar');
    document.querySelectorAll('[data-karne]').forEach((a) => { a.onclick = (e) => { e.preventDefault(); sekmeAc('karne'); }; });
    document.querySelectorAll('[data-sekme]').forEach((a) => { a.onclick = (e) => { e.preventDefault(); if (a.dataset.video) SO.hesap = 'video'; sekmeAc(a.dataset.sekme); if (a.dataset.video) vdYenile(); }; });
    if (B === 'karne') karneBagla();
    if (S.ata) cizAta();
    if ($('turAc')) $('turAc').onclick = () => turBaslat();
    if (!S.turDenendi && S.ekip) {   // ilk kez açan kişiye bir kez kendiliğinden gösterilir
      S.turDenendi = true;
      let g = null;
      try { g = localStorage.getItem('sb_tur_gordu'); } catch (x) { /* önemsiz */ }
      if (!g) setTimeout(() => turBaslat(), 1500);
    }
  }
  function sekmeAc(s) {
    S.sekme = s;
    try { localStorage.setItem('sb_sekme', s); } catch (e) { /* önemsiz */ }
    ciz();
    window.scrollTo(0, 0);
  }

  function oneri(t, musait) {
    const n = t.nereden;
    if (!n || !sayiMi(n.enlem) || !sayiMi(n.boylam)) return '';
    const l = musait.filter((s) => sayiMi(s.enlem) && sayiMi(s.boylam))
      .map((s) => ({ s, k: km(+n.enlem, +n.boylam, +s.enlem, +s.boylam) })).sort((a, b) => a.k - b.k);
    if (!l.length) return ik('harita') + 'Konumu bilinen müsait şoför yok';
    const eski = l[0].s.konum_ms && Date.now() - l[0].s.konum_ms > 30 * 60000;
    return ik('harita') + 'En yakın: ' + esc(l[0].s.ad) + ' ~' + kmYaz(l[0].k) + (l[0].s.konum_ms ? ' (konum ' + once(l[0].s.konum_ms) + (eski ? ', eski' : '') + ')' : '');
  }

  /* ---------------- detay pencereleri ---------------- */
  const harita = (y) => 'https://www.google.com/maps/search/?api=1&query=' + (sayiMi(y.enlem) && sayiMi(y.boylam) ? (+y.enlem) + ',' + (+y.boylam) : encodeURIComponent([y.adres, y.ilce, y.il].filter(Boolean).join(', ')));
  function pencere(h) {
    let p = $('detayPerde');
    if (!p) { p = document.createElement('div'); p.id = 'detayPerde'; p.className = 'perde'; document.body.appendChild(p); }
    p.innerHTML = '<div class="pencere">' + h + '<button class="btn" id="detayKapat" style="margin-top:10px">Kapat</button></div>';
    p.onclick = (e) => { if (e.target === p) p.remove(); };
    $('detayKapat').onclick = () => p.remove();
    return p;
  }
  // Kampanya ekle / düzenle penceresi. Görsel telefonda 600x200'e kırpılıp JPEG olarak komutla gider (site 600x200 ister).
  function kampanyaForm(x) {
    const yeni = !x;
    const v = x || { isletme: '', yuzde: '', kupon: '', durum: 'Aktif', aciklama: '' };
    const p = pencere('<h3>' + (yeni ? 'Yeni kampanya' : 'Kampanyayı düzenle') + '</h3>' + (yeni ? '' : '<div class="alt">#' + esc(v.id) + ' · ' + esc(v.kullanim || '0') + ' kullanım</div>') +
      '<label class="ky-et" for="kpI">İşletme / kampanya adı</label><input id="kpI" class="ky-alan" maxlength="255" value="' + esc(v.isletme) + '">' +
      '<div class="ikili"><div><label class="ky-et" for="kpK">Kupon kodu</label><input id="kpK" class="ky-alan" maxlength="100" autocapitalize="characters" value="' + esc(v.kupon) + '"></div>' +
      '<div><label class="ky-et" for="kpY">İndirim %</label><input id="kpY" class="ky-alan" type="number" inputmode="numeric" min="1" max="100" value="' + esc(v.yuzde) + '"></div></div>' +
      '<label class="ky-et">Durum</label><div class="ky-cipler" id="kpD">' + ['Aktif', 'Pasif'].map((d) => '<button type="button" class="ky-cip" data-kd="' + d + '" aria-pressed="' + (v.durum === d) + '">' + d + '</button>').join('') + '</div>' +
      '<label class="ky-et" for="kpA">Açıklama</label><textarea id="kpA" class="ky-alan" maxlength="5000" rows="3">' + esc(v.aciklama || '') + '</textarea>' +
      '<label class="ky-et" for="kpR">Görsel' + (yeni ? '' : ' (değiştirmek için seç)') + '</label><input id="kpR" type="file" accept="image/png,image/jpeg,image/webp">' +
      '<canvas id="kpC" width="600" height="200" hidden style="width:100%;border-radius:10px;margin-top:8px"></canvas><small class="alt" id="kpRn"></small>' +
      (!yeni && /^\/static\//.test(v.gorsel || '') ? '<img id="kpEski" src="' + ADMIN + esc(v.gorsel.slice(1)) + '" alt="Şu anki görsel" style="width:100%;border-radius:10px;margin-top:8px">' : '') +
      '<button class="btn yesil" id="kpKaydet" style="margin-top:12px">' + (yeni ? 'Kampanyayı ekle' : 'Değişiklikleri kaydet') + '</button>');
    let durum = v.durum, resim = '';
    p.querySelector('#kpD').onclick = (e) => {
      const b = e.target.closest('[data-kd]');
      if (!b) return;
      durum = b.dataset.kd;
      p.querySelectorAll('#kpD [data-kd]').forEach((c) => c.setAttribute('aria-pressed', String(c === b)));
    };
    p.querySelector('#kpR').onchange = async (e) => {
      const f = e.target.files[0], c = p.querySelector('#kpC'), n = p.querySelector('#kpRn');
      resim = '';
      if (!f) { c.hidden = true; n.textContent = ''; return; }
      try {
        const img = new Image();
        img.src = URL.createObjectURL(f);
        await img.decode();
        // 3:1 orta kırpma
        const o = img.naturalWidth / img.naturalHeight, sw = o > 3 ? img.naturalHeight * 3 : img.naturalWidth, sh = o > 3 ? img.naturalHeight : img.naturalWidth / 3;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, 600, 200);
        ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, 0, 0, 600, 200);
        URL.revokeObjectURL(img.src);
        resim = c.toDataURL('image/jpeg', 0.9);
        c.hidden = false;
        if (p.querySelector('#kpEski')) p.querySelector('#kpEski').hidden = true;
        n.textContent = Math.abs(o - 3) > 0.05 ? 'Görsel 600×200 değildi; kenarları kırpıldı. Önizleme yukarıda.' : 'Görsel hazır (600×200).';
      } catch (er) { n.textContent = 'Bu görsel açılamadı, başka bir dosya seçin.'; c.hidden = true; }
    };
    p.querySelector('#kpKaydet').onclick = (e) => {
      const isletme = p.querySelector('#kpI').value.trim(), kupon = p.querySelector('#kpK').value.trim(), yuzde = p.querySelector('#kpY').value.trim();
      const aciklama = p.querySelector('#kpA').value.trim();
      if (!isletme || !kupon) { bildir('İşletme adı ve kupon kodu boş olamaz.'); return; }
      if (!/^\d{1,3}$/.test(yuzde) || +yuzde < 1 || +yuzde > 100) { bildir('İndirim 1 ile 100 arasında olmalı.'); return; }
      if (/\s/.test(kupon)) { bildir('Kupon kodunda boşluk olmasın.'); return; }
      const k = { isletme_adi: isletme, yuzde: yuzde, kupon: kupon, durum: durum, aciklama: !yeni && aciklama === String(v.aciklama || '').trim() ? null : aciklama };   // null: açıklama değişmedi, sitedeki tam metin korunur
      if (resim) k.resim = resim;
      if (!confirm((yeni ? kupon + ' kampanyası eklensin mi?' : kupon + ' kampanyasındaki değişiklikler kaydedilsin mi?') + '\n\n%' + yuzde + ' indirim · ' + durum)) return;
      komutGonder({ tur: 'kampanya', ilan_tipi: yeni ? 'ekle' : 'guncelle', ilan_id: yeni ? null : String(v.id), metin: JSON.stringify(k) }, e.target, kupon);
      p.remove();
    };
  }
  function bilgi(ad, deger) { return deger ? '<div class="kom"><span style="color:var(--soluk)">' + esc(ad) + ':</span> <b>' + deger + '</b></div>' : ''; }
  function talepDetay(t, musait) {
    const n = t.nereden || {}, v = t.nereye || {};
    const dk = Math.floor((Date.now() - t.olusma) / 60000);
    let h = '<h3>' + esc(yerYaz(n)) + ' → ' + esc(yerYaz(v)) + '</h3><div class="alt">' + (t.sessiz ? 'Uyarı dışı · ' : '') + dk + ' dk bekliyor</div>';
    h += bilgi('Nereden', esc([n.adres, n.ilce, n.il].filter(Boolean).join(', ')));
    h += bilgi('Nereye', esc([v.adres, v.ilce, v.il].filter(Boolean).join(', ')));
    h += bilgi('Oluşturma', new Date(t.olusma).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }));
    h += bilgi('Tutar', t.tutar ? esc(t.tutar) + ' TL' : '');
    h += bilgi('Tür', t.tip === 'planli' ? 'Planlı' : t.tip === 'anlik' ? 'Anlık' : '');
    const l = sayiMi(n.enlem) ? musait.filter((s) => sayiMi(s.enlem)).map((s) => ({ s, k: km(+n.enlem, +n.boylam, +s.enlem, +s.boylam) })).sort((a, b) => a.k - b.k) : [];
    if (l.length) {
      h += '<div class="kom" style="color:var(--soluk)">Müsait şoförler (yakından uzağa):</div>' + l.map((x) =>
        '<div class="kom"><b>' + esc(x.s.ad) + '</b> · ~' + kmYaz(x.k) + (x.s.konum_ms ? ' · konum ' + once(x.s.konum_ms) : '') + '</div>').join('');
    }
    h += '<div class="ikili" style="margin-top:12px"><a class="btn" style="text-align:center;text-decoration:none" href="' + harita(n) + '" target="_blank" rel="noopener">' + ik('harita') + 'Haritada aç</a>' +
      (t.id ? '<a class="btn" style="text-align:center;text-decoration:none" href="' + ADMIN + 'admin/ilanlar/' + encodeURIComponent(t.tip || 'anlik') + '/' + encodeURIComponent(t.id) + '" target="_blank" rel="noopener">Admin\'de aç</a>' : '<span></span>') + '</div>';
    if (t.id) h += '<button class="btn yesil" id="detayAta" style="margin-top:8px">Şoför ata</button>';
    pencere(h);
    if ($('detayAta')) $('detayAta').onclick = () => { $('detayPerde').remove(); ataAc(t); };
  }
  function soforDetay(s) {
    let h = '<h3>' + esc(s.ad) + '</h3><div class="alt">' + esc(s.durum || '?') + (s.cevrimici ? ' · uygulama açık' : ' · uygulama kapalı') + '</div>';
    h += bilgi('Konum', s.konum_ms ? once(s.konum_ms) + ' alındı' + (Date.now() - s.konum_ms > 30 * 60000 ? ' (eski olabilir)' : '') : 'bilinmiyor');
    h += bilgi('Telefon', s.telefon ? esc(s.telefon) : '');
    h += '<div class="ikili" style="margin-top:12px">' +
      (sayiMi(s.enlem) ? '<a class="btn" style="text-align:center;text-decoration:none" href="' + harita(s) + '" target="_blank" rel="noopener">' + ik('harita') + 'Haritada aç</a>' : '<span></span>') +
      (s.telefon ? '<a class="btn mavi" style="text-align:center;text-decoration:none" href="tel:' + esc(String(s.telefon).replace(/[^\d+]/g, '')) + '">' + ik('tel') + 'Ara</a>' : '<span></span>') + '</div>';
    pencere(h);
  }

  /* ---------------- harita ---------------- */
  function haritaCiz(talepler, soforler, e, el, musait, sosList) {
    if (!el) {
      el = document.createElement('div');
      el.id = 'harita';
      S.haritaEl = el;
    }
    $('haritaYer').appendChild(el);
    if (!S.harita) {
      S.harita = L.map(el, { zoomControl: true, attributionControl: true }).setView([37.86, 27.26], 11);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(S.harita);
      S.haritaKatman = L.layerGroup().addTo(S.harita);
      // v3: yan yana şoförler tek yuvarlakta toplanır (talep ve SOS noktaları gruplanmaz, hep görünür)
      S.soforKume = L.markerClusterGroup
        ? L.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 50, spiderfyOnMaxZoom: true,
            iconCreateFunction: (c) => {
              const l = c.getAllChildMarkers(), n = l.length, mes = l.filter((x) => x.options.mesgul).length, b = n > 9 ? 46 : 40;
              return L.divIcon({ html: '<div class="kume' + (mes > n / 2 ? ' mesgul' : '') + '" style="width:' + b + 'px;height:' + b + 'px">' + n + '</div>', className: '', iconSize: [b, b] });
            } }).addTo(S.harita)
        : S.haritaKatman;
    }
    setTimeout(() => S.harita.invalidateSize(), 0);
    const kat = S.haritaKatman;
    kat.clearLayers();
    if (S.soforKume !== kat) S.soforKume.clearLayers();
    const noktalar = [];
    soforler.filter((s) => sayiMi(s.enlem) && sayiMi(s.boylam)).forEach((s) => {
      const eski = !s.konum_ms || Date.now() - s.konum_ms > 30 * 60000;
      const renk = s.durum === 'Müsait' ? '#2ecc71' : s.durum === 'Meşgul' ? '#f5b041' : '#8a90a0';
      const m = L.circleMarker([+s.enlem, +s.boylam], { radius: 8, color: renk, weight: 3, fillColor: '#fff', fillOpacity: eski ? 0.35 : 1, opacity: eski ? 0.6 : 1, dashArray: eski ? '3 3' : null, mesgul: s.durum === 'Meşgul' })
        .bindPopup('<b>' + esc(s.ad) + '</b><br>' + esc(s.durum || '') + (s.hiz != null ? ' · ' + esc(String(s.hiz)) + ' km/s' : '') + (s.konum_ms ? '<br>konum ' + once(s.konum_ms) : ''));
      S.soforKume.addLayer(m);
      noktalar.push([+s.enlem, +s.boylam]);
    });
    talepler.filter((t) => !t.sessiz && t.nereden && sayiMi(t.nereden.enlem) && sayiMi(t.nereden.boylam)).forEach((t) => {
      const sv = seviye(t.yasDk, e);
      const renk = { acil: '#ff4757', alarm: '#ff7a2f', uyari: '#f5b041', ok: '#2ecc71' }[sv[0]];
      const m = L.circleMarker([+t.nereden.enlem, +t.nereden.boylam], { radius: 11, color: '#111', weight: 2, fillColor: renk, fillOpacity: 0.95 })
        .bindTooltip(esc(yerYaz(t.nereden)) + ' · ' + Math.floor(t.yasDk) + ' dk', { direction: 'top' });
      m.on('click', () => talepDetay(t, musait));
      kat.addLayer(m);
      noktalar.push([+t.nereden.enlem, +t.nereden.boylam]);
    });
    (sosList || []).filter((x) => sayiMi(x.enlem) && sayiMi(x.boylam)).forEach((x) => {
      const m = L.circleMarker([+x.enlem, +x.boylam], { radius: 14, color: '#fff', weight: 3, fillColor: '#ff1f3d', fillOpacity: 1, className: 'sos-nokta' })
        .bindTooltip('SOS #' + esc(x.id) + ' · ' + esc(x.durum || ''), { direction: 'top', permanent: true });
      kat.addLayer(m);
      noktalar.push([+x.enlem, +x.boylam]);
    });
    // İlk açılışta (ya da nokta sayısı değişince) tümünü sığdır; kullanıcı yakınlaştırdıysa bozma
    const imza = noktalar.length;
    if (noktalar.length && S.haritaImza !== imza) {
      S.haritaImza = imza;
      S.harita.fitBounds(noktalar, { padding: [30, 30], maxZoom: 13 });
    }
  }

  /* ---------------- destek talepleri: yanıt önerisi ---------------- */
  const kucuk = (s) => String(s || '').toLocaleLowerCase('tr-TR');
  const ayni = (a, b) => kucuk(a).replace(/\s+/g, ' ').trim() === kucuk(b).replace(/\s+/g, ' ').trim();
  // Kural tabanlı öneri: konu + mesajdaki kelimeler + kendi verimiz (başvuru listesi). Yapay zekâ değil, ücretsiz.
  // Destek talebindeki kişi kim? Kabul edilmiş şoför (eklenti telefonla eşleştirir, t.sofor_no) / aday (bekleyen başvuru) / üye
  const tel10 = (s) => (String(s || '').replace(/\D/g, '').match(/5\d{9}$/) || [''])[0];
  function kimlik(t, basv) {
    // Önce telefon (son 10 hane); isim yalnızca ad doluysa ve tek aday varsa (aynı adlı iki kişi karışmasın)
    const liste = basv || [];
    const tt = tel10(t.tel);
    const adlar = String(t.ad || '').trim() ? liste.filter((x) => ayni(x.ad, t.ad)) : [];
    const b = (tt && liste.find((x) => tel10(x.telefon) === tt)) || (adlar.length === 1 ? adlar[0] : undefined);
    if (t.sofor_no) return { tur: 'sofor', b: b, simge: 'tamam', yazi: 'Kabul edilmiş şoför #' + t.sofor_no };
    if (b) return { tur: 'aday', b: b, simge: 'belge', yazi: 'Aday · başvuru #' + b.no + ' incelemede' };
    if (t.red) return { tur: 'red', b: null, simge: 'kapat', yazi: (/Çıkar/i.test(t.red.durum) ? 'Şoförlükten çıkarıldı' : 'Başvurusu reddedildi') + ' · başvuru #' + t.red.no };
    if (t.sofor_no == null) return { tur: '?', b: null, simge: 'sofor', yazi: 'Şoför mü, üye mi bilinmiyor' };
    return { tur: 'uye', b: null, simge: 'sofor', yazi: 'Üye · şoför değil, bekleyen başvurusu yok' };
  }
  function yanitOner(t, basv) {
    const ad = String(t.ad || '').split(' ')[0];
    const kisi = (t.mesajlar || []).filter((m) => m.kim === 'kisi');
    // Önce kişinin kendi yazdığına bakılır; konu (ör. "Şoför / Üye") yalnızca mesajdan bir şey çıkmazsa kullanılır
    const metin = kucuk(kisi.map((m) => m.metin).join(' '));
    const konu = kucuk(t.konu);
    const sonKisa = kisi.length > 1 && /^[\s?.!]+$/.test(kisi[kisi.length - 1].metin);   // "?", "?????" gibi hatırlatma
    // Sözcük başında eşleşir ("Kartal" içindeki "kart" sayılmaz); sonda '$' olan anahtar sözcük sonunda da biter
    const HARF = 'a-zçğıöşü0-9';
    const kacir = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const var_ = (...k) => k.some((x) => new RegExp('(^|[^' + HARF + '])' + kacir(x.replace(/\$$/, '')) + (x.endsWith('$') ? '(?![' + HARF + '])' : '')).test(metin));
    const kim = kimlik(t, basv);
    const basvurusu = kim.b;
    let govde;
    const belgeKonusu = var_('src', 'psikotek', 'psiko tek');
    const belgeHazir = belgeKonusu && !var_('yok', 'var mı', 'var mi', 'şart mı', 'gerekli mi', 'zorunlu mu') &&
      (var_('hazır', 'aldım', 'tamamladım', 'yükled', 'elimde', 'mevcut') || /\bvar\b/.test(metin));
    // Son mesaj yalnızca teşekkürse (soru yok, kısa) eski mesajlara bakmadan kısa karşılık (kullanıcı, 2026-11-19: başvurusu olana inceleme mesajı gidiyordu)
    const sonMesaj = kucuk(kisi.length ? kisi[kisi.length - 1].metin : '');
    const tesekkurKalip = /teşekkür\w*|tesekkur\w*|sağ ?ol\w*|sagol\w*|eyvallah|allah razı olsun|eline sağlık/g;
    // Teşekkür ve nezaket sözcükleri çıkınca geriye anlamlı söz kalmamalı ("başvurdum ekranım kapalı teşekkürler" teşekkür sayılmaz)
    const kalan = sonMesaj.replace(tesekkurKalip, ' ').replace(/[^a-zçğıöşü\s]/g, ' ').split(/\s+/)
      .filter((w) => w && !['ederim', 'ederiz', 'çok', 'cok', 'size', 'siz', 'sizlere', 'de', 'da', 'abi', 'hocam', 'kardeşim', 'iyi', 'günler', 'akşamlar', 'çalışmalar', 'geceler', 'tamam', 'tamamdır', 'peki', 'ok', 'okey', 'anladım', 'anlaşıldı', 'bilgi', 'bilgilendirme', 'için', 'ilginiz', 'ilginize', 'yardımınız', 'merhaba', 'selam', 'hayırlı', 'olsun', 'kolay', 'gelsin', 'rica'].includes(w));
    const sadeceTesekkur = tesekkurKalip.test(sonMesaj) && !sonMesaj.includes('?') && kalan.length <= 1;
    if (sadeceTesekkur && kim.tur === 'aday') {
      return '';   // Teşekkür eden adaya cevap yazılmaz (kullanıcı, 2026-11-19)
    } else if (sadeceTesekkur) {
      govde = 'Rica ederiz, ' + ((kim.tur === 'sofor' || kim.tur === 'aday') ? 'iyi çalışmalar dileriz.' : 'iyi yolculuklar dileriz.');
    } else if (belgeHazir && kim.tur === 'aday') {
      // Kabul edilmeden "belgem hazır" diyen aday → önce başvurunun sonuçlanması beklenir (kullanıcı, 2026-11-19)
      govde = 'Teşekkürler! Başvurunuz #' + basvurusu.no + ' şu an inceleme aşamasında. Başvurunuz kabul edildikten sonra SRC, psikoteknik belgenizi ve profil fotoğrafınızı uygulamadan nasıl yükleyeceğinizi size ileteceğiz.';
    } else if (belgeHazir && kim.tur === 'red') {
      // Reddedilmiş/çıkarılmış kişiye yükleme talimatı verilmez; nötr cevap, kararı ekip verir
      govde = 'Mesajınız için teşekkürler. Başvurunuzun durumunu kontrol edip size dönüş yapacağız.';
    } else if (belgeHazir && kim.tur === 'uye') {
      govde = 'Teşekkürler! Belgeleri yükleyebilmek için önce uygulamadan şoför başvurusu yapmanız gerekiyor. Başvurunuz kabul edildikten sonra SRC, psikoteknik belgenizi ve profil fotoğrafınızı yükleyebileceksiniz.';
    } else if (belgeHazir) {
      // Kabul edilmiş şoför (ya da bilinmiyor) → uygulamadan kendisi yüklesin (kullanıcı, 2026-11-19)
      govde ='Teşekkürler! Uygulamada Profil > Belgelerim bölümünden SRC, psikoteknik belgenizi ve profil fotoğrafınızı yükleyin. Profil > Kişisel Bilgiler\'in en altındaki "Kendimi tanıtıyorum" alanını da doldurun. Ardından kontrol edip dönüş yapacağız.' +
        (basvurusu ? ' Başvurunuz #' + basvurusu.no + ' sistemimizde kayıtlı.' : '');
    } else if (belgeKonusu) {
      // "SRC/psikoteknik şart mı?" → şart (kullanıcı, 2026-11-19); başvuru için değil, işe başlamak için
      govde = 'Evet, SRC ve psikoteknik belgesi bizimle şoför olarak çalışabilmek için şarttır; bu belgeler olmadan çalışmaya başlamak mümkün değil. ' +
        'Başvurunuzu belgeler henüz yokken de yapabilirsiniz; başvurunuz incelenir ve sizinle görüşülür. Ancak işe başlamadan önce SRC ve psikoteknik belgelerinizi tamamlamanız gerekiyor. ' +
        'SRC belgesi sürücü kursları üzerinden, psikoteknik belgesi ise yetkili psikoteknik merkezlerinden alınabiliyor.' +
        (basvurusu ? ' Başvurunuz #' + basvurusu.no + ' sistemimizde kayıtlı ve inceleme aşamasında.' : '');
    } else if (/(hesa[bp]|üyeli[kğ]|uyeli[kg]|kayd|kayıt|veriler)\S*(\s+\S+){0,3}?\s+(kapat|sil|iptal|dondur|sonlandır|sonlandir|kaldır|kaldir|feshet)/.test(metin) ||
      var_('üyelikten çık', 'uygulamadan çıkmak ist', 'hesap kapatma', 'hesap silme')) {
      // Hesap kapatma talebi → uygulamadan kendisi iletsin (kullanıcı, 2026-11-23)
      govde = 'Hesabınızı kapatmak için uygulamada Profil > Yardım ve Destek bölümünün en altındaki "Hesap İşlemleri" kısmından talebinizi iletebilirsiniz. Talebiniz bize ulaştığında işleminizi gerçekleştireceğiz.';
    } else if (var_('başvur', 'şoför ol', 'evrak', 'belge', 'ehliyet', 'adli sicil', 'ekranım kapalı', 'onay') || (basvurusu && !var_('ödeme', 'iptal', 'gecik'))) {
      const b = basvurusu;
      if (b) {
        // SRC/psikoteknik başvuruda istenmiyor; görüşmeden sonra, işe başlamadan önce isteniyor (kullanıcı, 2026-11-19)
        govde = 'Şoför başvurunuz #' + b.no + ' (' + b.tarih + ') sistemimizde kayıtlı ve şu an inceleme aşamasında. ' +
          'İncelemenin ardından sizinle görüşeceğiz; görüşmeden sonra, çalışmaya başlamadan önce SRC ve psikoteknik belgelerinizi de isteyeceğiz.' +
          ((b.src && b.psiko) ? '' : ' Hazırlamaya şimdiden başlarsanız süreç hızlanır.');
      } else {
        govde = 'Şoför başvurunuzla ilgili kontrol yaptık ancak başvuruyu bekleyenler arasında göremedik. Uygulamadaki "Şoför Başvurusu" adımlarını tamamlayıp ehliyet ve adli sicil belgenizi yüklediğinizden emin olur musunuz? Tamamladıysanız başvuruda kullandığınız telefon numarasını yazmanız yeterli, hemen bakalım.';
      }
    } else if (var_('kazanç', 'kazan', 'şoför olsa', 'şoför olmak', 'şöför olsa', 'çalışmak ist', 'etkin mi', 'aktif mi', 'hangi şehir', 'bölge')) {
      govde = 'İlginiz için teşekkür ederiz. Şoför olarak çalışmak için uygulamadaki şoför başvurusu adımını tamamlamanız yeterli. Başvurunuz incelendikten sonra ekibimiz çalışma bölgeleri ve kazanç detayları hakkında sizinle görüşecek. Çalışmaya başlamadan önce SRC ve psikoteknik belgesi gerekiyor; görüşmeden sonra bunları isteyeceğiz.';
    } else if (var_('üyelik', 'üye ol', 'kayıt', 'tamamla', 'hesap aç', 'hesabımı aç')) {
      govde = 'Üyeliğinizi tamamlamanıza yardımcı olalım. Hangi adımda takıldığınızı yazar mısınız? Uygulamayı yolcu olarak mı kullanmak istiyorsunuz, yoksa şoför olarak mı çalışmak istiyorsunuz? Buna göre size adım adım yol gösterelim.';
    } else if (var_('gecik', 'gelmedi', 'bekledim') && var_('iade', 'ücret', 'para')) {
      govde = 'Yaşadığınız gecikme için özür dileriz. Yolculuğun tarih ve saatini yazarsanız şoförümüzle görüşüp ücret iadesi talebinizi inceleyecek ve en kısa sürede size dönüş yapacağız.';
    } else if (var_('ödeme', 'ücret', 'para', 'iade', 'kart$', 'kartı', 'kartla', 'kartta', 'karttan', 'iban', 'fatura', 'çekildi', 'tahsil')) {
      govde = 'Ödemenizle ilgili kontrol yapıyoruz. Ödemenin tarihini ve tutarını, varsa dekontunu yazarsanız konuyu hızlıca sonuçlandırırız.';
    } else if (var_('iptal')) {
      govde = 'İptal talebinizi aldık. Yolculuğun tarih ve saatini yazarsanız işlemi hemen yapıp size bilgi verelim.';
    } else if (var_('gelmedi', 'gecik', 'bekledim', 'bekliyorum', 'nerede', 'ulaşamadım', 'kaba$', 'kabay', 'kabal', 'şikayet')) {
      govde = 'Yaşadığınız durum için özür dileriz. Yolculuğun tarih ve saatini yazarsanız şoförümüzle görüşüp en kısa sürede size dönüş yapacağız.';
    } else if (var_('hata', 'açılmıyor', 'giriş', 'şifre', 'çalışmıyor', 'kod', 'sms', 'uygulama', 'teknik', 'donuyor')) {
      govde = 'Sorunu çözmek için uygulamayı güncelleyip yeniden açmayı deneyebilir misiniz? Devam ederse telefonunuzun modelini ve gördüğünüz hata mesajını (mümkünse ekran görüntüsüyle) yazarsanız hemen ilgileniriz.';
    } else if (var_('sil$', 'silin', 'silme', 'sildir', 'silebil', 'kapat')) {
      govde = 'Hesabınızla ilgili talebinizi aldık. İşlemi güvenle yapabilmemiz için hesabınızda kayıtlı telefon numarasını yazar mısınız?';
    } else if (var_('teşekkür', 'sağol', 'tamam', 'eyvallah')) {
      govde = 'Rica ederiz, iyi yolculuklar dileriz.';
    } else if (konu.includes('teknik')) {
      govde = 'Yaşadığınız teknik sorunu çözmek için biraz daha bilgiye ihtiyacımız var: hangi ekranda ne oluyor, telefonunuzun modeli nedir? Mümkünse ekran görüntüsü de ekleyebilirsiniz.';
    } else if (konu.includes('yolculuk')) {
      govde = 'Yolculuğunuzla ilgili mesajınızı aldık. Yolculuğun tarih ve saatini yazarsanız hemen inceleyip size dönüş yapalım.';
    } else {
      govde = 'Mesajınız için teşekkür ederiz. Konuyu inceleyip en kısa sürede size dönüş yapacağız.';
    }
    // "Merhaba" yalnızca ilk cevapta; daha önce biz yazdıysak konuşma devam ediyor (kullanıcı, 2026-11-19)
    const ilkCevap = !(t.mesajlar || []).some((m) => m.kim === 'destek');
    return (ilkCevap ? 'Merhaba' + (ad ? ' ' + ad : '') + ',\n' : '') + (sonKisa ? 'Geç dönüş için kusura bakmayın. ' : '') + govde + '\n\nŞoför Bey Destek Ekibi';
  }
  // Kişinin son mesajına bağlı anahtar: yeniden yazınca anahtar değişir, talep tekrar görünür (basvuru_takip tablosunda, ekip ortak)
  function destekAnahtar(t) {
    const son = (t.mesajlar || []).filter((m) => m.kim === 'kisi').slice(-1)[0] || {};
    return 'd:' + t.tip + ':' + t.id + ':' + (son.zaman || '') + ':' + String(son.metin || '').length;
  }
  function destekAc(t, basv) {
    let h = '<h3>' + ik('destek') + esc(t.ad || 'Kişi') + '</h3><div class="alt">' + esc(t.konu) + ' · #' + esc(t.id) + '</div><div class="alt"><b>' + ik(kimlik(t, basv).simge) + esc(kimlik(t, basv).yazi) + '</b></div>';
    h += '<div class="sohbet">' + (t.mesajlar || []).map((m) => '<div class="balon ' + (m.kim === 'destek' ? 'biz' : 'o') + '">' + esc(m.metin) + '<small>' + esc(m.zaman) + '</small></div>').join('') + '</div>';
    h += '<div class="basv-gun">Önerilen yanıt (düzeltebilirsin)</div><textarea id="destekMetin" rows="7" maxlength="3000"></textarea>' +
      '<div class="ikili" style="margin-top:8px"><a class="btn" style="text-align:center;text-decoration:none" href="' + ADMIN + 'admin/destek-talepleri/' + encodeURIComponent(t.tip) + '/' + encodeURIComponent(t.id) + '" target="_blank" rel="noopener">Admin\'de aç</a>' +
      '<button class="btn yesil" id="destekGonder">Gönder</button></div>' +
      '<label class="alt" style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" id="destekGerekmez"> Cevap gerekmiyor (tekrar yazana kadar gizle)</label>' +
      '<p class="alt" style="margin-top:8px">Cevabı açık olan bilgisayardaki eklenti gönderir; birkaç saniye sürer.</p>';
    pencere(h);
    $('destekMetin').value = yanitOner(t, basv);
    if (!$('destekMetin').value) $('destekMetin').placeholder = 'Aday yalnızca teşekkür etmiş, cevap gerekmiyor. Aşağıdaki kutucuğu işaretleyebilirsin.';
    $('destekGerekmez').onchange = async (e) => {
      if (!e.target.checked) return;
      await tikle({ no: destekAnahtar(t), ad: t.ad || 'Talep' }, e.target);
      const p = $('detayPerde'); if (p) p.remove();
    };
    $('destekGonder').onclick = () => {
      const m = $('destekMetin').value.trim();
      if (!m) { bildir('Yanıt boş olamaz'); return; }
      komutGonder({ tur: 'destek_cevap', ilan_tipi: t.tip, ilan_id: String(t.id), metin: m }, $('destekGonder'), t.ad || 'Kişi');
      $('detayPerde').remove();
    };
  }

  /* ---------------- haftalık karne ---------------- */
  async function karneYukle() {
    if (DEMO) return;
    const { data } = await S.db.from('karneler').select('hafta,veri,olusturma').order('hafta', { ascending: false }).limit(1);
    if (!data || !data.length) { S.karne = null; ciz(); return; }
    const k = data[0];
    const { data: ok } = await S.db.from('karne_okuma').select('kim,zaman').eq('hafta', k.hafta);
    const { data: ek } = await S.db.from('ekip').select('ad');
    S.karne = { hafta: k.hafta, veri: k.veri, okuyanlar: (ok || []).map((x) => x.kim), okuma: ok || [], ekip: (ek || []).map((x) => x.ad) };
    ciz();
  }
  // v3: Chart.js varsa dokununca sayı gösteren grafik; yoksa eski CSS çubukları
  function cubuklar(dizi, etiketler, renk) {
    if (window.Chart && dizi.length) {
      const id = 'kg' + (S.gSay = (S.gSay || 0) + 1);
      (S.gBekle = S.gBekle || []).push({ id, dizi, etiketler: dizi.length === 24 ? dizi.map((_, i) => String(i).padStart(2, '0') + ':00') : etiketler, renk });
      return '<div class="kr-cv"><canvas id="' + id + '" height="160" role="img" aria-label="Talep grafiği"></canvas></div>';
    }
    const en = Math.max(1, ...dizi);
    return '<div class="kr-grafik">' + dizi.map((n, i) => '<div class="kr-sut" title="' + esc(etiketler[i]) + ': ' + n + '"><i style="height:' + Math.round((n / en) * 100) + '%;background:' + renk + '"></i><span>' + esc(etiketler[i]) + '</span></div>').join('') + '</div>';
  }
  function liste(a, bos) {
    return a && a.length ? a.map((x) => '<div class="kom"><b>' + esc(x.kim || x.ad) + '</b> · ' + x.n + '</div>').join('') : '<div class="bos">' + bos + '</div>';
  }
  const gunYaz = (t) => { const x = new Date(t + 'T12:00:00'); return isNaN(x) ? String(t || '') : x.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' }); };
  // Gün sonu metnini (eklenti reportText / Kotlin gunSonu) sayılara çevirir; biçim tanınmazsa metin olduğu gibi gösterilir
  function gunlukRapor(metin) {
    const al = (re) => { const m = metin.match(re); return m ? m[1].trim() : null; };
    const talep = al(/Listeden çıkan[^:\n]*: (\d+)/);
    if (talep === null) return '<div class="kom" style="white-space:pre-line">' + esc(metin) + '</div>';
    const esik = al(/(\d+) dk üstü bekleyen/), gec = al(/dk üstü bekleyen: (\d+)/), ort = al(/Ortalama bekleme: ([\d.,]+)/), uzun = al(/en uzun: (\d+)/);
    const kar = al(/KAZANÇ[^\n]*\nBugün: ([^\n]+)/), karTum = al(/\nTüm zamanlar: ([^\n]+)/), toplam = al(/TOPLAM \((\d+)/);
    const basv = [['yeni', 'Yeni'], ['onaylanan', 'Onaylanan'], ['reddedilen', 'Reddedilen']]
      .map((x) => [x[0], al(new RegExp('(?:^|\\n)' + x[1] + ': (\\d+)')), al(new RegExp('(?:^|\\n)' + x[1] + ': \\d+ \\(([^\\n]*)\\)'))]).filter((x) => x[1] !== null);
    const sirala = (baslik, satir) => {
      const l = [...String(satir || '').matchAll(/([^,(]+) \((\d+)\)/g)].map((m) => [m[1].trim(), +m[2]]);
      return l.length ? '<div class="basv-gun">' + baslik + '</div>' + l.map((x) => '<div class="gr-sira"><span>' + esc(x[0]) + '</span><i><u style="width:' + Math.round(x[1] / l[0][1] * 100) + '%"></u></i><b>' + x[1] + '</b></div>').join('') : '';
    };
    return '<div class="sayilar" style="margin-top:6px"><div class="sayi"><b>' + talep + '</b><span>Sonuçlanan talep</span></div>' +
      '<div class="sayi"><b>' + esc(+talep ? String(ort || '–').replace('.', ',') : '–') + '</b><span>Ort. bekleme (dk)</span></div>' +
      '<div class="sayi"><b style="color:' + (+gec ? 'var(--kirmizi)' : 'var(--yesil)') + '">' + (gec || 0) + '</b><span>' + (esik || 5) + ' dk\'yı geçen</span></div></div>' +
      (+talep && uzun !== null ? '<div class="kom">En uzun bekleme: <b>' + uzun + ' dk</b></div>' : '') +
      (kar ? '<div class="kom">Şirket kârı bugün: <b>' + esc(kar) + '</b>' + (karTum ? ', tüm zamanlar: <b>' + esc(karTum) + '</b>' : '') + '</div>' : '') +
      (basv.length ? '<div class="kom">Şoför başvurusu: ' + basv.map((x) => '<b>' + x[1] + '</b> ' + x[0] + (x[2] ? ' (' + esc(x[2]) + ')' : '')).join(', ') + '</div>' : '') +
      sirala('En çok talep gelen yerler' + (toplam ? ' (toplam ' + toplam + ' talepte)' : ''), al(/alış bölgeleri: ([^\n]+)/)) +
      sirala('En yoğun saatler', al(/En yoğun saatler: ([^\n]+)/));
  }
  function karneAc() { sekmeAc('karne'); }
  // Karnenin içeriği (Karne sekmesinde gösterilir); "Okudum" düğmesi karneBagla ile bağlanır
  function karneIcerik() {
    const k = S.karne;
    if (!k) return '<h3>Haftalık rapor</h3><div class="alt">Henüz rapor yok. İlk rapor, veriler biriktikten sonra pazartesi sabahı hazırlanır.</div>';
    const v = k.veri || {};
    const tarih = String(k.hafta).split('-').reverse().join('.');
    const fark = v.onceki_talep != null && v.onceki_talep > 0 ? Math.round(((v.talep - v.onceki_talep) / v.onceki_talep) * 100) : null;
    const hizliYuzde = v.talep ? Math.round((v.hizli / v.talep) * 100) : 0;
    const saatler = (v.saatler || []).map((n, i) => n);
    const yogun = saatler.length ? saatler.indexOf(Math.max(...saatler)) : -1;
    const okudum = S.ekip && k.okuyanlar.indexOf(S.ekip.ad) !== -1;
    let h = '<h3>Haftalık rapor</h3><div class="alt">' + tarih + ' haftası (pazartesi–pazar)</div>' +
      '<div class="sayilar" style="margin-top:6px">' +
      '<div class="sayi"><b>' + (v.talep || 0) + '</b><span>Talep' + (fark != null ? ' · ' + (fark >= 0 ? '▲' : '▼') + Math.abs(fark) + '%' : '') + '</span></div>' +
      '<div class="sayi"><b>' + (v.ort_dk != null ? String(v.ort_dk).replace('.', ',') : '–') + '</b><span>Ort. atama (dk)</span></div>' +
      '<div class="sayi"><b style="color:' + (v.acil ? 'var(--kirmizi)' : 'var(--yesil)') + '">' + (v.acil || 0) + '</b><span>ACİL</span></div></div>' +
      '<div class="kom">5 dakikada atanan: <b>%' + hizliYuzde + '</b> · en uzun bekleme: <b>' + (v.en_uzun_dk != null ? v.en_uzun_dk + ' dk' : '–') + '</b>' + (yogun >= 0 && saatler[yogun] ? ' · en yoğun saat: <b>' + String(yogun).padStart(2, '0') + ':00</b>' : '') + '</div>' +
      '<div class="basv-gun">Günlere göre talep</div>' + cubuklar(v.gunler || [], ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'], 'var(--mavi)') +
      '<div class="basv-gun">Saatlere göre talep</div>' + cubuklar(saatler, saatler.map((_, i) => (i % 3 === 0 ? String(i) : '')), 'var(--sari)') +
      '<div class="basv-gun">En çok talep gelen yerler</div>' + liste(v.ilceler, 'Veri yok') +
      '<div class="basv-gun">Ekip: alarm "Gördüm"</div>' + liste(v.gordum, 'Kayıt yok') +
      '<div class="basv-gun">Ekip: başvuru tiki</div>' + liste(v.basvuru_tik, 'Kayıt yok') +
      '<div class="basv-gun">Ekip: panelden şoför atama</div>' + liste(v.panel_atama, 'Kayıt yok') +
      (v.destek ? '<div class="basv-gun">Destek talepleri</div><div class="kom">Cevap bekleyen talep: <b>' + (v.destek.talep || 0) + '</b> · mesaj: <b>' + (v.destek.mesaj || 0) + '</b> · panelden gönderilen cevap: <b>' + (v.destek.cevap || 0) + '</b></div>' +
        '<div class="basv-gun">Ekip: panelden destek cevabı</div>' + liste(v.destek.cevaplayan, 'Kayıt yok') : '') +
      '<div class="basv-gun">Kim okudu</div>' + (k.ekip || []).map((a) => {
        const o = k.okuma.find((x) => x.kim === a);
        return '<div class="kom">' + (o ? ik('tamam') + '<b>' + esc(a) + '</b> · ' + new Date(o.zaman).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '<b>' + esc(a) + '</b> · henüz okumadı') + '</div>';
      }).join('') +
      '<button class="btn" id="karnePdf" style="margin-top:12px">PDF olarak indir</button>' +
      (okudum ? '<div class="serit" style="background:var(--yesilAcik);color:var(--mavi);margin-top:12px">' + ik('tamam') + 'Okudun, teşekkürler.</div>' : '<button class="btn yesil" id="okudum" style="margin-top:12px">Okudum</button>');
    return h;
  }
  function grafikCiz() {
    (S.grafikler || []).forEach((g) => g.destroy());
    S.grafikler = [];
    const cs = getComputedStyle(document.documentElement), v = (r) => (/^var\((.+)\)$/.test(r) ? cs.getPropertyValue(RegExp.$1).trim() : r);
    (S.gBekle || []).forEach((g) => {
      const el = document.getElementById(g.id);
      if (!el) return;
      S.grafikler.push(new Chart(el, {
        type: 'bar',
        data: { labels: g.etiketler, datasets: [{ data: g.dizi, backgroundColor: v(g.renk), borderRadius: 6, maxBarThickness: 34 }] },
        // animasyon yok: panel her veri gelişinde yeniden çizilir, grafik titremesin
        options: { animation: false, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => ' ' + c.raw + ' talep' } } },
          scales: { x: { grid: { display: false }, ticks: { color: v('var(--soluk)'), autoSkip: true, maxRotation: 0, font: { family: 'Barlow', weight: 600 } } },
            y: { beginAtZero: true, grid: { color: v('var(--cizgi)') }, ticks: { color: v('var(--soluk)'), precision: 0 } } } }
      }));
    });
    S.gBekle = [];
  }
  function karneBagla() {
    grafikCiz();
    if ($('karnePdf')) $('karnePdf').onclick = () => raporPdf($('karnePdf'));
    const k = S.karne;
    if ($('okudum')) $('okudum').onclick = async () => {
      $('okudum').disabled = true;
      if (!DEMO) {
        const { error } = await S.db.from('karne_okuma').insert({ hafta: k.hafta, kim: S.ekip.ad });
        if (error && error.code !== '23505') { bildir('Kaydedilemedi: ' + error.message); $('okudum').disabled = false; return; }
        await karneYukle();
      } else { k.okuyanlar.push(S.ekip.ad); k.okuma.push({ kim: S.ekip.ad, zaman: new Date().toISOString() }); }
      bildir('Rapor okundu olarak işaretlendi');
      ciz();
    };
  }

  /* ---------------- telefon bildirimi (Web Push) ---------------- */
  const FN = C.url + '/functions/v1/push';
  const ayrik = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  // Android uygulaması (ŞB Kokpit APK) kendi bildirim adresini verir; panel onu giriş yapan kişi adına kaydeder
  async function expoKaydet() {
    const t = window.SB_EXPO_TOKEN;
    if (!t || !S.ekip || !S.db) return;
    const { error } = await S.db.from('push_abone').insert({ endpoint: 'expo:' + t, abonelik: { expo: t }, kim: S.ekip.ad });
    if (!error || error.code === '23505') { S.bildirim = 'acik'; ciz(); }
  }
  window.addEventListener('sb-expo-token', expoKaydet);
  // APK 1.10: telefonun izleme servisi için cihaza özel anahtar. Uygulama "anahtar gerek" deyince giriş yapan kişi adına alınır.
  // Kişi ekipten çıkarılınca anahtarı bulutta kendiliğinden geçersiz olur.
  let anahtarIstendi = false;
  async function cihazAnahtar() {
    if (!window.SB_ANAHTAR_GEREK || anahtarIstendi || !S.ekip || !S.db || !window.ReactNativeWebView) return;
    anahtarIstendi = true;
    const { data, error } = await S.db.rpc('cihaz_kaydet', { cihaz: (window.SB_CIHAZ || 'Android').slice(0, 60) });
    if (error || !data) { anahtarIstendi = false; return; }
    window.SB_ANAHTAR_GEREK = false;
    window.ReactNativeWebView.postMessage(JSON.stringify({ tip: 'anahtar', anahtar: data }));
  }
  window.addEventListener('sb-anahtar-gerek', cihazAnahtar);
  async function bildirimDurum() {
    if (window.ReactNativeWebView || C.uygulama) { if (window.SB_EXPO_TOKEN) await expoKaydet(); return window.SB_EXPO_TOKEN ? 'acik' : 'yok'; }
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return ios && !ayrik() ? 'ios' : 'yok';
    if (Notification.permission === 'denied') return 'engelli';
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub && Notification.permission === 'granted') {
        const { data } = await S.db.from('push_abone').select('endpoint').eq('endpoint', sub.endpoint);
        if (data && data.length) return 'acik';
      }
    } catch (e) { /* kapalı say */ }
    return 'kapali';
  }
  function anahtarDiz(b64) {
    const p = '='.repeat((4 - (b64.length % 4)) % 4);
    const s = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(s, (c) => c.charCodeAt(0));
  }
  async function bildirimAc() {
    const btn = $('bildirimAc');
    if (btn) btn.disabled = true;
    try {
      const izin = await Notification.requestPermission();
      if (izin !== 'granted') { S.bildirim = izin === 'denied' ? 'engelli' : 'kapali'; ciz(); return; }
      const reg = await navigator.serviceWorker.ready;
      const { anahtar } = await fetch(FN + '?islem=anahtar').then((r) => r.json());
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: anahtarDiz(anahtar) });
      const { error } = await S.db.from('push_abone').insert({ endpoint: sub.endpoint, abonelik: sub.toJSON(), kim: S.ekip.ad });
      if (error && error.code !== '23505') throw new Error(error.message);
      S.bildirim = 'acik';
      bildir('Bildirimler açıldı. Alarm gelince telefonun çalacak.');
      ciz();
    } catch (e) {
      bildir('Bildirim açılamadı: ' + (e && e.message ? e.message : e));
      if (btn) btn.disabled = false;
    }
  }

  // Çıkışta bu cihazın bildirim aboneliği de silinir (devredilen telefon uyarı almasın). Silinemezse çıkış yapılmaz, kişi görür.
  async function cikisYap() {
    try {
      let uc = window.SB_EXPO_TOKEN ? 'expo:' + window.SB_EXPO_TOKEN : '', sub = null;
      if (!uc && 'serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
        if (sub) uc = sub.endpoint;
      }
      if (uc) {
        const { error } = await S.db.from('push_abone').delete().eq('endpoint', uc);
        if (error) throw new Error(error.message);
      }
      if (sub) await sub.unsubscribe();
    } catch (e) {
      bildir('Bildirimler kapatılamadığı için çıkış yapılmadı, tekrar deneyin: ' + (e && e.message ? e.message : e));
      return;
    }
    await S.db.auth.signOut();
    location.reload();
  }

  // Başvuruya "baktım" tiki: bulutta ortak (herkes görür); ikinci dokunuş geri alır
  async function tikle(b, btn) {
    const no = String(b.no);
    const vardi = S.tikler[no];
    btn.disabled = true;
    if (DEMO) {
      if (vardi) delete S.tikler[no]; else S.tikler[no] = { kim: 'Demo', zaman: new Date().toISOString() };
      ciz();
      return;
    }
    const { error } = vardi
      ? await S.db.from('basvuru_takip').delete().eq('no', no)
      : await S.db.from('basvuru_takip').insert({ no: no, kim: S.ekip.ad });
    if (error) { bildir('Kaydedilemedi: ' + error.message); btn.disabled = false; return; }
    if (!vardi) bildir((b.ad || 'Başvuru') + ' işaretlendi');
    await tikleriYukle();
  }
  async function tikleriYukle() {
    const { data } = await S.db.from('basvuru_takip').select('no,kim,zaman');
    S.tikler = {};
    (data || []).forEach((t) => { S.tikler[t.no] = t; });
    ciz();
  }
  function basvuruDetay(b) {
    let h = '<h3>' + esc(b.ad || 'Başvuru') + '</h3><div class="alt">Başvuru #' + esc(b.no) + ' · ' + esc(b.tarih) + ' · ' + esc(b.durum || '') + '</div>';
    h += bilgi('Telefon', esc(b.telefon));
    h += bilgi('Araç türleri', esc(b.arac));
    h += bilgi('Ehliyet bitiş', esc(b.ehliyet_bitis));
    h += bilgi('SRC belgesi', b.src ? 'var' : 'yok');
    h += bilgi('Psikoteknik', b.psiko ? 'var' : 'yok');
    h += '<div class="ikili" style="margin-top:12px">' +
      (b.telefon ? '<a class="btn mavi" style="text-align:center;text-decoration:none" href="tel:' + esc(String(b.telefon).replace(/[^\d+]/g, '')) + '">' + ik('tel') + 'Ara</a>' : '<span></span>') +
      '<a class="btn" style="text-align:center;text-decoration:none" href="' + ADMIN + 'admin/sofor-basvurulari" target="_blank" rel="noopener">Admin\'de aç</a></div>' +
      '<p class="alt" style="margin-top:10px">Onay ve ret admin panelden yapılır (belgeler orada).</p>';
    pencere(h);
  }

  /* ---------------- şoför atama penceresi ---------------- */
  function ataAc(t, tumu) { S.ata = t; S.secili = null; S.tumu = !!tumu; cizAta(); }
  function cizAta() {
    let p = $('ataPerde');
    if (!p) { p = document.createElement('div'); p.id = 'ataPerde'; p.className = 'perde'; document.body.appendChild(p); }
    const t = S.ata;
    const n = t.nereden || {};
    const sf = (S.durum && S.durum.soforler) || [];
    const liste = sf.filter((s) => S.tumu || s.durum === 'Müsait').map((s) => {
      const k = sayiMi(n.enlem) && sayiMi(s.enlem) ? km(+n.enlem, +n.boylam, +s.enlem, +s.boylam) : null;
      return { s, k };
    }).sort((a, b) => (a.k == null) - (b.k == null) || (a.k || 0) - (b.k || 0));
    let h = '<div class="pencere"><h3>Şoför ata</h3><div class="alt">' + esc(yerYaz(t.nereden)) + ' → ' + esc(yerYaz(t.nereye)) + ' · ' + (t.tip === 'rezervasyon'
      ? 'Rezervasyon #' + esc(t.id) + (t.zaman ? ' · ' + esc(new Date(t.zaman).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', weekday: 'short' }) + ' ' + trSaat(t.zaman)) : '')
      : Math.floor((Date.now() - t.olusma) / 60000) + ' dk bekliyor') + '</div>';
    if (!liste.length) h += '<div class="bos">Müsait şoför yok.</div>';
    liste.forEach((x) => {
      const s = x.s;
      h += '<button class="secim' + (S.secili === String(s.id) ? ' sec' : '') + '" data-sid="' + esc(s.id) + '"><span class="nokta" style="background:' +
        (s.durum === 'Müsait' ? 'var(--yesil)' : s.durum === 'Meşgul' ? 'var(--sari)' : '#555b69') + '"></span><span class="ad">' + esc(s.ad) +
        '<small>' + esc(s.durum || '') + (x.k != null ? ' · ~' + kmYaz(x.k) : '') + (s.konum_ms ? ' · konum ' + once(s.konum_ms) : '') + '</small></span></button>';
    });
    h += '<p style="margin:4px 0 12px"><a href="#" id="tumu" style="color:var(--mavi);font-size:13px">' + (S.tumu ? 'Yalnızca müsaitleri göster' : 'Meşgul / çevrimdışı şoförleri de göster') + '</a></p>' +
      '<div class="ikili"><button class="btn" id="ataVazgec">Vazgeç</button><button class="btn yesil" id="ataOnay"' + (S.secili ? '' : ' disabled') + '>Şoförü ata</button></div>' +
      '<p class="alt" style="margin-top:10px">Atamayı açık olan bilgisayardaki eklenti yapar; birkaç saniye sürer.</p></div>';
    p.innerHTML = h;
    p.onclick = (e) => { if (e.target === p) ataKapat(); };
    p.querySelectorAll('[data-sid]').forEach((b) => { b.onclick = () => { S.secili = b.dataset.sid; cizAta(); }; });
    $('tumu').onclick = (e) => { e.preventDefault(); S.tumu = !S.tumu; cizAta(); };
    $('ataVazgec').onclick = ataKapat;
    $('ataOnay').onclick = () => {
      const s = sf.find((x) => String(x.id) === S.secili);
      if (!s) return;
      komutGonder({ tur: 'ata', ilan_tipi: t.tip, ilan_id: String(t.id), sofor_id: String(s.id) }, $('ataOnay'), s.ad);
      ataKapat();
    };
  }
  function ataKapat() { S.ata = null; const p = $('ataPerde'); if (p) p.remove(); }

  /* ---------------- v3: gerektiğinde yüklenen kütüphaneler (tanıtım turu, PDF) ---------------- */
  const YUKLENEN = {};
  function yukle(dosya) {   // kutuphane/ içinden bir kez yükler; açılışı yavaşlatmaz
    if (!YUKLENEN[dosya]) {
      YUKLENEN[dosya] = new Promise((ok, red) => {
        const css = /\.css$/.test(dosya);
        const el = document.createElement(css ? 'link' : 'script');
        if (css) { el.rel = 'stylesheet'; el.href = 'kutuphane/' + dosya; } else { el.src = 'kutuphane/' + dosya; }
        el.onload = ok;
        el.onerror = () => { delete YUKLENEN[dosya]; red(new Error(dosya + ' yüklenemedi')); };
        document.head.appendChild(el);
      });
    }
    return YUKLENEN[dosya];
  }
  const TUR_ADIM = [
    ['ozet', 'Özet', 'Her şey yolunda mı, tek bakışta. Bekleyen talep, SOS ve senin yapman gerekenler burada.'],
    ['talep', 'Operasyon', 'SOS, harita, atama bekleyen talepler, aktif yolculuklar ve ileri rezervasyonlar. Şoför atamayı buradan yaparsın.'],
    ['destek', 'Destek', 'Cevap bekleyen mesajlar. "Yanıtla" ile buradan cevap yazarsın.'],
    ['sofor', 'Şoförler', 'Şoför kayıtları, eksik belgeler, anlık durum ve yeni başvurular.'],
    ['kayit', 'Kayıtlar', 'Üstteki büyüteç: iş, ilan ve üye ara; şoförlere ya da müşterilere uygulama bildirimi gönder.'],
    ['karne', 'Rapor', 'Günlük ve haftalık rapor, grafikler. Haftalık raporu PDF olarak indirebilirsin.']
  ];
  async function turBaslat() {
    if (S.v2 || S.v2Aciliyor) return;   // tur eski ekranı anlatır
    try {
      await Promise.all([yukle('driver-1.10.2.css'), yukle('driver-1.10.2.iife.js')]);
    } catch (e) { bildir('Tanıtım açılamadı: ' + e.message); return; }
    if (S.v2 || S.v2Aciliyor) return;
    if (!$('tur-stil')) {   // turun görünüşü panelin renk ve yazısına uyar
      const st = document.createElement('style');
      st.id = 'tur-stil';
      st.textContent = '.driver-popover.sb-tur{background:var(--kart);color:var(--yazi);border-radius:18px;padding:16px;font-family:Barlow,system-ui,sans-serif;max-width:300px}' +
        '.sb-tur .driver-popover-title{font:800 19px "Barlow Semi Condensed",Barlow,sans-serif}.sb-tur .driver-popover-description{font-size:15px;line-height:1.45;color:var(--yazi)}' +
        '.sb-tur .driver-popover-progress-text{color:var(--soluk);font-weight:600}.sb-tur .driver-popover-arrow{border-color:var(--kart)}' +
        '.sb-tur .driver-popover-footer button{font:700 15px Barlow,sans-serif;border-radius:12px;padding:8px 14px;text-shadow:none;border:0;background:var(--bg);color:var(--yazi)}' +
        '.sb-tur .driver-popover-footer .driver-popover-next-btn{background:var(--yesil);color:#fff}' +
        '.sb-tur .driver-popover-close-btn{color:var(--soluk)}';
      document.head.appendChild(st);
    }
    S.turAcik = true;
    // Karartmanın ortasında saydam Şoför Bey logosu (iki nokta + kemer + ok, logo yeşili); tıklamaları engellemez
    if (!$('tur-logo')) {
      const lg = document.createElement('div');
      lg.id = 'tur-logo';
      lg.setAttribute('aria-hidden', 'true');
      // üst kısımda: tur balonu ekranın altında çıktığı için logo onunla çakışmasın (uygulamada ekran kısa)
      lg.style.cssText = 'position:fixed;inset:0;display:grid;justify-items:center;align-items:start;padding-top:calc(env(safe-area-inset-top, 0px) + 12vh);pointer-events:none;z-index:10001;opacity:0;transition:opacity .4s ease';
      lg.innerHTML = '<svg viewBox="0 20 240 220" style="width:min(56vmin,380px);height:auto;opacity:.16" fill="#fff">' +
        '<circle cx="94" cy="74" r="17"/><circle cx="146" cy="74" r="17"/>' +
        '<path d="M48 180 A72 72 0 0 1 192 180 L152 180 A32 32 0 0 0 88 180 Z"/>' +
        '<path d="M120 162 L170 222 Q173 230 164 228 L120 215 L76 228 Q67 230 70 222 Z" stroke="#fff" stroke-width="4" stroke-linejoin="round"/></svg>';
      document.body.appendChild(lg);
      requestAnimationFrame(() => { lg.style.opacity = '1'; });
    }
    // Kayıtlar alt menüde değil, üst banttaki büyüteçte (#kayitAc); balonu onun altında açılır
    const sec = (a) => (a[0] === 'kayit' ? '#kayitAc' : '.altmenu [data-sekme="' + a[0] + '"]');
    const adim = TUR_ADIM.filter((a) => document.querySelector(sec(a)))
      .map((a) => ({ element: sec(a), popover: { title: a[1], description: a[2], side: a[0] === 'kayit' ? 'bottom' : 'top', align: a[0] === 'kayit' ? 'end' : 'center' } }));
    adim.push({ popover: { title: 'Son bir şey', description: 'Atama, bildirim ve arama gibi işlemleri Operasyon Merkezi açık olan bilgisayardaki eklenti yapar. O sayfanın bir bilgisayarda hep açık kalması gerekir. Bu turu Özet\'in en altından tekrar açabilirsin.' } });
    const tur = window.driver.js.driver({
      steps: adim, showProgress: true, progressText: '{{current}} / {{total}}', popoverClass: 'sb-tur',
      nextBtnText: 'İleri', prevBtnText: 'Geri', doneBtnText: 'Bitir', allowClose: true, overlayOpacity: 0.6,
      onDestroyed: () => {
        try { localStorage.setItem('sb_tur_gordu', '1'); } catch (x) { /* önemsiz */ }
        const lg = $('tur-logo');
        if (lg) { lg.style.opacity = '0'; setTimeout(() => lg.remove(), 400); }
        S.turAcik = false;
        if (S.turBekleyen) { S.turBekleyen = false; ciz(); }
      }
    });
    tur.drive();
  }
  // Haftalık raporu PDF olarak indirir (Türkçe harfler için pdfmake'in Roboto yazı tipi; ~1,7 MB yalnız ilk basışta yüklenir)
  async function raporPdf(btn) {
    const k = S.karne;
    if (!k) return;
    if (window.ReactNativeWebView) { bildir('PDF indirme uygulamada çalışmıyor; tarayıcıdaki Kokpit\'ten indir.'); return; }
    btn.disabled = true;
    const eski = btn.textContent;
    btn.textContent = 'PDF hazırlanıyor…';
    try {
      await yukle('pdfmake-0.3.13.min.js');
      await yukle('pdfmake-0.3.13-vfs_fonts.js');
      const v = k.veri || {};
      const tarih = String(k.hafta).split('-').reverse().join('.');
      const gunAd = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
      const tablo = (bas, satirlar) => ({ table: { headerRows: 1, widths: ['*', 'auto'], body: [bas.map((x) => ({ text: x, bold: true }))].concat(satirlar.length ? satirlar : [['Kayıt yok', '']]) }, layout: 'lightHorizontalLines', margin: [0, 4, 0, 12] });
      const kisiler = (a) => (a || []).map((x) => [String(x.kim || x.ad || ''), String(x.n)]);
      const resimler = (S.grafikler || []).map((g) => { try { return g.toBase64Image('image/png', 1); } catch (x) { return null; } }).filter(Boolean);
      const dd = {
        info: { title: 'Şoför Bey haftalık rapor ' + tarih },
        defaultStyle: { font: 'Roboto', fontSize: 11 },
        content: [
          { text: 'Şoför Bey · Haftalık rapor', fontSize: 20, bold: true, color: '#0a5a1c' },
          { text: tarih + ' haftası (pazartesi–pazar)', color: '#5a6f60', margin: [0, 2, 0, 14] },
          { columns: [
            { stack: [{ text: String(v.talep || 0), fontSize: 22, bold: true }, { text: 'Talep', color: '#5a6f60' }] },
            { stack: [{ text: v.ort_dk != null ? String(v.ort_dk).replace('.', ',') + ' dk' : '–', fontSize: 22, bold: true }, { text: 'Ortalama atama', color: '#5a6f60' }] },
            { stack: [{ text: String(v.acil || 0), fontSize: 22, bold: true, color: v.acil ? '#e5253b' : '#00b621' }, { text: 'ACİL', color: '#5a6f60' }] }
          ], margin: [0, 0, 0, 14] },
          { text: '5 dakikada atanan: %' + (v.talep ? Math.round((v.hizli / v.talep) * 100) : 0) + ' · en uzun bekleme: ' + (v.en_uzun_dk != null ? v.en_uzun_dk + ' dk' : '–'), margin: [0, 0, 0, 12] },
          { text: 'Günlere göre talep', bold: true },
          tablo(['Gün', 'Talep'], (v.gunler || []).map((n, i) => [gunAd[i] || String(i), String(n)])),
          resimler.length ? { image: resimler[0], width: 480, margin: [0, 0, 0, 12] } : '',
          { text: 'En çok talep gelen yerler', bold: true },
          tablo(['Yer', 'Talep'], kisiler(v.ilceler)),
          { text: 'Ekip: alarm "Gördüm"', bold: true },
          tablo(['Kişi', 'Sayı'], kisiler(v.gordum)),
          { text: 'Ekip: panelden şoför atama', bold: true },
          tablo(['Kişi', 'Sayı'], kisiler(v.panel_atama)),
          { text: 'Oluşturma: ' + new Date().toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' }) + ' · Kokpit', fontSize: 9, color: '#5a6f60', margin: [0, 10, 0, 0] }
        ]
      };
      await pdfMake.createPdf(dd).download('sofor-bey-rapor-' + k.hafta + '.pdf');
    } catch (e) {
      bildir('PDF hazırlanamadı: ' + e.message);
    }
    btn.disabled = false;
    btn.textContent = eski;
  }

  /* ---------------- Sosyal (2026-12-13): paylaşım takvimi (sosyal_kuyruk). Post Onayı'nın yerine geçti. ----------------
     Kayıtlar gibi bir kez kurulur, her çizimde yerine taşınır; yazılan metin kaybolmasın diye yalnız kendi içini yeniden çizer. */
  const SO = { el: null, satirlar: [], ay: null, secili: null, duzenle: null, durum: '', bekleyen: false };
  const SO_AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const SO_TUR = { tek: 'Tek görsel', kaydirmali: 'Kaydırmalı', reels: 'Reels' };
  const SO_DURUM = { bekliyor: 'Sırada', gonderiliyor: 'Gönderiliyor', paylasildi: 'Paylaşıldı', atlandi: 'Atlandı', hata: 'Hata' };
  const soBugun = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });   // YYYY-MM-DD, TR günü
  const soGunEkle = (g, n) => { const d = new Date(g + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const SO_BLOB = {};   // yalnız demo: yüklenmeden gösterilen dosyalar
  const soUrl = (yol) => (DEMO ? SO_BLOB[yol] || yol : S.db.storage.from('sosyal').getPublicUrl(yol).data.publicUrl);
  const soKapak = (s) => (s.tur === 'reels' ? (s.dosyalar[1] ? soUrl(s.dosyalar[1]) : '') : soUrl(s.dosyalar[0]));
  const soYaziyor = () => !!(SO.el && document.activeElement && /^(TEXTAREA|INPUT)$/.test(document.activeElement.tagName) && SO.el.contains(document.activeElement));
  const soGenis = () => matchMedia('(min-width:900px)').matches;
  // Özel gün postu adında bu sözcük geçiyorsa o güne konur. shortcut: dini/oynak günler yalnız 2027 için yazıldı (Diyanet 2027 takvimi); her yıl yenisini ekle.
  const SO_OZEL = [
    ['yilbasi', '12-31'], ['18mart', '03-18'], ['23nisan', '04-23'], ['19mayis', '05-19'], ['15temmuz', '07-15'], ['30agustos', '08-30'], ['29ekim', '10-29'],
    ['sevgililer', '02-14'], ['8mart', '03-08'], ['ogretmenler', '11-24'],   // '8mart' '18mart'tan sonra: find ilk eşleşeni alır
    ['ramazan', '2027-03-09'], ['kurban', '2027-05-16'], ['kandil', '2027-01-04'], ['anneler', '2027-05-09'], ['babalar', '2027-06-20']
  ];
  function soOzelGun(ad, yarin) {
    const k = SO_OZEL.find((x) => ad.toLowerCase().includes(x[0]));
    if (!k) return null;
    if (k[1].length === 10) return k[1] >= yarin ? k[1] : null;   // geçmişte kalan oynak gün: sıradan post gibi dağıtılır
    const y = +yarin.slice(0, 4), g = y + '-' + k[1];
    return g >= yarin ? g : (y + 1) + '-' + k[1];
  }
  const soSlug = (ad) => ad.toLowerCase().replace(/\.[^.]+$/, '').replace(/[çğıöşü]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' }[c])).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  /* ---------------- Ofis (yapay zekâ ekibi, 2026-12-13) ----------------
     Görev: ofis_gorev tablosu; PC'deki F:\SoforBey-Ofis\sunucu.js alır ve çalıştırır. Ekip/canlılık: ofis_durum (tek satır). */
  const OF = { el: null, gorevler: [], d: null, g: 0, acik: {}, durum: '' };
  const OF_DURUM = { bosta: ['Boşta', 'r-gri'], calisiyor: ['Çalışıyor', 'r-uyari'], hata: ['Hata', 'r-acil'], bekliyor: ['Sırada', 'r-gri'], bitti: ['Bitti', 'r-ok'], iptal: ['İptal', 'r-gri'] };
  async function ofYukle() {
    if (DEMO) { if (!OF.d) ofDemo(); }
    else if (S.db) {
      const [d, g] = await Promise.all([
        S.db.from('ofis_durum').select('veri,guncelleme').eq('id', 1).maybeSingle(),
        S.db.from('ofis_gorev').select('id,metin,kime,durum,calisan,rapor,token,sure,veren,eklenme,bitis').order('id', { ascending: false }).limit(25)
      ]);
      if (d.error || g.error) OF.durum = 'Ofis okunamadı (bulut tablosu kurulmamış olabilir).';
      else { OF.d = d.data && d.data.veri; OF.g = d.data ? Date.parse(d.data.guncelleme) : 0; OF.gorevler = g.data; OF.durum = ''; }
    }
    if (OF.el) ofCiz();
  }
  function ofDemo() {
    const n = Date.now();
    OF.g = n - 5000;
    const c = (id, ad, oda, gorev, durum) => ({ id, ad, oda, gorev, durum: durum || 'bosta' });
    OF.d = { odalar: [{ id: 'yonetim', ad: 'Yönetim' }, { id: 'operasyon', ad: 'Operasyon' }, { id: 'produksiyon', ad: 'Prodüksiyon Stüdyosu' }, { id: 'sosyal', ad: 'Sosyal Medya' }, { id: 'olcum', ad: 'Ölçüm' }],
      calisanlar: [c('genel-mudur', 'Genel Müdür', 'yonetim', 'İşi okur, doğru çalışana verir'), c('eklenti', 'Eklenti Geliştirici', 'operasyon', 'Alarm eklentisini inceler'),
        c('kokpit', 'Kokpit Sorumlusu', 'operasyon', 'Kokpit ve Android'), c('gorsel', 'Görsel Tarifçi', 'produksiyon', 'Higgsfield tarifleri'),
        c('video', 'Video Editör', 'produksiyon', 'Reklam videosu kurgu planı', 'calisiyor'), c('kalite', 'Kalite Kontrol', 'produksiyon', 'Görsel ve video denetimi'),
        c('icerik', 'İçerikçi', 'sosyal', 'Post metni, Reels kancası'), c('analist', 'Reklam Analisti', 'olcum', 'Sonuçları okur, özet çıkarır')] };
    OF.gorevler = [{ id: 2, metin: 'Yılbaşı gecesi için Reels senaryosu hazırla', durum: 'calisiyor', calisan: 'video', eklenme: new Date(n - 120000).toISOString() },
      { id: 1, metin: 'Bu haftanın 3 post metnini yaz', durum: 'bitti', calisan: 'icerik', token: 41200, sure: 74, rapor: '1) 3 post metni yazdım.\n2) F:\\SoforBey-Ofis\\calisanlar\\icerik\\icerik-2026-12-13-hafta.md\n3) Onay bekleyen yok.', eklenme: new Date(n - 3600000).toISOString() }];
  }
  const ofYaziyor = () => !!(OF.el && document.activeElement && /^(TEXTAREA|INPUT|SELECT)$/.test(document.activeElement.tagName) && OF.el.contains(document.activeElement));
  const ofAd = (id) => { const c = OF.d && (OF.d.calisanlar || []).find((x) => x.id === id); return c ? c.ad : (id || ''); };
  const ofHarf = (ad) => ad.split(/\s+/).map((k) => k[0]).join('').slice(0, 2).toLocaleUpperCase('tr');
  function ofKur() {
    if (OF.el) return;
    OF.el = document.createElement('div');
    const yon = S.ekip && (S.ekip.rol === 'yonetici');
    OF.el.innerHTML = '<div class="kart"><h3 style="margin:0 0 4px">Ofis</h3><div id="ofPc" class="kucuk"></div></div>' +
      '<div class="of3b" id="of3b"><div class="kucuk of3b-yuk">Ofis hazırlanıyor…</div></div>' +
      (yon ? '<div class="kart"><textarea id="ofMetin" rows="3" maxlength="2000" placeholder="Ekibe bir görev ver… örn. &quot;Bu hafta için 3 post metni yaz&quot;"></textarea>' +
        '<div style="display:flex;gap:8px;margin-top:8px"><select id="ofKime" style="flex:1;min-width:0;padding:10px;border-radius:10px;border:1px solid var(--cizgi);background:var(--kart);color:var(--yazi);font:inherit"></select>' +
        '<button class="btn" id="ofVer" style="flex:none;width:auto;padding:0 18px">Görevi ver</button></div><div id="ofMesaj" class="kucuk" style="margin-top:6px"></div></div>' : '') +
      '<div id="ofEkip"></div><div class="kart"><h3 style="margin:0 0 6px">Görevler</h3><div id="ofListe"></div></div>';
    OF.el.addEventListener('focusout', () => setTimeout(() => { if (OF.bekleyen && !ofYaziyor()) { OF.bekleyen = false; ciz(); } }, 0));
    OF.el.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-ofac],[data-ofiptal],#ofVer'); if (!b) return;
      if (b.dataset.ofac) { OF.acik[b.dataset.ofac] = !OF.acik[b.dataset.ofac]; ofCiz(); }
      else if (b.dataset.ofiptal) {
        if (!confirm('Bu görev iptal edilsin mi?')) return;
        if (DEMO) { OF.gorevler.find((x) => x.id === +b.dataset.ofiptal).durum = 'iptal'; ofCiz(); return; }
        const r = await S.db.from('ofis_gorev').update({ durum: 'iptal' }).eq('id', +b.dataset.ofiptal);
        if (r.error) alert('İptal edilemedi: ' + r.error.message); ofYukle();
      } else {
        const m = $('ofMetin').value.trim(), kime = $('ofKime').value || null;
        if (m.length < 2) { $('ofMesaj').textContent = 'Önce görevi yaz.'; return; }
        b.disabled = true;
        if (DEMO) {
          // Demo: görevi alan çalışan müdüre gidip kâğıdı alır, 30 sn çalışır
          const ci = OF.d.calisanlar.find((x) => x.id === (kime || 'icerik')) || {};
          const g = { id: Date.now(), metin: m, kime, calisan: ci.id, durum: 'calisiyor', eklenme: new Date().toISOString() };
          OF.gorevler.unshift(g); ci.durum = 'calisiyor';
          setTimeout(() => { ci.durum = 'bosta'; g.durum = 'bitti'; g.rapor = 'Demo: görev tamamlandı.'; ofCiz(); }, 30000);
        }
        else {
          const r = await S.db.from('ofis_gorev').insert({ metin: m, kime });
          if (r.error) { $('ofMesaj').textContent = 'Gönderilemedi: ' + r.error.message; b.disabled = false; return; }
        }
        $('ofMetin').value = ''; b.disabled = false;
        $('ofMesaj').textContent = Date.now() - OF.g < 90000 ? 'Görev verildi. Rapor gelince burada ve Telegram\'da görünür.' : 'Görev sıraya alındı. Bilgisayar açılınca yapılacak.';
        ofYukle();
      }
    });
    ofYukle();
  }
  function ofCiz() {
    if (!OF.el) return;
    const d = OF.d || { odalar: [], calisanlar: [] }, canli = Date.now() - OF.g < 90000;
    OF.el.querySelector('#ofPc').innerHTML = OF.durum ? esc(OF.durum) : '<span class="rozet ' + (canli ? 'r-ok' : 'r-gri') + '">' + (canli ? 'Bilgisayar açık' : 'Bilgisayar kapalı') + '</span> ' +
      (canli ? 'Görevler hemen yapılır.' : 'Görevler sırada bekler, bilgisayar açılınca yapılır.') + (OF.g ? ' · Son sinyal ' + new Date(OF.g).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : '');
    // 3B görünüm: bilgisayar kapalıysa herkes boşta görünür
    const v3 = { odalar: d.odalar || [], calisanlar: (d.calisanlar || []).map((c) => Object.assign({}, c, { durum: canli ? c.durum : 'bosta' })) };
    if (OF.o3) OF.o3.guncelle(v3);
    else if (v3.calisanlar.length && !OF.o3yuk && window.WebGLRenderingContext) {
      OF.o3yuk = true;
      import('./ofis3b.js?v=15').then((m) => {
        const kap = OF.el.querySelector('#of3b'); kap.innerHTML = '';
        // Tam ekran: CSS ile (iPhone'da Fullscreen API yok); kişi seçilince görev kutusuna dönmek için kapanır
        const tb = document.createElement('button'); tb.type = 'button'; tb.className = 'of3b-tb';
        const tam = (ac) => { kap.classList.toggle('of3b-tam', ac); document.body.style.overflow = ac ? 'hidden' : ''; tb.textContent = ac ? '✕ Kapat' : '⛶ Tam ekran'; };
        tb.onclick = () => tam(!kap.classList.contains('of3b-tam'));
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && kap.classList.contains('of3b-tam')) tam(false); });
        OF.o3 = m.kur(kap, v3, (id) => {
          const s = OF.el.querySelector('#ofKime');
          if (s && id !== 'genel-mudur') { tam(false); s.value = id; OF.el.querySelector('#ofMetin').focus(); }
          else bildir(ofAd(id));
        });
        tam(false); kap.appendChild(tb);
      }).catch((e) => { console.warn('3B ofis açılmadı', e); OF.el.querySelector('#of3b').remove(); });   // 3B açılmazsa liste yeter
    }
    const sec = OF.el.querySelector('#ofKime');
    if (sec && sec.options.length !== (d.calisanlar || []).length) {
      const v = sec.value;
      sec.innerHTML = '<option value="">Genel müdür karar versin</option>' + (d.calisanlar || []).filter((c) => c.id !== 'genel-mudur').map((c) => '<option value="' + esc(c.id) + '">' + esc(c.ad) + '</option>').join('');
      sec.value = v;
    }
    OF.el.querySelector('#ofEkip').innerHTML = (d.odalar || []).map((o) => {
      const cs = (d.calisanlar || []).filter((c) => c.oda === o.id);
      return cs.length ? '<div class="kart"><div class="kucuk" style="font-weight:800;letter-spacing:.06em;text-transform:uppercase;margin-bottom:6px">' + esc(o.ad) + '</div>' +
        cs.map((c) => { const s = OF_DURUM[canli ? c.durum : 'bosta'] || OF_DURUM.bosta;
          return '<div class="satir"><span class="ky-tur">' + esc(ofHarf(c.ad)) + '</span><div class="ad">' + esc(c.ad) + '<small>' + esc(c.gorev || '') + '</small></div><span class="rozet ' + s[1] + '">' + s[0] + '</span></div>'; }).join('') + '</div>' : '';
    }).join('');
    OF.el.querySelector('#ofListe').innerHTML = OF.gorevler.length ? OF.gorevler.map((g) => {
      const s = OF_DURUM[g.durum] || OF_DURUM.bekliyor, ac = OF.acik[g.id];
      const alt = [g.calisan ? ofAd(g.calisan) : g.kime ? ofAd(g.kime) : 'Genel müdür', new Date(g.eklenme).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), g.sure ? Math.round(g.sure / 60) + ' dk' : '', g.token ? Math.round(g.token / 1000) + 'k token' : ''].filter(Boolean).join(' · ');
      return '<div style="border-top:1px solid var(--cizgi);padding:8px 0"><button class="satir yap" data-ofac="' + g.id + '" style="width:100%"><div class="ad">' + esc(g.metin.length > 120 && !ac ? g.metin.slice(0, 120) + '…' : g.metin) + '<small>' + esc(alt) + '</small></div><span class="rozet ' + s[1] + '">' + s[0] + '</span></button>' +
        (ac && g.rapor ? '<div style="white-space:pre-wrap;font-size:14px;background:var(--bg);border-radius:10px;padding:10px;margin-top:6px">' + esc(g.rapor) + '</div>' : '') +
        (g.durum === 'bekliyor' && S.ekip && S.ekip.rol === 'yonetici' ? '<button class="btn beyaz" data-ofiptal="' + g.id + '" style="margin-top:6px">İptal</button>' : '') + '</div>';
    }).join('') : '<div class="kucuk">Henüz görev yok.</div>';
  }

  async function soYukle() {
    if (DEMO) { if (!SO.satirlar.length) SO.satirlar = soDemo(); }
    else if (S.db) {
      const r = await S.db.from('sosyal_kuyruk').select('id,tarih,saat,tur,dosyalar,metin,durum,hata,erisim,paylasma,hikaye').order('tarih').order('saat');
      if (r.error) SO.durum = 'Takvim okunamadı. Sayfayı yenile.'; else SO.satirlar = r.data;
    }
    if (SO.el) { if (soYaziyor()) SO.bekleyen = true; else soCiz(); }   // yazılırken arka plan yenilemesi bekler
    if (S.sekme !== 'sosyal') ciz();   // alt menüdeki hata işareti güncellensin
  }
  function soDemo() {
    const b = soBugun(), s = (n, tur, durum, metin) => ({ id: 'd' + n, tarih: soGunEkle(b, n), saat: '20:00:00', tur, dosyalar: ['kokpit-logo.png'], metin, durum, hata: durum === 'hata' ? 'Instagram görseli alamadı' : null, erisim: durum === 'paylasildi' ? { begeni: 47, yorum: 6, gonderim: 12, goruntulenme: 812, yeni_yorum: 2 } : null });
    return [s(-3, 'tek', 'paylasildi', 'Örnek paylaşılmış post'), s(-1, 'tek', 'hata', ''), s(0, 'tek', 'bekliyor', 'Bu akşam 20:00'), s(1, 'reels', 'bekliyor', 'Reels örneği'), s(2, 'kaydirmali', 'atlandi', ''), s(4, 'tek', 'bekliyor', '')];
  }
  async function soGuncelle(id, degisim, mesaj) {
    if (DEMO) { Object.assign(SO.satirlar.find((x) => x.id === id), degisim); SO.durum = mesaj; return soCiz(); }
    const r = await S.db.from('sosyal_kuyruk').update(degisim).eq('id', id).select('id');
    SO.durum = r.error ? 'Kaydedilemedi: ' + r.error.message : !r.data.length ? 'Kaydedilemedi: bu post artık değiştirilemiyor (paylaşılmış olabilir).' : mesaj;
    await soYukle(); soCiz();
  }
  // Beğenilmeyen post atlanır, günlük zincirin sonundaki sıradan post o güne gelir (gün boş kalmaz).
  // Özel gün postları (bayram, kandil, anneler...) kendi günlerinden oynatılmaz. shortcut: özel gün adla anlaşılır (SO_OZEL + b-serisi + 'bayram'); ad kuralı değişirse buraya ekle.
  const SO_OZEL_AD = new RegExp('postlar/b\\d|bayram|' + SO_OZEL.map((x) => x[0]).join('|'));
  async function soSondaki(s) {
    const gunluk = SO.satirlar.filter((x) => x.durum !== 'atlandi' && x.tur !== 'reels');
    const dolu = new Set(gunluk.map((x) => x.tarih));
    let son = s.tarih; while (dolu.has(soGunEkle(son, 2))) son = soGunEkle(son, 2);   // 2 günde bir dizinin son günü
    const yeni = gunluk.filter((x) => x.id !== s.id && x.durum === 'bekliyor' && x.tarih > s.tarih && x.tarih <= son && !SO_OZEL_AD.test(x.dosyalar[0]))
      .sort((a, b) => b.tarih.localeCompare(a.tarih))[0];
    if (!yeni) { SO.durum = 'Yerine koyacak post bulunamadı. "Bu günü atla" ile boş bırakabilirsin.'; return soCiz(); }
    const ad = (x) => '“' + x.dosyalar[0].replace(/^postlar\//, '').replace(/\.\w+$/, '') + '”', eski = yeni.tarih;
    if (DEMO) { s.durum = 'atlandi'; yeni.tarih = s.tarih; }
    else {
      const a = await S.db.from('sosyal_kuyruk').update({ durum: 'atlandi' }).eq('id', s.id).select('id');
      if (a.error || !a.data.length) { SO.durum = 'Değiştirilemedi: ' + (a.error ? a.error.message : 'post paylaşılmış olabilir.'); return soYukle(); }
      const b = await S.db.from('sosyal_kuyruk').update({ tarih: s.tarih }).eq('id', yeni.id).select('id');
      if (b.error || !b.data.length) { await S.db.from('sosyal_kuyruk').update({ durum: 'bekliyor' }).eq('id', s.id); SO.durum = 'Değiştirilemedi, post yerinde bırakıldı.'; return soYukle(); }
    }
    SO.durum = ad(s) + ' atlandı, yerine ' + ad(yeni) + ' geldi (' + eski.split('-').reverse().join('.') + ' gününden).';
    if (DEMO) return soCiz();
    await soYukle(); soCiz();
  }
  // Sıradaki postları yarından itibaren 2 günde bire dizer; özel gün postları ve Reels yerinde kalır, sıra korunur
  async function soSeyrelt() {
    if (!confirm('Sıradaki postlar 2 günde bir olacak şekilde yeniden dizilsin mi?\n\nÖzel gün postları ve Reels yerinde kalır, Reels günü ayrıca post olmaz, sıra değişmez.')) return;
    const bugun = soBugun(), yarin = soGunEkle(bugun, 1);
    const post = SO.satirlar.filter((x) => x.tur !== 'reels' && x.durum === 'bekliyor' && x.tarih >= yarin);
    // Reels günü o günün paylaşımıdır (kullanıcı kararı 2026-12-15): özel gün gibi sabit, yanına görsel post gelmez
    const ozelMi = (x) => SO_OZEL_AD.test(x.dosyalar[0]);
    const ozel = new Set(post.filter(ozelMi).concat(SO.satirlar.filter((x) => x.tur === 'reels' && x.durum !== 'atlandi' && x.tarih >= yarin)).map((x) => x.tarih));
    let gun = SO.satirlar.some((x) => x.durum !== 'atlandi' && x.tarih === bugun) ? soGunEkle(yarin, 1) : yarin;
    const plan = [];
    for (const s of post.filter((x) => !ozelMi(x)).sort((a, b) => a.tarih.localeCompare(b.tarih))) {
      while (ozel.has(gun) || ozel.has(soGunEkle(gun, -1)) || ozel.has(soGunEkle(gun, 1))) gun = soGunEkle(gun, 1);
      if (s.tarih !== gun) plan.push([s, gun]);
      gun = soGunEkle(gun, 2);
    }
    let ok = 0;
    for (const [s, g] of plan) {
      if (ok % 10 === 0) { SO.durum = 'Diziliyor: ' + ok + '/' + plan.length; soCiz(); }
      if (DEMO) { s.tarih = g; ok++; continue; }
      const r = await S.db.from('sosyal_kuyruk').update({ tarih: g }).eq('id', s.id).eq('durum', 'bekliyor').select('id');
      if (!r.error && r.data.length) ok++;
    }
    SO.durum = (plan.length ? ok + ' post yeniden dizildi' + (ok < plan.length ? ', ' + (plan.length - ok) + ' taşınamadı' : '') : 'Zaten 2 günde bir') + '. Son post: ' + soGunEkle(gun, -2).split('-').reverse().join('.') + '.';
    if (!DEMO) await soYukle();
    soCiz();
  }
  // Instagram yalnız JPEG kabul eder, en geniş 1440 px
  async function soJpeg(d) {
    const r = await createImageBitmap(d), o = Math.min(1, 1440 / r.width);
    const c = document.createElement('canvas'); c.width = Math.round(r.width * o); c.height = Math.round(r.height * o);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(r, 0, 0, c.width, c.height);
    return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.9));
  }
  // Seçilen dosyalar kuyruğa: özel gün postu kendi gününe, diğerleri yarından itibaren boş günlere (seri harfleri sırayla karışık).
  // Daha önce eklenen dosya (aynı ad) atlanır; klasör her seferinde baştan seçilebilir.
  // Klasörde metinler.json varsa: { "dosya-adi": "metin", "_tarih": {ad: gün}, "_kaydirmali": [[ad, ad...]], "_atla": [ad] }.
  // Metni boş kalmış eski postların metni de buradan doldurulur.
  async function soEkle(dosyalar, kaydirmali) {
    const taban = (ad) => ad.replace(/\.[^.]+$/, '');
    let M = {};
    const mj = dosyalar.find((f) => f.name === 'metinler.json');
    if (mj) { try { M = JSON.parse(await mj.text()); } catch (e) { SO.durum = 'metinler.json okunamadı: ' + e.message; return soCiz(); } }
    const atla = new Set(M._atla || []), sabit = M._tarih || {}, metin = (ad) => (typeof M[ad] === 'string' ? M[ad] : '');
    const yolu = (f) => 'postlar/' + soSlug(f.name) + (/\.(mp4|mov)$/i.test(f.name) ? '.' + f.name.split('.').pop().toLowerCase() : '.jpg');
    let hepsi = dosyalar.filter((f) => !f.name.startsWith('.') && (f.webkitRelativePath || '').split('/').length <= 2 && /\.(png|jpe?g|webp|mp4|mov)$/i.test(f.name) && !atla.has(taban(f.name)))
      .map((f) => ({ f, ad: taban(f.name), vid: /\.(mp4|mov)$/i.test(f.name), yol: yolu(f) }));
    // "<ad>-kapak.png" aynı adlı videonun Reels kapağıdır, ayrı post olmaz
    const kapaklar = new Map();
    hepsi = hepsi.filter((x) => { const m = x.ad.match(/^(.*)-kapak$/); if (m && !x.vid && hepsi.some((v) => v.vid && v.ad === m[1])) { kapaklar.set(m[1], x); return false; } return true; });
    // Metni boş eski postlar
    let doldu = 0;
    for (const s of SO.satirlar.filter((x) => !x.metin && ['bekliyor', 'atlandi', 'hata'].includes(x.durum))) {
      const x = hepsi.find((h) => h.yol === s.dosyalar[0]); if (!x || !metin(x.ad)) continue;
      if (DEMO) s.metin = metin(x.ad); else if ((await S.db.from('sosyal_kuyruk').update({ metin: metin(x.ad) }).eq('id', s.id).select('id')).data?.length) doldu++;
      if (DEMO) doldu++;
    }
    const var_ = new Set(SO.satirlar.flatMap((x) => x.dosyalar));
    const uygun = hepsi.filter((x) => !var_.has(x.yol)).sort((a, b) => a.f.name.localeCompare(b.f.name, 'tr', { numeric: true }));
    if (!uygun.length) { SO.durum = doldu ? doldu + ' postun metni dolduruldu. Yeni dosya yok.' : 'Yeni dosya yok, hepsi zaten takvimde.'; return soYukle(); }
    // Başlangıç: yarın ya da metinler.json'daki _baslangic (hangisi sonraysa). 2 günde 1 post; Reels ayrı: haftada 3 (Pzt/Çar/Cum 12:30).
    const yarin = [soGunEkle(soBugun(), 1), M._baslangic || ''].sort().pop();
    const gunler = (reels) => new Set(SO.satirlar.filter((x) => x.durum !== 'atlandi' && (x.tur === 'reels') === reels).map((x) => x.tarih));
    const dolu = gunler(false), doluR = gunler(true);
    const reelsGunu = (g) => [1, 3, 5].includes(new Date(g + 'T12:00:00Z').getUTCDay());
    // Gönderiler: elle kaydırmalı seçilince hepsi tek post; metinler.json'daki kaydırmalı gruplar tek post; kalanlar dosya başına bir post
    let gon;
    if (kaydirmali) gon = [{ ad: uygun[0].ad, parca: uygun, tur: 'kaydirmali' }];
    else {
      const kullanildi = new Set();
      gon = (M._kaydirmali || []).map((grup) => uygun.filter((x) => grup.includes(x.ad))).filter((p) => p.length > 1)
        .map((p) => { p.forEach((x) => kullanildi.add(x)); return { ad: p[0].ad, parca: p, tur: 'kaydirmali' }; });
      gon = gon.concat(uygun.filter((x) => !kullanildi.has(x)).map((x) => ({ ad: x.ad, parca: [x], tur: x.vid ? 'reels' : 'tek' })));
    }
    gon.forEach((g) => { const t = sabit[g.ad] >= yarin ? sabit[g.ad] : soOzelGun(g.ad, yarin); if (t) { g.tarih = t; (g.tur === 'reels' ? doluR : dolu).add(t); } });
    const seri = {}; gon.filter((g) => !g.tarih).forEach((g) => { const k = (g.ad.match(/^[A-Za-z]*/) || [''])[0].toUpperCase(); (seri[k] = seri[k] || []).push(g); });
    // metinler.json'daki _sira: elle seçilmiş sıra önce; listede olmayanlar ardından seri harfleri karışık
    const sira = M._sira || [], sirali = gon.filter((g) => !g.tarih && sira.includes(g.ad)).sort((x, y) => sira.indexOf(x.ad) - sira.indexOf(y.ad));
    Object.keys(seri).forEach((k) => { seri[k] = seri[k].filter((g) => !sira.includes(g.ad)); });
    const kuyruk = sirali, gruplar = Object.values(seri);
    while (gruplar.some((q) => q.length)) gruplar.forEach((q) => { if (q.length) kuyruk.push(q.shift()); });
    // 2026-12-15 kullanıcı kararı: post 2 günde bir (önceki ya da sonraki gün doluysa ilerle)
    let gun = yarin;
    kuyruk.filter((g) => g.tur !== 'reels').forEach((g) => { while (dolu.has(gun) || dolu.has(soGunEkle(gun, -1)) || dolu.has(soGunEkle(gun, 1))) gun = soGunEkle(gun, 1); g.tarih = gun; dolu.add(gun); gun = soGunEkle(gun, 2); });
    gun = yarin;
    kuyruk.filter((g) => g.tur === 'reels').forEach((g) => { while (doluR.has(gun) || !reelsGunu(gun)) gun = soGunEkle(gun, 1); g.tarih = gun; doluR.add(gun); });
    let ok = 0;
    for (const g of gon) {
      SO.durum = 'Yükleniyor: ' + g.ad + ' (' + (ok + 1) + '/' + gon.length + ')'; soCiz();
      const yollar = [];
      for (const x of g.parca) {
        if (x.vid && x.f.size > 50 * 1048576) { SO.durum = x.f.name + ' çok büyük (en fazla 50 MB).'; break; }
        if (DEMO) { SO_BLOB[x.yol] = URL.createObjectURL(x.f); yollar.push(x.yol); continue; }
        let veri; try { veri = x.vid ? x.f : await soJpeg(x.f); } catch (e) { veri = null; }
        if (!veri) { SO.durum = x.f.name + ' okunamadı.'; break; }
        const y = await S.db.storage.from('sosyal').upload(x.yol, veri, { contentType: x.vid ? (x.f.type || 'video/mp4') : 'image/jpeg' });
        // Üstüne yazma (upsert) güvenlik kuralına takılır; yarım kalmış önceki denemeden kalan dosya zaten varsa onu kullan
        if (y.error && !/exists|duplicate/i.test(y.error.message)) { SO.durum = x.f.name + ' yüklenemedi: ' + y.error.message; break; }
        yollar.push(x.yol);
      }
      if (yollar.length !== g.parca.length) { soCiz(); continue; }
      const kp = g.tur === 'reels' && kapaklar.get(g.ad);
      if (kp) {   // kapak yüklenemezse Reels kapaksız gider
        if (DEMO) { SO_BLOB[kp.yol] = URL.createObjectURL(kp.f); yollar.push(kp.yol); }
        else { try { const y = await S.db.storage.from('sosyal').upload(kp.yol, await soJpeg(kp.f), { contentType: 'image/jpeg' }); if (!y.error || /exists|duplicate/i.test(y.error.message)) yollar.push(kp.yol); } catch (e) { /* kapaksız devam */ } }
      }
      const satir = { tarih: g.tarih, saat: g.tur === 'reels' ? '12:30' : '20:00', tur: g.tur, dosyalar: yollar, metin: metin(g.ad).slice(0, 2200) };
      if (DEMO) SO.satirlar.push({ ...satir, id: 'y' + Math.random(), durum: 'bekliyor' });
      else { const k = await S.db.from('sosyal_kuyruk').insert(satir); if (k.error) { SO.durum = g.ad + ' takvime eklenemedi: ' + k.error.message; soCiz(); continue; } }
      ok++;
    }
    const bos = gon.filter((g) => !metin(g.ad)).length;
    if (ok) SO.durum = ok + ' post takvime eklendi' + (doldu ? ', ' + doldu + ' postun metni dolduruldu' : '') + '. Son gün: ' + gon.map((g) => g.tarih).sort().pop().split('-').reverse().join('.') + '.' + (bos ? ' ' + bos + ' postun metni yok, yazmayı unutma.' : '');
    soYukle();
  }
  function soKur() {
    if (SO.el) return;
    SO.el = document.createElement('div');
    SO.tk = document.createElement('div');
    if (!SO.ay) SO.ay = soBugun().slice(0, 7);
    if (DEMO && !SO.satirlar.length) SO.satirlar = soDemo();
    if (DEMO) vdYukle();
    SO.el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (soYaziyor()) document.activeElement.blur();   // düğmeye basınca yazma biter, yoksa yeniden çizim bekler
      const s = SO.satirlar.find((x) => x.id === b.dataset.id);
      if (b.dataset.vd) vdBas(b);
      else if (b.dataset.hesap || b.dataset.hesapcik || b.dataset.bolum || b.dataset.gonderi) soGez(b.dataset);
      else if (b.dataset.kare) bildir(b.dataset.kare);
      else if (b.dataset.st) { const i = SO_TAKIP[+b.dataset.st]; tikle({ no: soTakipNo(i), ad: i[2] }, b); }
      else if (b.dataset.ay) { const [y, m] = SO.ay.split('-').map(Number), d = new Date(Date.UTC(y, m - 1 + +b.dataset.ay, 1)); SO.ay = d.toISOString().slice(0, 7); soCiz(); }
      else if (b.dataset.gun) { SO.secili = b.dataset.gun; SO.duzenle = null; SO.durum = ''; soCiz(); if (!soGenis()) window.scrollTo(0, 0); }
      else if (b.dataset.geri) { SO.secili = null; soCiz(); }
      else if (b.dataset.duzenle && s) { SO.duzenle = s.id; soCiz(); const t = SO.el.querySelector('textarea'); if (t) t.focus(); }
      else if (b.dataset.vazgec) { SO.duzenle = null; soCiz(); }
      else if (b.dataset.kaydet && s) { const v = SO.el.querySelector('textarea').value.slice(0, 2200); SO.duzenle = null; soGuncelle(s.id, { metin: v }, 'Metin kaydedildi.'); }
      else if (b.dataset.tasi && s) {
        const g = SO.el.querySelector('[data-tarih="' + s.id + '"]').value;
        if (!g || g < soBugun()) { SO.durum = 'Bugün ya da sonrası bir gün seç.'; return soCiz(); }
        SO.secili = g; SO.ay = g.slice(0, 7); soGuncelle(s.id, { tarih: g }, 'Post ' + g.split('-').reverse().join('.') + ' gününe taşındı.');
      }
      else if (b.dataset.sondaki && s) soSondaki(s);
      else if (b.dataset.paylas && s) soPaylas(s, b.dataset.paylas);
      else if (b.dataset.indir && s) soIndir(s, b);
      else if (b.dataset.seyrelt) soSeyrelt();
      else if (b.dataset.kopyala && s) navigator.clipboard.writeText(s.metin).then(() => bildir('Metin kopyalandı. Instagram\'da açıklama kısmına yapıştır.'), () => prompt('Metni seçip kopyala:', s.metin));
      else if (b.dataset.yeni && s) soGuncelle(s.id, { durum: b.dataset.yeni }, b.dataset.yeni === 'atlandi' ? 'Bu gün atlandı, post paylaşılmayacak.' : 'Post yeniden sıraya alındı.');
    });
    SO.el.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('label[role=button]')) { e.preventDefault(); e.target.click(); } });
    SO.el.addEventListener('change', (e) => {
      if (e.target.dataset.vdyuk) return vdSec(e.target);
      const f = [...(e.target.files || [])]; if (!f.length) return;
      const kay = e.target.id === 'soDosya' && f.filter((x) => !/\.(mp4|mov)$/i.test(x.name)).length > 1 &&
        confirm(f.length + ' görsel seçtin. Hepsi TEK bir kaydırmalı post olsun mu?\n\nTamam: tek kaydırmalı post\nİptal: her biri ayrı gün');
      soEkle(f, kay); e.target.value = '';
    });
    SO.el.addEventListener('focusout', () => setTimeout(() => { if (SO.bekleyen && !soYaziyor()) { SO.bekleyen = false; ciz(); } }, 0));
    matchMedia('(min-width:900px)').addEventListener('change', () => soCiz());
    soCiz();
  }
  function soTakvim() {
    const [y, m] = SO.ay.split('-').map(Number), bugun = soBugun();
    const ilk = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, gunSay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    let h = '<div class="so-ayust"><button class="so-ok" data-ay="-1" aria-label="Önceki ay">‹</button><b>' + SO_AY[m - 1] + ' ' + y + '</b><button class="so-ok" data-ay="1" aria-label="Sonraki ay">›</button></div>' +
      '<div class="so-takvim">' + ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map((g) => '<span class="so-gad">' + g + '</span>').join('') + '<span></span>'.repeat(ilk);
    for (let d = 1; d <= gunSay; d++) {
      const g = SO.ay + '-' + String(d).padStart(2, '0'), l = SO.satirlar.filter((x) => x.tarih === g), s = l.find((x) => x.durum !== 'atlandi' && x.tur !== 'reels') || l.find((x) => x.durum !== 'atlandi') || l[0];
      const k = s && soKapak(s);
      h += '<button class="so-gun' + (g === bugun ? ' bugun' : '') + (g === SO.secili ? ' secili' : '') + (s ? ' ' + s.durum : '') + (g < bugun ? ' gecmis' : '') + '" data-gun="' + g + '" aria-label="' +
        d + ' ' + SO_AY[m - 1] + (s ? ', ' + SO_TUR[s.tur] + ', ' + SO_DURUM[s.durum] : ', boş') + '">' +
        (k ? '<img loading="lazy" src="' + esc(k) + '" alt="">' : s ? '<i class="so-oyn">▶</i>' : '') + '<span class="so-no">' + d + '</span>' +
        (l.some((x) => x.tur === 'reels' && x.durum !== 'atlandi') ? '<span class="so-r">Reels</span>' : '') + (l.length > 1 ? '<span class="so-r">+' + (l.length - 1) + '</span>' : '') +
        (s && s.durum === 'hata' ? '<span class="so-h">!</span>' : '') + '</button>';
    }
    return h + '</div>';
  }
  // Telefonda paylaşım menüsü (Fotoğraflara kaydet / Instagram), PC'de indirme. Dosyalar önce alınır; telefon
  // beklemeden sonra paylaşımı reddederse ikinci dokunuşta hazır dosyayla açılır.
  async function soIndir(s, b) {
    const yollar = s.tur === 'reels' ? [s.dosyalar[0]] : s.dosyalar, eski = b.textContent;
    const ad = (f, i) => 'soforbey-' + s.tarih + (yollar.length > 1 ? '-' + (i + 1) : '') + '.' + (f.split('.').pop() || 'jpg');
    // Uygulama (WebView) blob indiremez: Supabase ?download= adresi "ek" olarak gelir, uygulama onu telefonun
    // tarayıcısına verir, dosya İndirilenler'e (galeri) iner. APK değişikliği gerekmez.
    if (window.ReactNativeWebView && !DEMO) {
      yollar.forEach((f, i) => setTimeout(() => { location.href = S.db.storage.from('sosyal').getPublicUrl(f, { download: ad(f, i) }).data.publicUrl; }, i * 1500));
      return bildir(yollar.length > 1 ? yollar.length + ' dosya sırayla iniyor. Galeride "İndirilenler"de.' : 'İniyor. Galeride "İndirilenler"de.');
    }
    if (!SO.indir || SO.indir.id !== s.id) {
      b.disabled = true; b.textContent = 'Hazırlanıyor…';
      try {
        const files = await Promise.all(yollar.map(async (f, i) => {
          const r = await fetch(soUrl(f)); if (!r.ok) throw new Error('dosya alınamadı (' + r.status + ')');
          const bl = await r.blob();
          return new File([bl], ad(f, i), { type: bl.type });
        }));
        SO.indir = { id: s.id, files };
      } catch (e) { return bildir('İndirilemedi: ' + e.message); }
      finally { b.disabled = false; b.textContent = eski; }
    }
    const files = SO.indir.files;
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files })) {
      try { return await navigator.share({ files }); }
      catch (e) { if (e.name === 'AbortError') return; if (e.name === 'NotAllowedError') { b.textContent = 'Hazır, tekrar dokun'; return; } }
    }
    files.forEach((f) => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); });
  }
  // Tuşla doğrudan Instagram'a (2026-12-28): 'sosyal' bulut fonksiyonu, yalnız yönetici. Kendiliğinden paylaşım yok.
  const SO_HEDEF = { gonderi: 'gönderi', reels: 'Reels', hikaye: 'hikâye' };
  const soYarim = (s) => s.durum === 'gonderiliyor' && Date.now() - Date.parse(s.paylasma) > 5 * 60000;   // bağlantı kopup yarım kalan gönderim
  function soPaylasTus(s) {
    if (SO.hesap !== 'ig') return '';   // Facebook görünümünde çıkmasın: tuş yalnız Instagram'a gönderir
    const t = (hedef, ad) => '<button class="btn yesil" data-paylas="' + hedef + '" data-id="' + esc(s.id) + '"' + (SO.giden ? ' disabled' : '') + '>' + (SO.giden === s.id + hedef ? 'Gönderiliyor…' : ad) + '</button>';
    const ana = ['bekliyor', 'atlandi', 'hata'].includes(s.durum) || soYarim(s);
    const h = (ana ? (s.tur === 'reels' ? t('reels', 'Reels olarak paylaş') : t('gonderi', 'Gönderi olarak paylaş')) : '') + (s.tur === 'kaydirmali' ? '' : t('hikaye', 'Hikâyede paylaş'));
    return h && '<div class="so-islem">' + h + (ana ? '<label class="so-bilgi" style="display:flex;align-items:center;gap:10px;min-height:44px"><input type="checkbox" style="width:20px;height:20px;margin:0;flex:none" data-yz="' + esc(s.id) + '" checked>Yapay zekâ etiketi koy</label>' : '') + '</div>';
  }
  async function soPaylas(s, hedef) {
    if (SO.giden) return;
    const kutu = SO.el.querySelector('[data-yz="' + s.id + '"]'), yz = hedef !== 'hikaye' && !!(kutu && kutu.checked);
    if (!confirm('Instagram\'da ŞİMDİ ' + SO_HEDEF[hedef] + ' olarak paylaşılsın mı?' +
      (hedef === 'hikaye' ? '\n\nHikâyeye metin ve bağlantı eklenmez.' + (s.hikaye ? '\nBu içerik daha önce hikâyede paylaşıldı.' : '')
        : '\n\nYapay zekâ etiketi: ' + (yz ? 'açık' : 'KAPALI') + (s.metin ? '' : '\nDikkat: metin yok, yazısız gider.') +
          (s.durum === 'bekliyor' && s.tarih >= soBugun() ? '' : '\nDikkat: bu içerik daha önce elle paylaşılmış olabilir, önce Instagram\'a bak.')))) return;
    if (DEMO) { if (hedef === 'hikaye') s.hikaye = new Date().toISOString(); else s.durum = 'paylasildi'; SO.durum = 'Demo: gerçek paylaşım yapılmadı.'; return soCiz(); }
    SO.giden = s.id + hedef; SO.durum = 'Instagram\'a gönderiliyor. Video birkaç dakika sürebilir.'; soCiz();
    try {
      const o = await S.db.auth.getSession();
      const r = await fetch(C.url + '/functions/v1/sosyal', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: C.key, Authorization: 'Bearer ' + (o.data.session || {}).access_token }, body: JSON.stringify({ islem: 'paylas', id: s.id, hedef, yz }) });
      const d = await r.json();
      SO.durum = d.tamam ? 'Instagram\'da ' + SO_HEDEF[hedef] + ' olarak paylaşıldı.' : 'Paylaşılamadı. ' + (d.hata || 'Sunucu cevap vermedi (' + r.status + '). Önce Instagram\'a bak.');
    } catch (e) { SO.durum = 'Bağlantı koptu. Tekrar denemeden önce Instagram\'da çıkıp çıkmadığına bak.'; }
    SO.giden = null; await soYukle(); soCiz();
  }
  function soAyrinti() {
    const yon = S.ekip.rol === 'yonetici', g = SO.secili;
    if (!g) return '<div class="so-bos">Bir güne dokun, o günün postu burada açılır.</div>';
    const l = SO.satirlar.filter((x) => x.tarih === g), [y, m, d] = g.split('-');
    let h = '<h2 style="margin:0 0 10px">' + +d + ' ' + SO_AY[m - 1] + ' ' + y + '</h2>';
    if (!l.length) return h + '<div class="so-bos">Bu gün boş, paylaşım yok.</div>';
    return h + l.map((s) => {
      const de = yon && ['bekliyor', 'atlandi', 'hata'].includes(s.durum);
      const medya = s.tur === 'reels' ? '<video src="' + esc(soUrl(s.dosyalar[0])) + '" controls playsinline preload="metadata"' + (s.dosyalar[1] ? ' poster="' + esc(soUrl(s.dosyalar[1])) + '"' : '') + '></video>'
        : '<div class="so-medya">' + s.dosyalar.map((f) => '<img loading="lazy" src="' + esc(soUrl(f)) + '" alt="">').join('') + '</div>';
      return '<div class="so-post ' + s.durum + '">' + medya +
        '<p class="so-bilgi"><b>' + esc(String(s.saat).slice(0, 5)) + '</b> · ' + SO_TUR[s.tur] + (s.dosyalar.length > 1 && s.tur !== 'reels' ? ' (' + s.dosyalar.length + ')' : '') +
        ' · <span class="so-d ' + s.durum + '">' + SO_DURUM[s.durum] + '</span></p>' +
        (s.hata ? '<p class="so-hata">' + esc(s.hata) + '</p>' : '') +
        (s.erisim ? '<p class="so-bilgi">' + Object.entries(s.erisim).map(([a, v]) => esc(a) + ': <b>' + esc(v) + '</b>').join(' · ') + '</p>' : '') +
        (SO.duzenle === s.id
          ? '<textarea rows="7" maxlength="2200" aria-label="Post metni">' + esc(s.metin) + '</textarea><div class="ikili"><button class="btn yesil" data-kaydet="1" data-id="' + esc(s.id) + '">Kaydet</button><button class="btn" data-vazgec="1">Vazgeç</button></div>'
          : '<div class="so-metin' + (s.metin ? '' : ' yok') + '">' + (s.metin ? esc(s.metin) : 'Metin yok. Bu haliyle yazısız paylaşılır.') + '</div>') +
        (s.hikaye ? '<p class="so-bilgi">Hikâyede paylaşıldı: ' + new Date(s.hikaye).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + '</p>' : '') +
        (yon && SO.duzenle !== s.id ? soPaylasTus(s) : '') +
        // yedek yol: indirip Instagram'a elle atmak (şarkı ya da bağlantı çıkartması gerekiyorsa)
        '<div class="so-islem"><button class="btn" data-indir="1" data-id="' + esc(s.id) + '">' + (s.tur === 'reels' ? 'Videoyu' : s.dosyalar.length > 1 ? 'Görselleri (' + s.dosyalar.length + ')' : 'Görseli') + ' indir</button>' +
        (s.metin ? '<button class="btn" data-kopyala="1" data-id="' + esc(s.id) + '">Metni kopyala</button>' : '') + '</div>' +
        (de && SO.duzenle !== s.id ? '<div class="so-islem">' +
          '<button class="btn" data-duzenle="1" data-id="' + esc(s.id) + '">Metni düzelt</button>' +
          '<div class="so-tasi"><input type="date" min="' + soBugun() + '" value="' + esc(s.tarih) + '" data-tarih="' + esc(s.id) + '" aria-label="Yeni gün"><button class="btn" data-tasi="1" data-id="' + esc(s.id) + '">Güne taşı</button></div>' +
          (s.durum === 'bekliyor' && s.tur !== 'reels' ? '<button class="btn yesil" data-sondaki="1" data-id="' + esc(s.id) + '">Beğenmedim, yerine sondakini koy</button>' : '') +
          (s.durum === 'bekliyor' ? '<button class="btn kirmizi" data-yeni="atlandi" data-id="' + esc(s.id) + '">Bu günü atla</button>'
            : '<button class="btn yesil" data-yeni="bekliyor" data-id="' + esc(s.id) + '">' + (s.durum === 'hata' ? 'Tekrar dene' : 'Geri al, paylaşılsın') + '</button>') + '</div>' : '') +
        '</div>';
    }).join('');
  }
  // Sosyal medya yapılacaklar (2026-12-13): tik basvuru_takip'te ortak, anahtar sm:<iş>:<dönem> → yeni gün/hafta/ay gelince iş yeniden açılır
  const SO_TAKIP = [
    ['g1', 'gun', 'DM ve yorumlar cevaplandı'], ['g2', 'gun', 'Gelen talepler operasyona iletildi'], ['g3', 'gun', 'Story atıldı'],
    ['h1', 'hafta', 'Reklam bütçesi ve harcaması kontrol edildi'], ['h2', 'hafta', 'Google yorumlarına cevap verildi'],
    ['a1', 'ay', 'Takipçi, mesaj ve rezervasyon sayıları not edildi'], ['a2', 'ay', 'Google İşletme bilgileri güncel (saat, fotoğraf)'],
    ['d1', 'devir', 'Instagram şifresi alındı, iki adımlı doğrulama bizim telefona alındı'], ['d2', 'devir', 'Facebook sayfasında tam yönetici olduk, o kendini çıkardı'],
    ['d3', 'devir', 'Meta Business Suite\'te yönetici olduk'], ['d4', 'devir', 'Reklam hesabı: bağlı kart, açık reklam, kalan bütçe öğrenildi; yönetici olduk'],
    ['d5', 'devir', 'TikTok, Google İşletme ve diğer hesaplar devralındı'], ['d6', 'devir', 'Hesapların bağlı olduğu e-postalar ve şifreleri alındı'],
    ['d7', 'devir', 'Cevapsız DM\'ler ve sözü verilmiş işler öğrenildi'], ['d8', 'devir', 'Paylaşılmamış foto/videolar alındı (Drive)'],
    ['d9', 'devir', 'Ücretli uygulamalar (Canva, CapCut…) ve ödendiği kart öğrenildi'], ['d10', 'devir', 'Hazır cevap kalıpları ve sık sorulan sorular alındı'],
    ['d11', 'devir', 'Devir bitti: tüm şifreler değiştirildi']
  ];
  const SO_DONEM = { gun: 'Bugün', hafta: 'Bu hafta', ay: 'Bu ay', devir: 'Bir kerelik: devir' };
  function soTakipNo(i) {
    const b = soBugun(), p = i[1];
    return 'sm:' + i[0] + ':' + (p === 'gun' ? b : p === 'hafta' ? soGunEkle(b, -((new Date(b + 'T12:00:00Z').getUTCDay() + 6) % 7)) : p === 'ay' ? b.slice(0, 7) : 'devir');
  }
  const soTakipAcik = () => SO_TAKIP.filter((i) => !S.tikler[soTakipNo(i)]).length;
  function soTakipCiz() {
    if (!SO.tk) return;
    const devirBitti = SO_TAKIP.every((i) => i[1] !== 'devir' || S.tikler[soTakipNo(i)]), acik = soTakipAcik();
    let h = '<h2>Yapılacaklar <small style="color:' + (acik ? 'var(--kirmizi)' : 'var(--soluk)') + '">' + (acik ? acik + ' açık' : 'hepsi tamam') + '</small></h2>';
    Object.keys(SO_DONEM).forEach((p) => {
      if (p === 'devir' && devirBitti) return;   // devir bitince liste kısalır
      h += '<div class="basv-gun">' + SO_DONEM[p] + '</div>';
      SO_TAKIP.forEach((i, n) => {
        if (i[1] !== p) return;
        const t = S.tikler[soTakipNo(i)];
        h += '<div class="satir' + (t ? ' basv-tamam' : '') + '"><button class="tik' + (t ? ' on' : '') + '" data-st="' + n + '" aria-label="' + esc(i[2]) + '">' + (t ? '✓' : '') + '</button>' +
          '<div class="ad">' + esc(i[2]) + (t ? '<small>✓ ' + esc(t.kim) + ' · ' + trSaat(Date.parse(t.zaman)) + '</small>' : '') + '</div></div>';
      });
    });
    SO.tk.innerHTML = '<div class="kart">' + h + '</div><div class="kart">' + soOzet30() + '</div>';
  }
  // Son 30 gün: yeşil yapıldı, kırmızı yapılmadı, gri takip başlamadan önce, kesikli bugün (henüz). Kareye dokununca kim/ne zaman.
  function soOzet30() {
    const b = soBugun(), gunler = [...Array(30)].map((_, i) => soGunEkle(b, i - 29));
    const tarihYaz = (g) => g.slice(8) + '.' + g.slice(5, 7);
    const ilkTik = Object.keys(S.tikler).filter((k) => k.startsWith('sm:')).map((k) => k.split(':')[2]).filter((g) => g.length === 10).sort()[0] || b;
    const ilkPost = SO.satirlar.filter((x) => x.durum === 'paylasildi' || x.durum === 'hata').map((x) => x.tarih).sort()[0] || b;
    const kimNe = (t) => t && (t.kim + ' · ' + trSaat(Date.parse(t.zaman)));
    const kare = (cls, yazi) => '<button class="so-kare ' + cls + '" data-kare="' + esc(yazi) + '" aria-label="' + esc(yazi) + '"></button>';
    const satir = (ad, donemler, ilk, bak, hafta) => {
      let y = 0, t = 0, k = '';
      donemler.forEach((g, i) => {
        const son = i === donemler.length - 1, bitis = hafta ? soGunEkle(g, 6) : g, ad2 = hafta ? tarihYaz(g) + ' haftası' : tarihYaz(g), r = bak(g);
        if (r) { y++; t++; k += kare('on', ad2 + ': ' + r); }
        else if (bitis < ilk) k += kare('', ad2 + ': takip başlamamıştı');
        else if (son) k += kare('bekle', ad2 + ': henüz yapılmadı');
        else { t++; k += kare('yok', ad2 + ': yapılmadı'); }
      });
      return '<div class="so-oz"><div class="so-oz-ad">' + esc(ad) + '<small>' + (t ? y + '/' + t + ' · %' + Math.round(y * 100 / t) : '—') + '</small></div><div class="so-kareler' + (hafta ? ' hafta' : '') + '">' + k + '</div></div>';
    };
    let h = '<h2>Son 30 gün</h2><p class="so-lejant"><i class="so-kare on"></i>yapıldı <i class="so-kare yok"></i>yapılmadı <i class="so-kare bekle"></i>bugün</p>';
    SO_TAKIP.filter((i) => i[1] === 'gun').forEach((i) => { h += satir(i[2], gunler, ilkTik, (g) => kimNe(S.tikler['sm:' + i[0] + ':' + g])); });
    h += satir('Post paylaşıldı', gunler, ilkPost, (g) => (SO.satirlar.some((x) => x.tarih === g && x.durum === 'paylasildi') ? 'paylaşıldı' : null));
    const pzt = soGunEkle(b, -((new Date(b + 'T12:00:00Z').getUTCDay() + 6) % 7)), haftalar = [4, 3, 2, 1, 0].map((n) => soGunEkle(pzt, -7 * n));
    SO_TAKIP.filter((i) => i[1] === 'hafta').forEach((i) => { h += satir(i[2], haftalar, ilkTik, (g) => kimNe(S.tikler['sm:' + i[0] + ':' + g]), true); });
    return h;
  }
  /* Sosyal v2 (2026-12-13, kullanıcı tasarımı): önce hesap seçilir (kutucuklar), seçilen hesaba logo büyüyerek girilir;
     hesabın içinde Gönderiler (Instagram profili gibi ızgara: başarı + yeni yorum rozeti) / Takvim / Görevler. */
  // shortcut: hesaplar sabit; aynı kuyruk iki hesaba da gider. Yeni hesap gelince buraya ekle (ileride tabloya taşı).
  const SO_HESAP = [
    { id: 'ig', platform: 'Instagram', ad: 'Şoför Bey', kul: '@soforbey' },
    { id: 'fb', platform: 'Facebook', ad: 'Şoför Bey', kul: 'Facebook sayfası' }
  ];
  // erisim (Meta istatistiği, Edge Function doldurur): { ig: {begeni, yorum, gonderim, kaydetme, goruntulenme, yeni_yorum}, fb: {...} }
  const soIst = (s, h) => (s.erisim && (s.erisim[h] || s.erisim)) || {};
  const soYeniYorum = (h) => SO.satirlar.reduce((t, x) => t + (+soIst(x, h).yeni_yorum || 0), 0);
  function soGez(d) {
    const degis = () => {
      if (d.hesap) { SO.hesap = d.hesap; SO.bolum = 'gonderi'; SO.secili = null; }
      else if (d.hesapcik) { SO.hesap = null; SO.secili = null; }
      else if (d.bolum) { SO.bolum = d.bolum; SO.secili = null; if (d.bolum === 'istatistik') siYukle(); if (d.bolum === 'reklam') reYukle(); }
      else if (d.gonderi) { SO.secili = d.gonderi; SO.ay = d.gonderi.slice(0, 7); SO.duzenle = null; SO.durum = ''; }
      soCiz();
    };
    // Tek hareket: hesap kutusundaki logo profil başlığına büyüyerek geçer (View Transitions; desteklemeyen tarayıcıda düz geçiş)
    if ((d.hesap || d.hesapcik) && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(degis);
    else degis();
    if (d.hesap || d.hesapcik || !soGenis()) window.scrollTo(0, 0);
  }
  const soTarihKisa = (g) => +g.slice(8) + ' ' + SO_AY[+g.slice(5, 7) - 1].slice(0, 3);
  function soHesaplar() {
    const aktif = SO.satirlar.filter((x) => x.durum !== 'atlandi'), b = soBugun();
    const sira = aktif.filter((x) => x.durum === 'bekliyor' && x.tarih >= b).sort((x, y) => (x.tarih + x.saat).localeCompare(y.tarih + y.saat));
    const pay = aktif.filter((x) => x.durum === 'paylasildi').length;
    return '<div class="kart so-hesap-ust"><h2>Hangi hesaba bakalım?</h2><p>Paylaşımlar her iki hesaba da aynı anda gider.</p></div><div class="so-hesaplar">' +
      SO_HESAP.map((h) => {
        const yeni = soYeniYorum(h.id);
        return '<button class="so-hesap" data-hesap="' + h.id + '" aria-label="' + esc(h.platform + ' ' + h.kul + ' hesabını aç') + '">' +
          (yeni ? '<span class="so-rozet">' + yeni + ' yeni yorum</span>' : '') +
          '<span class="so-av ' + h.id + '"><img src="' + LOGO + '" alt="" style="view-transition-name:so-av-' + h.id + '"></span>' +
          '<span class="so-h-ad">' + esc(h.ad) + '</span><span class="so-h-kul">' + esc(h.kul) + '</span><span class="so-h-pl">' + h.platform + '</span>' +
          '<span class="so-h-say"><b>' + pay + '</b> paylaşıldı</span><span class="so-h-say"><b>' + sira.length + '</b> sırada</span>' +
          '<span class="so-h-sonra">' + sira.slice(0, 3).map((x) => { const k = soKapak(x); return k ? '<img src="' + esc(k) + '" alt="" loading="lazy">' : '<i>▶</i>'; }).join('') + '</span>' +
          '</button>';
      }).join('') + '</div>';
  }
  function soIzgaraKutu(s, h) {
    const k = soKapak(s), ist = soIst(s, h), b = soBugun(), gecti = s.durum === 'paylasildi';
    const sayi = [['begeni', 'beğeni'], ['yorum', 'yorum'], ['gonderim', 'gönderim'], ['kaydetme', 'kayıt'], ['goruntulenme', 'izlenme']].filter(([a]) => ist[a] != null);
    return '<button class="so-g' + (gecti ? ' gecti' : '') + (s.durum === 'hata' ? ' hata' : '') + (SO.secili === s.tarih ? ' secili' : '') + '" data-gonderi="' + s.tarih + '" aria-label="' + esc(soTarihKisa(s.tarih) + ', ' + SO_TUR[s.tur] + ', ' + SO_DURUM[s.durum]) + '">' +
      (k ? '<img src="' + esc(k) + '" alt="" loading="lazy">' : '<i class="so-g-v">▶</i>') +
      (s.tur === 'reels' ? '<span class="so-g-tur">Reels</span>' : s.tur === 'kaydirmali' ? '<span class="so-g-tur">' + s.dosyalar.length + ' sayfa</span>' : '') +
      (+ist.yeni_yorum ? '<span class="so-rozet">' + ist.yeni_yorum + ' yeni yorum</span>' : '') +
      (gecti ? '<span class="so-g-ist">' + (sayi.length ? sayi.map(([a, ad]) => '<span><b>' + esc(ist[a]) + '</b> ' + ad + '</span>').join('') : '<span>İstatistik bekleniyor</span>') + '</span>'
        : '<span class="so-g-tarih">' + (s.durum === 'hata' ? 'Paylaşılamadı' : s.tarih === b ? 'Bugün ' + String(s.saat).slice(0, 5) : soTarihKisa(s.tarih) + ' ' + String(s.saat).slice(0, 5)) + '</span>') +
      '</button>';
  }
  function soGonderiler(h) {
    const b = soBugun(), aktif = SO.satirlar.filter((x) => x.durum !== 'atlandi');
    const sira = aktif.filter((x) => x.durum !== 'paylasildi' && x.tarih >= b).sort((x, y) => (x.tarih + x.saat).localeCompare(y.tarih + y.saat)).slice(0, 15);
    const gecen = aktif.filter((x) => x.durum === 'paylasildi' || x.tarih < b).sort((x, y) => (y.tarih + y.saat).localeCompare(x.tarih + x.saat));
    return '<h3 class="so-baslik">Sıradaki paylaşımlar</h3><div class="so-izgara">' + (sira.length ? sira.map((s) => soIzgaraKutu(s, h)).join('') : '<p class="so-bos">Sırada paylaşım yok. Yukarıdan ekleyebilirsin.</p>') + '</div>' +
      '<h3 class="so-baslik">Paylaşılanlar</h3><div class="so-izgara">' + (gecen.length ? gecen.map((s) => soIzgaraKutu(s, h)).join('') : '<p class="so-bos">Henüz paylaşılan gönderi yok. Meta bağlandığında ilk paylaşım burada görünür.</p>') + '</div>';
  }
  /* Instagram istatistikleri (2026-12-24): 'sosyal-veri' bulut fonksiyonu 6 saatte bir doldurur; burası yalnız okur. */
  async function siYukle() {
    if (DEMO) SO.ist = siDemo();
    else {
      const [g, o] = await Promise.all([
        S.db.from('sosyal_gonderi').select('id,tur,metin,baglanti,paylasma,sayilar,guncel').order('paylasma', { ascending: false }).limit(200),
        S.db.from('sosyal_olcum').select('kimlik,gun,sayilar').in('kimlik', ['hesap', 'profil', 'kitle']).gte('gun', soGunEkle(soBugun(), -30)).order('gun')
      ]);
      SO.ist = g.error || o.error ? { hata: true } : { gonderi: g.data, olcum: o.data };
    }
    if (SO.bolum === 'istatistik' && SO.el) soCiz();
  }
  function siDemo() {
    const b = soBugun(), olcum = [...Array(30)].map((_, i) => ({ kimlik: 'hesap', gun: soGunEkle(b, i - 29), sayilar: { views: 100 + i * 10, total_interactions: 9, profile_views: 14, website_clicks: 2, views_tur: { AD: i > 25 ? 60 : 0, REELS: 40 }, takip: { FOLLOWER: 3, NON_FOLLOWER: 1 } } }));
    return { gonderi: [{ id: '1', tur: 'REELS', metin: 'Örnek Reels', baglanti: 'https://www.instagram.com/', paylasma: b + 'T09:00:00Z', sayilar: { views: 20700, likes: 96, saved: 12, shares: 8 }, guncel: new Date().toISOString() }, { id: '2', tur: 'FEED', metin: 'Örnek post', baglanti: '', paylasma: soGunEkle(b, -3) + 'T09:00:00Z', sayilar: { views: 182, likes: 7 }, guncel: new Date().toISOString() }],
      olcum: [...olcum, { kimlik: 'profil', gun: b, sayilar: { takipci: 300 } }, { kimlik: 'kitle', gun: b, sayilar: { takipci_city: { 'Kuşadası, Aydın': 120, 'İzmir, İzmir': 40 }, takipci_age: { '25-34': 90, '35-44': 110 } } }] };
  }
  const SI_SATIR = [['Görüntülenme', (s) => s.views], ['Reklamdan görüntülenme', (s) => s.views_tur && (s.views_tur.AD || 0)], ['Etkileşim', (s) => s.total_interactions], ['Profil ziyareti', (s) => s.profile_views],
    ['Siteye dokunma', (s) => s.website_clicks], ['Yeni takipçi', (s) => s.takip && (s.takip.FOLLOWER || 0)], ['Takipten çıkan', (s) => s.takip && (s.takip.NON_FOLLOWER || 0)]];
  const siSayi = (v) => (v == null ? '—' : Number(v).toLocaleString('tr-TR'));
  // Hiç ölçüm yoksa null (0 ile karışmasın)
  const siTopla = (gunler, al) => gunler.reduce((t, x) => { const v = al(x.sayilar); return v == null ? t : (t || 0) + +v; }, null);
  function siTablo(bas, satirlar) {
    return '<div class="so-kay"><table class="so-tablo"><thead><tr>' + bas.map((x) => '<th scope="col">' + x + '</th>').join('') + '</tr></thead><tbody>' +
      satirlar.map((s) => '<tr>' + s.map((x, i) => (i ? '<td>' + x + '</td>' : '<th scope="row">' + x + '</th>')).join('') + '</tr>').join('') + '</tbody></table></div>';
  }
  function siCiz(d) {
    if (!d) return '<p class="so-bos">Yükleniyor…</p>';
    if (d.hata) return '<p class="so-bos">İstatistikler okunamadı. Sayfayı yenile.</p>';
    if (!d.gonderi.length && !d.olcum.length) return '<p class="so-bos">Henüz veri yok. Instagram bağlantısı kurulunca burada görünür.</p>';
    const b = soBugun(), hesap = d.olcum.filter((x) => x.kimlik === 'hesap'), son = (k) => (d.olcum.filter((x) => x.kimlik === k).pop() || { sayilar: {} }).sayilar;
    const g7 = hesap.filter((x) => x.gun > soGunEkle(b, -7)), g30 = hesap.filter((x) => x.gun > soGunEkle(b, -30));
    const guncel = d.gonderi.map((x) => x.guncel).sort().pop(), kitle = son('kitle');
    let h = '<h3 class="so-baslik">Hesap · ' + siSayi(son('profil').takipci) + ' takipçi</h3>' +
      siTablo(['', 'Son 7 gün', 'Son 30 gün'], SI_SATIR.map(([ad, al]) => [ad, siSayi(siTopla(g7, al)), siSayi(siTopla(g30, al))])) +
      '<h3 class="so-baslik">En çok görülen 10 paylaşım</h3>' +
      siTablo(['Paylaşım', 'İzlenme', 'Beğeni', 'Kayıt'], d.gonderi.slice().sort((x, y) => (+y.sayilar.views || 0) - (+x.sayilar.views || 0)).slice(0, 10).map((x) => {
        const ad = esc((x.metin || 'Yazısız').replace(/\s+/g, ' ').slice(0, 60)), alt = '<small>' + esc(soTarihKisa(new Date(x.paylasma).toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }))) + ' · ' + ({ REELS: 'Reels', STORY: 'Hikâye' }[x.tur] || 'Post') + '</small>';
        return [(/^https:\/\/www\.instagram\.com\//.test(x.baglanti || '') ? '<a href="' + esc(x.baglanti) + '" target="_blank" rel="noopener">' + ad + '</a>' : ad) + alt, ...['views', 'likes', 'saved'].map((k) => siSayi(x.sayilar[k]))];
      })) +
      '<h3 class="so-baslik">Gün gün</h3>' + siTablo(['Gün', 'Görüntülenme', 'Reklamdan', 'Profil', 'Siteye'], hesap.slice(-14).reverse().map((x) => [esc(soTarihKisa(x.gun)), ...[0, 1, 3, 4].map((i) => siSayi(SI_SATIR[i][1](x.sayilar)))]));
    [['takipci_city', 'Takipçilerin şehri'], ['takipci_age', 'Takipçilerin yaşı']].forEach(([k, ad]) => {
      if (kitle[k]) h += '<h3 class="so-baslik">' + ad + '</h3>' + siTablo([k === 'takipci_age' ? 'Yaş' : 'Şehir', 'Kişi'], Object.entries(kitle[k]).sort((x, y) => (k === 'takipci_age' ? x[0].localeCompare(y[0]) : y[1] - x[1])).slice(0, 8).map(([a, v]) => [esc(a), siSayi(v)]));
    });
    return h + '<p class="so-bilgi">' + (guncel ? 'Son güncelleme: ' + esc(new Date(guncel).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' })) + '. ' : '') + 'Instagram son iki günün sayılarını sonradan düzeltebilir. Paylaşım sayılarına reklam dahil değildir.</p>';
  }
  /* Reklam tablosu (2026-12-28): sekme her açıldığında 'sosyal' bulut fonksiyonu Meta'dan okur; hiçbir şeyi değiştirmez, yalnız yönetici. */
  async function reYukle() {
    if (SO.reBekle) return;
    SO.reBekle = true;
    try { SO.re = SO.re || JSON.parse(sessionStorage.getItem('sb_reklam')); } catch (e) { /* kayıt yok */ }   // Meta cevap vermezse son bilinen görünür
    let hata = '';
    try {
      if (DEMO) SO.re = reDemo();
      else {
        const o = await S.db.auth.getSession();
        const r = await fetch(C.url + '/functions/v1/sosyal', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: C.key, Authorization: 'Bearer ' + (o.data.session || {}).access_token }, body: JSON.stringify({ islem: 'reklam' }) });
        const d = await r.json();
        if (d.kampanyalar) { SO.re = d; try { sessionStorage.setItem('sb_reklam', JSON.stringify(d)); } catch (e) { /* yer yok */ } }
        else hata = d.hata || 'Sunucu cevap vermedi (' + r.status + ').';
      }
    } catch (e) { hata = 'Bağlantı kurulamadı.'; }
    SO.reHata = hata; SO.reBekle = false;
    if (SO.bolum === 'reklam' && SO.el) soCiz();
  }
  function reDemo() {
    const r = (ad, set, x) => ({ ad: 'Yeni yıla burada girme - ' + ad, durum: 'ACTIVE', basla: new Date(Date.now() - 36e5).toISOString(), bitis: new Date(Date.now() + 3 * 864e5).toISOString(), set, butce: 775, gunluk: 0, ...x });
    return { an: new Date().toISOString(), kampanyalar: [{ ad: 'Yılbaşı 2027 - Kuşadası', toplam: { harcama: 83.3, gosterim: 1967, kisi: 1702, tik: 41 }, reklamlar: [
      r('Android', '1', { harcama: 49.18, gosterim: 1318, kisi: 1232, tik: 32, saniye: 4, yari: 40, son: 10 }), r('iPhone', '2', { harcama: 34.12, gosterim: 649, kisi: 529, tik: 9, saniye: 3, yari: 25, son: 5 })] }] };
  }
  const reTL = (v) => Number(v).toLocaleString('tr-TR', { minimumFractionDigits: Number.isInteger(+v) ? 0 : 2, maximumFractionDigits: 2 }) + '\u00a0TL';
  const reOran = (v) => Number(v).toLocaleString('tr-TR', { maximumFractionDigits: 1 });
  const reZaman = (v) => esc(new Date(v).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' }));
  const RE_DURUM = { ACTIVE: 'Yayında', PENDING_REVIEW: 'İncelemede', IN_PROCESS: 'Hazırlanıyor', PAUSED: 'Durduruldu', ADSET_PAUSED: 'Durduruldu', CAMPAIGN_PAUSED: 'Durduruldu', DISAPPROVED: 'Reddedildi', WITH_ISSUES: 'Sorun var', PENDING_BILLING_INFO: 'Ödeme bilgisi bekliyor', ARCHIVED: 'Arşivde', DELETED: 'Silindi' };
  function reKampanya(k) {
    const l = k.reklamlar, tek = l.length === 1, simdi = Date.now(), t = { ...k.toplam };
    const setler = [...new Map(l.map((x) => [x.set, x])).values()];   // aynı setteki reklamlar tek bütçeyi paylaşır
    t.butce = setler.every((x) => x.butce) ? setler.reduce((a, x) => a + x.butce, 0) : 0;
    // Meta kampanya toplamını geriden veriyor (28.12 canlıda görüldü); yalnız kişi sayısı ondan alınır, o toplanamaz
    ['harcama', 'gosterim', 'tik', 'yari', 'son'].forEach((a) => { t[a] = l.reduce((n, x) => n + x[a], 0); });
    const kisa = (x) => x.ad.split(' - ').pop(), bitti = (x) => x.bitis && Date.parse(x.bitis) < simdi;
    const sut = tek ? l : [...l, t];
    const satir = (ad, f) => [ad, ...sut.map(f)];
    const tablo = siTablo(['', ...l.map((x) => esc(kisa(x))), ...(tek ? [] : ['Toplam'])], [
      satir('Durum', (x) => (x === t ? '' : bitti(x) ? 'Süresi bitti' : RE_DURUM[x.durum] || esc(x.durum))),
      satir('Harcanan', (x) => reTL(x.harcama)),
      satir('Bütçe', (x) => (x.butce ? reTL(x.butce) + '<small>%' + Math.round(x.harcama / x.butce * 100) + ' harcandı</small>' : x.gunluk ? reTL(x.gunluk) + '<small>günlük</small>' : '—')),
      satir('Kaç kez gösterildi', (x) => siSayi(x.gosterim)),
      satir('Kaç kişi gördü', (x) => siSayi(x.kisi)),
      satir('Tıklama', (x) => siSayi(x.tik)),
      satir('Bir tıklamanın maliyeti', (x) => (x.tik ? reTL(x.harcama / x.tik) : '—')),
      satir('100 gösterimde tıklama', (x) => (x.gosterim ? reOran(x.tik / x.gosterim * 100) : '—')),
      satir('Ortalama izleme', (x) => (x.saniye ? reOran(x.saniye) + ' sn' : '—')),
      satir('Videonun yarısına gelen', (x) => siSayi(x.yari)),
      satir('Sonuna kadar izleyen', (x) => siSayi(x.son))
    ]);
    // Yorum yalnız yeterli sayı varken karşılaştırma yapar; az veriyle yanlış karar verdirmesin
    const y = [], ilk = Math.min(...l.map((x) => Date.parse(x.basla)).filter(Boolean)), bitis = l.map((x) => x.bitis).filter(Boolean).sort().pop();
    if (simdi - ilk < 864e5) y.push('Reklam başlayalı bir gün olmadı, karar vermek için erken.');
    const s = l.filter((x) => x.tik >= 10).sort((a, b) => a.harcama / a.tik - b.harcama / b.tik);
    if (s.length > 1) {
      const kat = (s[s.length - 1].harcama / s[s.length - 1].tik) / (s[0].harcama / s[0].tik);
      y.push(kat >= 1.3 ? '<b>' + esc(kisa(s[0])) + '</b> daha verimli: ' + esc(kisa(s[s.length - 1])) + ' reklamında bir tıklama ' + reOran(kat) + ' kat pahalı.' : 'Tıklama maliyetleri birbirine yakın.');
    } else if (!tek) y.push('Reklamları karşılaştırmak için tıklama sayısı henüz az.');
    if (bitis) y.push((Date.parse(bitis) < simdi ? 'Bitti: ' : 'Bitiş: ') + reZaman(bitis) + '.');
    return '<h3 class="so-baslik">' + esc(k.ad) + '</h3>' + tablo + '<p class="so-bilgi" style="margin-bottom:22px">' + y.join(' ') + '</p>';
  }
  function reCiz(d, hata, bekle) {
    const ust = '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:16px"><p class="so-bilgi" role="status">' +
      (bekle ? 'Meta\'dan okunuyor…' : (hata ? 'Güncellenemedi. ' + esc(hata) + ' ' : '') + (d ? (hata ? 'Aşağıdakiler eski: ' : 'Son güncelleme: ') + reZaman(d.an) : '')) + '</p>' +
      '<button class="btn" data-bolum="reklam"' + (bekle ? ' disabled' : '') + '>Yenile</button></div>';
    if (!d) return ust;
    return ust + (d.kampanyalar.length ? d.kampanyalar.map(reKampanya).join('') : '<p class="so-bos">Yayınlanmış reklam yok.</p>') +
      '<p class="so-bilgi">Tutarlara vergi dahil değildir. Tıklama, reklamdaki bağlantıya dokunmadır; uygulamayı kaç kişinin indirdiği burada görünmez. Meta sayıları biraz gecikmeli işler ve sonradan düzeltebilir.</p>';
  }
  function soCiz() {
    if (!SO.el || !S.ekip) return;
    const t = SO.duzenle && SO.el.querySelector('textarea'), yazi = t && t.value;   // yarım kalan metin yeniden çizimde kaybolmasın
    if (!SO.hesap) { SO.el.innerHTML = soHesaplar() + vdGiris(); return; }
    if (SO.hesap === 'video') { SO.el.innerHTML = vdCiz(); return; }
    const yon = S.ekip.rol === 'yonetici', b = soBugun(), genis = soGenis(), h = SO_HESAP.find((x) => x.id === SO.hesap) || SO_HESAP[0], bolum = SO.bolum || 'gonderi';
    const aktif = SO.satirlar.filter((x) => x.durum !== 'atlandi');
    const dolu = new Set(aktif.filter((x) => x.tarih >= b && x.tarih < soGunEkle(b, 30) && x.durum === 'bekliyor' && x.tur !== 'reels').map((x) => x.tarih)).size;
    const yeni = soYeniYorum(h.id), acik = soTakipAcik();
    let ht = '<div class="kart so-profil">' +
      '<button class="so-cik" data-hesapcik="1" aria-label="Hesaplara dön">‹ Hesaplar</button>' +
      '<div class="so-p-bas"><span class="so-av buyuk ' + h.id + '"><img src="' + LOGO + '" alt="" style="view-transition-name:so-av-' + h.id + '"></span>' +
      '<div><h2>' + esc(h.ad) + '</h2><p>' + esc(h.kul) + ' · ' + h.platform + '</p></div></div>' +
      '<div class="so-p-say"><span><b>' + aktif.filter((x) => x.durum === 'paylasildi').length + '</b>paylaşıldı</span><span><b>' + aktif.filter((x) => x.durum === 'bekliyor' && x.tarih >= b).length + '</b>sırada</span>' +
      '<span' + (dolu < 7 ? ' class="az"' : '') + '><b>' + dolu + '/30</b>gün dolu</span>' + (yeni ? '<span class="yeni"><b>' + yeni + '</b>yeni yorum</span>' : '') + '</div>' +
      (yon ? '<div class="so-ekle"><label class="btn yesil">+ Klasörden ekle<input id="soKlasor" type="file" webkitdirectory multiple hidden></label>' +
        '<label class="btn">+ Dosya ekle<input id="soDosya" type="file" accept="image/png,image/jpeg,image/webp,video/mp4,video/quicktime" multiple hidden></label><button class="btn" data-seyrelt="1">2 günde bire diz</button></div>' : '') +
      (SO.durum ? '<p role="status" class="so-durum">' + esc(SO.durum) + '</p>' : '') +
      '<div class="so-sekmeler" role="tablist">' + [['gonderi', 'Gönderiler'], ['takvim', 'Takvim'], ...(DEMO && h.id === 'ig' /* canlıda gizli: Meta anahtarı ve yayın onayı bekliyor */ ? [['istatistik', 'İstatistik']] : []), ...(yon && h.id === 'ig' ? [['reklam', 'Reklam']] : []), ['gorev', 'Görevler' + (acik ? ' (' + acik + ')' : '')]].map(([k, ad]) =>
        '<button role="tab" aria-selected="' + (bolum === k) + '" data-bolum="' + k + '">' + ad + '</button>').join('') + '</div></div>';
    const ayrinti = (geri) => '<button class="btn so-geri" data-geri="1">← ' + geri + '</button><div class="kart">' + soAyrinti() + '</div>';
    if (bolum === 'gonderi') {
      if (genis) ht += '<div class="so-duzen"><div class="kart">' + soGonderiler(h.id) + '</div><div class="kart so-sag">' + soAyrinti() + '</div></div>';
      else ht += SO.secili ? ayrinti('Gönderiler') : '<div class="kart">' + soGonderiler(h.id) + '</div>';
    } else if (bolum === 'takvim') {
      if (genis) ht += '<div class="so-duzen"><div class="kart">' + soTakvim() + '</div><div class="kart so-sag">' + soAyrinti() + '</div></div>';
      else ht += SO.secili ? ayrinti('Takvim') : '<div class="kart">' + soTakvim() + '</div>';
    }
    if (bolum === 'istatistik') ht += '<div class="kart">' + siCiz(SO.ist) + '</div>';
    if (bolum === 'reklam' && yon) ht += '<div class="kart">' + reCiz(SO.re, SO.reHata, SO.reBekle) + '</div>';
    SO.el.innerHTML = ht;
    if (bolum === 'gorev') { SO.el.appendChild(SO.tk); soTakipCiz(); }   // yapılacaklar kendi başına çizilir
    if (t && SO.duzenle) { const y = SO.el.querySelector('textarea'); if (y) y.value = yazi; }
  }

  /* ---------------- Videolar (2026-12-25): ham çekim -> Google Drive -> kurgu -> bitmiş video -> link ----------------
     Kapı: 'video-drive' bulut fonksiyonu (yalnız yönetici). Dosya fonksiyondan geçmez, tarayıcı Drive ile doğrudan konuşur. */
  const VD = { d: null, yuk: null, sira: [], durum: '', indir: null };
  const VD_PARCA = 16 * 1024 * 1024;   // Drive kuralı: 256 KB'ın katı
  const vdBoy = (b) => (b >= 2 ** 30 ? (b / 2 ** 30).toFixed(1).replace(/\.0$/, '').replace('.', ',') + ' GB' : Math.max(1, Math.round(b / 2 ** 20)) + ' MB');
  const vdBekle = (ms) => new Promise((r) => setTimeout(r, ms));
  async function vdApi(islem, g) {
    if (DEMO) return vdDemo(islem, g || {});
    const o = await S.db.auth.getSession();
    let r;
    try { r = await fetch(C.url + '/functions/v1/video-drive', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: C.key, Authorization: 'Bearer ' + (o.data.session || {}).access_token }, body: JSON.stringify({ islem, ...g }) }); }
    catch (e) { throw new Error('İnternet bağlantısı yok.'); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.hata === 'bagli_degil' ? 'Google Drive bağlı değil.' : d.hata || 'Drive cevap vermedi.');
    return d;
  }
  function vdDemo(islem, g) {
    if (!VD.demo) {
      const b = soBugun(), f = (id, is_id, tur, ad, boyut, ek) => ({ id, is_id, tur, ad, boyut, durum: 'tamam', link: false, sor: soGunEkle(b, 9), eklenme: soGunEkle(b, -6) + 'T12:00:00Z', drive_id: 'demo', ...ek });
      VD.demo = { bagli: true, alan: { dolu: 9.4e9, toplam: 15 * 1024 ** 3 }, isler: [{ id: 'b', ad: 'Marina gece çekimi' }, { id: 'a', ad: 'Yeni yıla burada girme' }],
        dosyalar: [f('1', 'b', 'ham', 'IMG_4401.MOV', 1.86e9), f('2', 'b', 'ham', 'IMG_4402.MOV', 6.4e8), f('3', 'a', 'ham', 'IMG_4394.MOV', 2.3e9, { sor: b, eklenme: soGunEkle(b, -15) + 'T12:00:00Z' }), f('4', 'a', 'hazir', 'yeni-yil-son.mp4', 4.8e7, { link: true })] };
    }
    const D = VD.demo, d = D.dosyalar.find((x) => x.id === g.id);
    if (islem === 'basla') { const is_id = g.is_id || 'i' + Date.now(), id = 'd' + Date.now(); if (!g.is_id) D.isler.unshift({ id: is_id, ad: g.is_ad }); D.dosyalar.push({ id, is_id, tur: g.tur, ad: g.ad, boyut: g.boyut, durum: 'yukleniyor', sor: soGunEkle(soBugun(), 15), eklenme: new Date().toISOString() }); return { id, is_id, oturum: 'demo' }; }
    if (islem === 'bitir') d.durum = 'tamam';
    if (islem === 'link') d.link = g.ac;
    if (islem === 'metin') d.metin = g.metin;
    if (islem === 'ertele') d.sor = soGunEkle(soBugun(), 15);
    if (islem === 'sil') { D.dosyalar = D.dosyalar.filter((x) => x !== d); D.isler = D.isler.filter((x) => D.dosyalar.some((y) => y.is_id === x.id)); }
    if (islem === 'indir' || islem === 'bagla') throw new Error('Demoda bu işlem yapılmaz.');
    return islem === 'liste' ? { ...D } : {};
  }
  async function vdYukle() {
    try { VD.d = await vdApi('liste'); VD.hata = ''; } catch (e) { VD.hata = e.message; }
    vdYenile();   // v2'de S.sekme 'ozet' kalır ama Videolar açık olabilir
    if (S.sekme === 'ozet') ciz();
  }
  const vdYenile = () => { if (SO.el && (SO.hesap === 'video' || !SO.hesap)) soCiz(); };
  const vdSoy = (t) => { VD.durum = t; vdYenile(); };
  // Silinsin mi diye sorulacak hamlar: 15 günü dolanlar; alan %80'i geçtiyse bütün hamlar (en eskiden)
  const vdDolu = () => !!(VD.d && VD.d.alan && VD.d.alan.toplam && VD.d.alan.dolu / VD.d.alan.toplam >= 0.8);
  const vdSor = () => (VD.d ? VD.d.dosyalar.filter((x) => x.tur === 'ham' && x.durum === 'tamam' && x.sor <= soBugun()) : []);

  // Bir parçayı gönderir; XHR: yükleme yüzdesi fetch'te yok
  const vdGonder = (oturum, govde, aralik, ilerle) => new Promise((ok, hata) => {
    const x = new XMLHttpRequest();
    x.open('PUT', oturum);
    x.setRequestHeader('Content-Range', aralik);
    if (ilerle) x.upload.onprogress = (e) => ilerle(e.loaded);
    x.onload = () => ok({ kod: x.status, aralik: x.getResponseHeader('Range') });
    x.onerror = x.ontimeout = () => hata(new Error('ag'));
    x.timeout = 10 * 60000;
    x.send(govde);
  });
  /* Kaldığı yerden sürer: önce Drive'a "kaç bayt sende?" diye sorar. Kopunca bekleyip aynı yerden dener.
     Döner: true = bitti, false = yükleme adresi ölmüş (yenisi alınmalı). */
  async function vdParcala(oturum, f, ilerle) {
    let yer = -1, kotu = 0;   // yer -1: Drive'daki yer bilinmiyor, sor
    for (;;) {
      let r;
      try {
        const son = Math.min(yer + VD_PARCA, f.size);
        r = yer < 0 || yer >= f.size ? await vdGonder(oturum, null, 'bytes */' + f.size)
          : await vdGonder(oturum, f.slice(yer, son), 'bytes ' + yer + '-' + (son - 1) + '/' + f.size, (b) => ilerle(Math.min(yer + b, f.size)));
      } catch (e) { r = { kod: 0 }; }
      if (r.kod === 200 || r.kod === 201) return true;
      if (r.kod === 308) {
        const m = /-(\d+)$/.exec(r.aralik || ''), yeni = m ? +m[1] + 1 : 0;
        if (yeni > yer) { yer = yeni; kotu = 0; ilerle(yer); continue; }
      } else if (r.kod >= 400 && r.kod < 500 && r.kod !== 408 && r.kod !== 429) return false;
      if (++kotu > 10) throw new Error('Bağlantı koptu. Aynı videoyu yeniden seç, kaldığı yerden sürer.');
      await vdBekle(Math.min(2 ** kotu, 30) * 1000);
      yer = -1;
    }
  }
  async function vdSec(kutu) {
    const f = [...kutu.files], tur = kutu.dataset.vdyuk, is_id = kutu.dataset.vdis || null;
    kutu.value = '';
    if (!f.length) return;
    let is_ad;
    if (!is_id) {
      is_ad = prompt('Bu çekime bir ad ver:', 'Çekim ' + soTarihKisa(soBugun()));
      if (is_ad === null) return;
    }
    const grup = { is_id, is_ad };   // aynı seçimdeki dosyalar tek işte toplanır
    VD.sira.push(...f.map((x) => ({ f: x, tur, grup })));
    if (!VD.yuk) vdSirala();
  }
  async function vdSirala() {
    let kilit = null, biten = 0;
    const kal = async () => { try { kilit = await navigator.wakeLock.request('screen'); } catch (e) { /* desteklemeyen cihaz: ekran kapanabilir */ } };
    const gorun = () => { if (!document.hidden) kal(); };   // ekran kilidi, sayfa gizlenince kendiliğinden düşer
    const uyar = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', uyar); document.addEventListener('visibilitychange', gorun); kal();
    const hatalar = []; let sonHazir = null;
    while (VD.sira.length) {
      const s = VD.sira.shift(), f = s.f;
      VD.yuk = { ad: f.name, oran: 0, kalan: VD.sira.length }; VD.durum = ''; vdYenile();
      try {
        const g = { is_id: s.grup.is_id, is_ad: s.grup.is_ad, tur: s.tur, ad: f.name, boyut: f.size, mime: f.type || (/\.mov$/i.test(f.name) ? 'video/quicktime' : 'video/mp4') };
        let o = await vdApi('basla', g);
        s.grup.is_id = o.is_id; VD.yuk.id = o.id;
        const ilerle = (b) => { VD.yuk.oran = Math.floor(b / f.size * 100); vdOran(); };
        if (DEMO) { for (let b = 0; b <= 10; b++) { ilerle(f.size * b / 10); await vdBekle(120); } }
        else if (!await vdParcala(o.oturum, f, ilerle)) {
          o = await vdApi('basla', { ...g, is_id: o.is_id, yeni: true });
          if (!await vdParcala(o.oturum, f, ilerle)) throw new Error('Drive yüklemeyi kabul etmedi.');
        }
        await vdApi('bitir', { id: o.id });
        biten++; if (s.tur === 'hazir') sonHazir = o.id;
      } catch (e) { hatalar.push(f.name + ': ' + e.message); }
    }
    VD.yuk = null;
    window.removeEventListener('beforeunload', uyar); document.removeEventListener('visibilitychange', gorun);
    if (kilit) kilit.release().catch(() => {});
    VD.durum = [biten ? biten + ' video Drive\'a yüklendi.' : '', ...hatalar].filter(Boolean).join(' ');
    await vdYukle();
    // Bitmiş video yüklenince metni hemen sorulur; kullanıcı başka yere geçtiyse araya girilmez
    const h = sonHazir && VD.d && VD.d.dosyalar.find((x) => x.id === sonHazir);
    if (h && !hatalar.length && SO.hesap === 'video' && SO.el.isConnected && !$('detayPerde')) vdIg(h);
  }
  function vdOran() {
    const e = $('vdOran'); if (!e) return;
    e.querySelector('i').style.width = VD.yuk.oran + '%'; e.querySelector('b').textContent = '%' + VD.yuk.oran;
    e.setAttribute('aria-valuenow', VD.yuk.oran);
  }
  async function vdIndir(d) {
    if (VD.indir) return bildir('Önce süren indirme bitsin.');
    if (!window.showSaveFilePicker || window.ReactNativeWebView) {   // telefon: küçük dosya bağlantıyla iner
      const r = await vdApi('indir', { id: d.id });
      location.href = r.adres;
      return bildir('İniyor. İndirilenler\'de bulursun.');
    }
    // Bilgisayar: doğrudan seçilen klasöre yazılır, belleği doldurmaz; koparsa kaldığı yerden sürer
    let hedef;
    try { hedef = await window.showSaveFilePicker({ suggestedName: d.ad }); } catch (e) { return; }   // vazgeçti
    VD.indir = { id: d.id, oran: 0 };
    const yaz = await hedef.createWritable();
    try {
      let k = await vdApi('indir', { id: d.id, dogrudan: true }), yer = 0, kotu = 0;
      while (yer < d.boyut) {
        try {
          const r = await fetch(k.adres, { headers: { Authorization: 'Bearer ' + k.anahtar, ...(yer ? { Range: 'bytes=' + yer + '-' } : {}) } });
          if (r.status !== (yer ? 206 : 200)) { const e = new Error('kod'); e.kod = r.status; throw e; }
          for (const o = r.body.getReader(); ;) {
            const { done, value } = await o.read();
            if (done) break;
            await yaz.write(value); yer += value.length; kotu = 0;
            const oran = Math.floor(yer / d.boyut * 100);
            if (oran !== VD.indir.oran) { VD.indir.oran = oran; const b = SO.el.querySelector('[data-vd="indir"][data-vid="' + d.id + '"]'); if (b) b.textContent = 'İniyor %' + oran; }
          }
        } catch (e) {
          if (e.name === 'QuotaExceededError') throw new Error('Bilgisayarda yer kalmadı.');
          if (++kotu > 8) throw new Error('İndirme koptu, yeniden dene.');
          await vdBekle(Math.min(2 ** kotu, 30) * 1000);
          if (e.kod === 401 || e.kod === 403) k = await vdApi('indir', { id: d.id, dogrudan: true });
        }
      }
      await yaz.close();
      vdSoy(d.ad + ' indirildi.');
    } catch (e) { await yaz.abort().catch(() => {}); throw e; }
    finally { VD.indir = null; vdYenile(); }
  }
  const vdLink = (d) => 'https://drive.google.com/file/d/' + encodeURIComponent(d.drive_id) + '/view';
  async function vdPaylas(d) {
    if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { return await navigator.share({ url: vdLink(d) }); } catch (e) { if (e.name === 'AbortError') return; } }
    navigator.clipboard.writeText(vdLink(d)).then(() => bildir('Link kopyalandı.'), () => prompt('Linki seçip kopyala:', vdLink(d)));
  }
  async function vdBas(b) {
    const is = b.dataset.vd, d = VD.d && VD.d.dosyalar.find((x) => x.id === b.dataset.vid);
    try {
      if (is === 'bagla') { location.href = (await vdApi('bagla')).adres; return; }
      if (is === 'yenile') return vdYukle();
      if (!d) return;
      if (is === 'indir') return await vdIndir(d);
      if (is === 'paylas') return await vdPaylas(d);
      if (is === 'ig') return vdIg(d);
      if (is === 'link') {
        if (!confirm('Bu videonun linki açılsın mı?\n\nLinke sahip olan herkes "' + d.ad + '" videosunu izleyip indirebilir. Ham çekimler ve diğer videolar görünmez. İstediğin an kapatabilirsin.')) return;
        b.disabled = true; await vdApi('link', { id: d.id, ac: true }); d.link = true; vdSoy('Link açıldı.');
      } else if (is === 'kapat') { b.disabled = true; await vdApi('link', { id: d.id, ac: false }); d.link = false; vdSoy('Link kapatıldı, artık açılmaz.'); }
      else if (is === 'ertele') { b.disabled = true; await vdApi('ertele', { id: d.id }); vdSoy('Tamam, 15 gün sonra yeniden sorulur.'); return vdYukle(); }
      else if (is === 'sil') {
        const bitmis = VD.d.dosyalar.some((x) => x.is_id === d.is_id && x.tur === 'hazir' && x.durum === 'tamam');
        if (!confirm('"' + d.ad + '" Drive\'dan KALICI silinsin mi? Geri alınamaz.' + (d.tur === 'ham' ? (bitmis ? '' : '\n\nDİKKAT: Bu işin bitmiş videosu henüz yüklenmemiş.') + '\n\nTelefonundaki asıl çekime dokunulmaz.' : d.link ? '\n\nVerdiğin link de çalışmaz olur.' : ''))) return;
        b.disabled = true; await vdApi('sil', { id: d.id }); vdSoy(d.ad + ' silindi.'); return vdYukle();
      }
    } catch (e) { vdSoy(e.message); }
  }
  /* Meta'nın paylaşma izni gelene kadar: telefonda paylaşım menüsü (Instagram'ı kullanıcı seçer), diğerlerinde indir + metni yapıştır.
     Kendiliğinden hiçbir şey paylaşılmaz. */
  function vdIg(d) {
    const p = pencere('<h3>Instagram\'a gönder</h3><div class="alt">' + esc(d.ad) + ', ' + vdBoy(d.boyut) + '</div>' +
      '<label class="ky-et" for="igMetin">Metin ve hashtag\'ler</label><textarea id="igMetin" class="ky-alan" rows="9" maxlength="2200" placeholder="Bu videoyu anlatan metin, altına hashtag\'ler">' + esc(d.metin || '') + '</textarea>' +
      '<div class="ig-alt"><span id="igDurum" role="status"></span><span id="igSay"></span></div>' +
      '<button class="btn yesil" id="igGit" style="margin-top:12px">Instagram\'a gönder</button>');
    const m = p.querySelector('#igMetin'), git = p.querySelector('#igGit'), yaz = (t) => { p.querySelector('#igDurum').textContent = t; };
    const say = () => { p.querySelector('#igSay').textContent = (m.value.match(/#[^\s#]+/g) || []).length + ' hashtag, ' + m.value.length + '/2200'; };
    const kaydet = async () => {
      if (m.value === (d.metin || '')) return;
      const v = m.value;
      try { await vdApi('metin', { id: d.id, metin: v }); d.metin = v; const y = VD.d.dosyalar.find((x) => x.id === d.id); if (y) y.metin = v; yaz('Metin kaydedildi'); vdYenile(); }
      catch (e) { yaz('Metin kaydedilemedi: ' + e.message); }
    };
    say(); m.oninput = say; m.onchange = kaydet;
    const telefon = matchMedia('(pointer:coarse)').matches && !!navigator.canShare && !window.ReactNativeWebView;
    let hazir = null;
    git.onclick = async () => {
      if (!m.value.trim() && !confirm('Metin boş. Yine de gönderilsin mi?')) return;
      const kopya = navigator.clipboard ? navigator.clipboard.writeText(m.value).then(() => true, () => false) : Promise.resolve(false);   // dokunma izni sürerken
      git.disabled = true;
      try {
        if (hazir) { try { await navigator.share({ files: [hazir] }); } catch (e) { if (e.name !== 'AbortError') throw new Error('Paylaşım menüsü açılamadı, "İndir" ile kaydedip Instagram\'dan ekle.'); } return; }
        const k = kaydet();
        if (!telefon) {
          const indi = vdIndir(d);
          yaz(await kopya ? 'Metin kopyalandı. Video inince Instagram\'da yeni gönderi aç, videoyu seç, metni yapıştır.' : 'Metni elle kopyala. Video inince Instagram\'da yeni gönderi aç.');
          await Promise.all([indi, k]); return;
        }
        if (d.boyut > 200 * 2 ** 20) throw new Error('Bu video telefondan göndermek için büyük (en çok 200 MB).');
        yaz('Video hazırlanıyor');
        const a = await vdApi('indir', { id: d.id, dogrudan: true }), r = await fetch(a.adres, { headers: { Authorization: 'Bearer ' + a.anahtar } });
        if (!r.ok) throw new Error('Video alınamadı, yeniden dene.');
        const parca = []; let boy = 0;
        for (const o = r.body.getReader(); ;) { const { done, value } = await o.read(); if (done) break; parca.push(value); boy += value.length; git.textContent = 'Hazırlanıyor %' + Math.floor(boy / d.boyut * 100); }
        if (boy !== d.boyut) throw new Error('Video yarım geldi, yeniden dene.');
        const f = new File(parca, d.ad, { type: /\.mov$/i.test(d.ad) ? 'video/quicktime' : 'video/mp4' });
        if (!navigator.canShare({ files: [f] })) throw new Error('Bu telefon videoyu doğrudan gönderemiyor. "İndir" ile kaydedip Instagram\'dan ekle.');
        hazir = f; await k;
        yaz(await kopya ? 'Metin kopyalandı. Açılan listeden Instagram\'ı seç, açıklamaya yapıştır.' : 'Açılan listeden Instagram\'ı seç.');
      } catch (e) { yaz(e.message); }
      finally { git.disabled = false; git.textContent = hazir ? 'Hazır, Instagram\'ı aç' : 'Instagram\'a gönder'; }
    };
  }
  function vdSatir(d) {
    const dg = (is, ad, ek) => '<button class="vd-d' + (ek || '') + '" data-vd="' + is + '" data-vid="' + esc(d.id) + '">' + ad + '</button>';
    const suruyor = VD.yuk && VD.yuk.id === d.id, soru = vdSor().includes(d);
    return '<div class="vd-dosya' + (soru ? ' soru' : '') + '"><div class="vd-ad"><b>' + esc(d.ad) + '</b><small>' + vdBoy(d.boyut) + ', ' + esc(soTarihKisa(String(d.eklenme).slice(0, 10))) + (d.link ? ', link açık' : '') + '</small>' + (d.metin ? '<p class="vd-metin">' + esc(d.metin) + '</p>' : '') + '</div>' +
      (d.durum !== 'tamam' ? (suruyor ? '<p class="vd-not">Yükleniyor</p>' : '<p class="vd-not">Yarım kaldı. Aynı videoyu yeniden seç, kaldığı yerden sürer.</p><div class="vd-ds">' + dg('sil', 'Sil', ' kirmizi') + '</div>')
        : (soru ? '<p class="vd-not">Bu ham video 15 gündür Drive\'da. Silinsin mi?</p>' : '') + '<div class="vd-ds">' +
          dg('indir', VD.indir && VD.indir.id === d.id ? 'İniyor %' + VD.indir.oran : 'İndir') +
          (d.tur === 'hazir' ? dg('ig', 'Instagram\'a gönder', ' ana') + (d.link ? dg('paylas', 'Linki gönder') + dg('kapat', 'Linki kapat') : dg('link', 'Link ver')) : '') +
          (soru ? dg('ertele', '15 gün daha kalsın') : '') + dg('sil', 'Sil', ' kirmizi') + '</div>') + '</div>';
  }
  const vdSecici = (yazi, tur, is_id, sinif) => '<label class="' + sinif + '" tabindex="0" role="button">' + yazi + '<input type="file" accept="video/*" multiple hidden data-vdyuk="' + tur + '"' + (is_id ? ' data-vdis="' + esc(is_id) + '"' : '') + '></label>';
  function vdCiz() {
    const d = VD.d;
    let h = '<div class="kart vd-ust"><button class="so-cik" data-hesapcik="1">‹ Sosyal</button><h2>Videolar</h2>';
    if (d && d.bagli) {
      const y = d.alan.toplam ? Math.round(d.alan.dolu / d.alan.toplam * 100) : 0;
      h += '<p>Ham çekimi telefondan yükle, bilgisayardan indir, kurgu bitince son halini aynı işe koy.</p>' + vdSecici('Ham video yükle', 'ham', null, 'btn yesil vd-yukle') +
        (d.alan.toplam ? '<div class="vd-alan' + (vdDolu() ? ' dolu' : '') + '"><span><i style="width:' + Math.min(y, 100) + '%"></i></span><small>Drive\'ın ' + vdBoy(d.alan.toplam) + ' alanından ' + vdBoy(d.alan.dolu) + ' dolu' + (vdDolu() ? '. Yer azaldı, bitmiş işlerin hamlarını silebilirsin.' : '') + '</small></div>' : '');
    }
    if (VD.yuk) h += '<div class="vd-yuk"><small>' + esc(VD.yuk.ad) + ' yükleniyor' + (VD.sira.length ? ', sırada ' + VD.sira.length + ' video var' : '') + '. Bu ekranı açık tut.</small><div id="vdOran" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + VD.yuk.oran + '" aria-label="Yükleme"><span><i style="width:' + VD.yuk.oran + '%"></i></span><b>%' + VD.yuk.oran + '</b></div></div>';
    if (VD.durum || VD.hata) h += '<p role="status" class="so-durum">' + esc(VD.durum || VD.hata) + '</p>';
    if (VD.hata) h += '<button class="btn" data-vd="yenile" style="margin-top:10px">Yeniden dene</button>';
    h += '</div>';
    if (!d) return h + (VD.hata ? '' : '<div class="kart so-bos">Yükleniyor…</div>');
    if (!d.bagli) h += '<div class="kart"><h2>Google Drive bağlı değil</h2><p>Bir kez bağlaman yeter. Açılan Google sayfasında Şoför Bey hesabını seçip izin ver. Kokpit yalnız kendi yüklediği videoları görür.</p><button class="btn yesil" data-vd="bagla">Google Drive\'a bağlan</button></div>';
    else if (!d.isler.length) h += '<div class="kart so-bos">Henüz video yok. İlk ham çekimini yukarıdan yükle.</div>';
    return h + d.isler.map((s) => {
      const l = d.dosyalar.filter((x) => x.is_id === s.id), ham = l.filter((x) => x.tur === 'ham'), son = l.filter((x) => x.tur === 'hazir');
      return '<section class="kart vd-is"><h2>' + esc(s.ad) + '</h2>' +
        '<h3>Bitmiş video</h3>' + (son.map(vdSatir).join('') || '<p class="vd-not">Kurgu bekleniyor</p>') + (d.bagli ? vdSecici(son.length ? 'Yeni sürüm yükle' : 'Bitmiş videoyu yükle', 'hazir', s.id, 'vd-d vd-ek') : '') +
        '<h3>Ham çekim</h3>' + (ham.map(vdSatir).join('') || '<p class="vd-not">Ham çekim silinmiş</p>') + (d.bagli ? vdSecici('Ham ekle', 'ham', s.id, 'vd-d vd-ek') : '') + '</section>';
    }).join('');
  }
  function vdGiris() {
    if (S.ekip.rol !== 'yonetici') return '';
    const d = VD.d, bekleyen = d ? d.isler.filter((s) => !d.dosyalar.some((x) => x.is_id === s.id && x.tur === 'hazir')).length : 0, sor = vdSor().length;
    return '<button class="kart vd-giris" data-hesap="video"><span><b>Videolar</b><small>' + (sor ? sor + ' ham video için karar bekleniyor' : bekleyen ? bekleyen + ' iş kurgu bekliyor' : 'Ham çekim yükle, indir, link ver') + '</small></span><i aria-hidden="true">›</i></button>';
  }
  const VD_DONUS = { baglandi: 'Google Drive bağlandı. Artık video yükleyebilirsin.', yanlishesap: 'Başka bir Google hesabı seçildi. Yeniden bağlan ve Şoför Bey hesabını seç.', vazgecildi: 'Google izni verilmedi, Drive bağlanmadı.', izinyok: 'Drive izni eksik kaldı. Yeniden bağlan ve izin kutusunu işaretle.', sure: 'Bağlanma süresi doldu, yeniden dene.' };
  function vdBasla() {
    if (S.ekip.rol !== 'yonetici') return;
    const k = new URLSearchParams(location.search).get('drive');
    if (Object.hasOwn(VD_DONUS, k || '')) { VD.durum = VD_DONUS[k]; SO.hesap = 'video'; history.replaceState(null, '', location.pathname); sekmeAc('sosyal'); }
    vdYukle();
  }

  /* ---------------- v3 Kayıtlar: arama + uygulama bildirimi ----------------
     Bölüm bir kez kurulur ve her çizimde yerine taşınır (panel sık yeniden çizilir; yazılan metin kaybolmasın). */
  const KY = { el: null, tur: 'hepsi', bekleyen: null, sonuc: null, hata: '', zamanlayici: null, hedef: 'sofor', uye: null };
  const KY_AD = { is: 'İş', ilan: 'İlan', uye: 'Üye' };
  const KY_HEDEF = { sofor: 'Şoförler', musteri: 'Müşteriler', tum: 'Tüm üyeler' };
  // Hazır bildirim metinleri (2026-12-22). Şimdilik formu doldurur; 'zaman' ileride otomatik gönderim için önerilen gün/saat.
  // Kural: esprili olabilir; kırıcı, ayrımcı, siyasi ya da korkutucu dil yok.
  const BILDIRIM_SABLON = [
    { ad: 'Çevirme', hedef: 'musteri', zaman: 'Cuma ve cumartesi 21:00', baslik: 'Çevirmeye değil, Şoför Bey\'e yakalan 🚓', mesaj: 'Bu akşam bir iki kadeh mi var? Direksiyonu bize bırak; seni de aracını da güvenle evine götürelim.' },
    { ad: 'Çok kaçırdın', hedef: 'musteri', zaman: 'Cumartesi 23:30', baslik: 'Bu gece biraz fazla mı kaçırdın? 🍷', mesaj: 'Dert etme, biz ayığız. Uygulamadan şoför çağır, aracınla birlikte seni evine bırakalım.' },
    { ad: 'Ehliyet', hedef: 'musteri', zaman: 'Perşembe 20:00', baslik: 'Ehliyetin cebinde kalsın 🪪', mesaj: 'Alkollü araç kullanmak ehliyetten ve paradan etmenin en kısa yolu. Bir dokunuşla Şoför Bey çağır, keyfin yarım kalmasın.' },
    { ad: 'Cuma akşamı', hedef: 'musteri', zaman: 'Cuma 18:00', baslik: 'Cuma akşamı planın hazır mı? 🎉', mesaj: 'Eğlence senden, dönüş yolu bizden. Gece dönüşün için şoförünü şimdiden ayırt.' },
    { ad: 'Rakı balık', hedef: 'musteri', zaman: 'Cumartesi 19:00', baslik: 'Rakı balık akşamı mı? 🐟', mesaj: 'Sofrada muhabbet uzasın, dönüşü hiç düşünme. Şoför Bey seni aracınla evine bırakır.' },
    { ad: 'Düğün, davet', hedef: 'musteri', zaman: 'Cumartesi 17:00', baslik: 'Düğün, davet, kutlama mı var? 💃', mesaj: 'Gönlünce eğlen, halaya da katıl. Dönüşte aracını Şoför Bey kullanır.' },
    { ad: 'Maç günü', hedef: 'musteri', zaman: 'Büyük maç günleri, maçtan 2 saat önce', baslik: 'Maç keyfi var, dönüş derdi yok ⚽', mesaj: 'Maçı arkadaşlarınla izle, golü doya doya kutla. Eve dönüşte direksiyon bizde.' },
    { ad: 'Seni bekleyenler', hedef: 'musteri', zaman: 'Pazar 19:00', baslik: 'Evde seni bekleyenler var ❤️', mesaj: 'Bir kadeh bile dikkati dağıtır. İçtiysen direksiyona geçme, Şoför Bey\'i çağır; sağ salim evde ol.' },
    { ad: 'Yılbaşı', hedef: 'musteri', zaman: '31 Aralık 18:00', baslik: 'Yılbaşı gecesi direksiyon bizde 🎄', mesaj: 'Yeni yıla güvenle gir. Gece dönüşün için şoförünü şimdiden ayırt; MEMNUNOLDUK koduyla %20 indirim seni bekliyor.' },
    { ad: 'Yılbaşı: erken ayırt', hedef: 'musteri', zaman: '20-26 Aralık 12:00', baslik: 'Yılbaşı gecesi şoförler erken doluyor ⏳', mesaj: 'Yılbaşı gecesi şoför talebi çok artar. Son güne bırakma; dönüş saatini seç, şoförünü şimdiden uygulamadan ayırt.' },
    { ad: 'Yılbaşı: yerini ayırt', hedef: 'musteri', zaman: '27 Aralık 19:00', baslik: 'Restoranı ayırttın, şoförünü de ayırt 🥂', mesaj: 'Masan hazırsa dönüşün de hazır olsun. Yılbaşı gecesi için Şoför Bey\'i şimdiden ayırt, gece yarısı beklemeden evine dön.' },
    { ad: 'Yılbaşı: son günler', hedef: 'musteri', zaman: '29 Aralık 12:00', baslik: 'Yılbaşına 2 gün kaldı, yerini kaptırma 🎆', mesaj: 'Yılbaşı gecesi için ayırtmalar hızla doluyor. Birkaç dokunuşla şoförünü ayırt, gece boyunca kafan rahat olsun.' },
    { ad: 'Yılbaşı: bugün son', hedef: 'musteri', zaman: '31 Aralık 12:00', baslik: 'Bu gece dönüşün belli mi? 🎄', mesaj: 'Akşam planın belli mi? Dönüşü şansa bırakma; yılbaşı gecesi şoförünü şimdi ayırt, yeni yıla güvenle gir.' },
    { ad: 'Şoför: hafta sonu', hedef: 'sofor', zaman: 'Cuma 17:00', baslik: 'Hafta sonu yoğunluğu geliyor 🚗', mesaj: 'Cuma ve cumartesi gecesi talepler artıyor. Uygulamayı açık tut, çevrimiçi ol, daha çok iş al.' },
    { ad: 'Şoför: teşekkür', hedef: 'sofor', zaman: 'Pazar 20:00', baslik: 'Emeğin için teşekkürler 🙏', mesaj: 'Bu hafta da misafirlerimizi güvenle evlerine ulaştırdın. Şoför Bey ailesi olarak teşekkür ederiz.' },
    { ad: 'Yorgunsun', hedef: 'musteri', zaman: 'Hafta içi 22:00', baslik: 'Göz kapakların ağır mı? 😴', mesaj: 'Uzun bir günün ardından yorgunken direksiyona geçme. Şoför Bey gelsin, sen arka koltukta dinlen.' },
    { ad: 'İş yemeği', hedef: 'musteri', zaman: 'Çarşamba 19:30', baslik: 'İş yemeği uzadı mı? 🍽️', mesaj: 'Toplantı sofraya taşındıysa dönüşü dert etme. Şoför Bey aracınla seni evine ya da oteline bırakır.' },
    { ad: 'Doğum günü', hedef: 'musteri', zaman: 'Cumartesi 18:00', baslik: 'Pastayı sen kes, gerisini bize bırak 🎂', mesaj: 'Doğum günü kutlamasında doyasıya eğlen; eve dönüşte aracını Şoför Bey kullanır.' },
    { ad: 'Yağmurlu gece', hedef: 'musteri', zaman: 'Yağmurlu akşamlar 20:00', baslik: 'Yağmur, gece, bir de kadeh… ☔', mesaj: 'Kaygan yolda gece sürüşü zaten zor. İçtiysen hiç deneme; Şoför Bey kapına gelsin.' },
    { ad: 'Arkadaş grubu', hedef: 'musteri', zaman: 'Cuma 20:00', baslik: 'Bu gece grubun şoförü sen olma 🙌', mesaj: 'Herkes eğlenirken birinin kenarda kalmasına gerek yok. Şoför Bey çağır, bütün grup gönül rahatlığıyla kutlasın.' },
    { ad: 'Doktor dedi ki', hedef: 'musteri', zaman: 'Hafta içi 10:00', baslik: 'Doktor "bugün araç kullanma" mı dedi? 🏥', mesaj: 'Diş, göz ya da küçük bir işlemden sonra direksiyona geçmek riskli. Şoför Bey aracınla seni evine götürür.' },
    { ad: 'Konser', hedef: 'musteri', zaman: 'Cumartesi 18:00', baslik: 'Konser çıkışında direksiyon derdi yok 🎶', mesaj: 'Şarkılara eşlik et, sesin kısılsın. Çıkışta aracını Şoför Bey alır, seni evine bırakır.' },
    { ad: 'Görüşün', hedef: 'musteri', zaman: 'Pazartesi 12:00', baslik: 'Bizi nasıl buldun? ⭐', mesaj: 'Görüşlerin bizim için değerli. Bir önerin ya da şikâyetin varsa uygulamadaki destek bölümünden bize yaz.' },
    { ad: 'Şoför: güvenli sürüş', hedef: 'sofor', zaman: 'Pazartesi 09:00', baslik: 'Yavaş git, güvenle var 🛣️', mesaj: 'Misafirimizin aracı ve canı sana emanet. Hız sınırlarına uy, acele etme; güvenli sürüş en iyi referanstır.' },
    { ad: 'Şoför: belgeler', hedef: 'sofor', zaman: 'Her ayın 1\'i 10:00', baslik: 'Belgelerin güncel mi? 📄', mesaj: 'Ehliyetinin ve belgelerinin süresini kontrol et. Yenilenmesi gerekenleri uygulamadan yükle, iş almaya ara verme.' }
  ];
  function kayitKur() {
    if (KY.el) return KY.el;
    const el = document.createElement('div');
    el.id = 'kayitBolum';
    const yonetici = S.ekip && S.ekip.rol === 'yonetici';
    el.innerHTML =
      '<div class="kart"><h2>Kayıtlarda ara</h2>' +
      '<form class="ky-ara" id="kyForm" autocomplete="off"><input id="kyQ" type="search" maxlength="60" placeholder="Ad, telefon ya da iş no" aria-label="Kayıtlarda ara">' +
      '<button class="btn yesil" id="kyAra" type="submit">Ara</button></form>' +
      '<div class="ky-cipler" id="kyCip">' + [['hepsi', 'Hepsi'], ['is', 'İşler'], ['ilan', 'İlanlar'], ['uye', 'Üyeler']].map((c) =>
        '<button type="button" class="ky-cip" data-kt="' + c[0] + '" aria-pressed="' + (c[0] === KY.tur) + '">' + c[1] + '</button>').join('') + '</div>' +
      '<div id="kySonuc"><div class="bos">Telefonun son hanelerini, müşteri adını ya da iş numarasını yaz. Aramayı açık bilgisayardaki eklenti yapar, birkaç saniye sürer.</div></div></div>' +
      (yonetici
        ? '<div class="kart" id="kyBildirim"><h2>Uygulama bildirimi gönder</h2>' +
          '<label class="ky-et">Hazır metinler</label><div class="ky-cipler" id="kySablon">' +
          BILDIRIM_SABLON.map((s, i) => '<button type="button" class="ky-cip" data-ks="' + i + '" aria-pressed="false">' + esc(s.ad) + '</button>').join('') + '</div>' +
          '<small class="alt" id="kyZaman">Birine dokun, başlık ve mesaj dolsun; istersen değiştirip gönder.</small>' +
          '<label class="ky-et">Kime</label><div class="ky-cipler" id="kyHedef"></div>' +
          '<label class="ky-et" for="kyBas">Başlık</label><input id="kyBas" class="ky-alan" maxlength="120">' +
          '<label class="ky-et" for="kyMsj">Mesaj</label><textarea id="kyMsj" class="ky-alan" maxlength="1000" rows="4"></textarea>' +
          '<label class="ky-et">Telefonda böyle görünecek</label><div class="ky-onizle"><img src="' + ADMIN + 'static/img/ikon.png" alt=""><div><b id="kyOb">Başlık</b><span id="kyOm"></span></div></div>' +
          '<button class="btn yesil" id="kyGonder" style="margin-top:12px">Gönder</button>' +
          '<p class="alt" style="margin-top:8px">Bildirimi açık bilgisayardaki eklenti gönderir. Gönderilen bildirim geri alınamaz.</p></div>'
        : '');
    KY.el = el;
    KY.bk = el.querySelector('#kyBildirim');   // bildirim kartı: Kayıtlar ya da Destek sekmesine taşınır
    el.querySelector('#kyForm').onsubmit = (e) => { e.preventDefault(); kayitAra(); };
    el.querySelector('#kyCip').onclick = (e) => {
      const b = e.target.closest('[data-kt]');
      if (!b) return;
      KY.tur = b.dataset.kt;
      el.querySelectorAll('#kyCip [data-kt]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      if (KY.sonuc) kayitSonucCiz();
    };
    el.querySelector('#kySonuc').onclick = (e) => { const s = e.target.closest('[data-ky]'); if (s) kayitDetay(KY.sonuc.kayitlar[+s.dataset.ky]); };
    if (yonetici) {
      const on = () => { KY.bk.querySelector('#kyOb').textContent = KY.bk.querySelector('#kyBas').value.trim() || 'Başlık'; KY.bk.querySelector('#kyOm').textContent = KY.bk.querySelector('#kyMsj').value.trim(); };
      KY.bk.querySelector('#kyBas').oninput = on;
      KY.bk.querySelector('#kyMsj').oninput = on;
      KY.bk.querySelector('#kySablon').onclick = (e) => {
        const b = e.target.closest('[data-ks]');
        if (!b) return;
        const s = BILDIRIM_SABLON[+b.dataset.ks];
        KY.bk.querySelector('#kyBas').value = s.baslik;
        KY.bk.querySelector('#kyMsj').value = s.mesaj;
        KY.bk.querySelectorAll('#kySablon [data-ks]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        KY.bk.querySelector('#kyZaman').textContent = 'Önerilen gönderim: ' + s.zaman + ' · ' + KY_HEDEF[s.hedef];
        KY.hedef = s.hedef;
        KY.uye = null;
        kayitHedefCiz();
        on();
      };
      KY.bk.querySelector('#kyHedef').onclick = (e) => {
        const b = e.target.closest('[data-kh]');
        if (!b) return;
        KY.hedef = b.dataset.kh;
        if (KY.hedef !== 'uye') KY.uye = null;
        kayitHedefCiz();
      };
      el.querySelector('#kyGonder').onclick = kayitBildirimGonder;
      kayitHedefCiz();
    }
    return el;
  }
  function kayitHedefCiz() {
    const h = KY.bk && KY.bk.querySelector('#kyHedef');
    if (!h) return;
    const l = Object.keys(KY_HEDEF).map((k) => [k, KY_HEDEF[k]]);
    if (KY.uye) l.push(['uye', KY.uye.ad + ' (#' + KY.uye.no + ')']);
    h.innerHTML = l.map((c) => '<button type="button" class="ky-cip" data-kh="' + c[0] + '" aria-pressed="' + (c[0] === KY.hedef) + '">' + esc(c[1]) + '</button>').join('');
  }
  async function kayitAra() {
    const q = KY.el.querySelector('#kyQ').value.trim();
    if (q.length < 2) { bildir('En az 2 harf ya da rakam yaz.'); return; }
    KY.hata = '';
    const kut = KY.el.querySelector('#kySonuc');
    kut.innerHTML = '<div class="bos">Aranıyor…</div>';
    KY.el.querySelector('#kyAra').disabled = true;
    const bitir = () => { KY.el.querySelector('#kyAra').disabled = false; clearTimeout(KY.zamanlayici); KY.bekleyen = null; };
    if (DEMO) {
      setTimeout(() => { bitir(); KY.sonuc = demoKayit(q); kayitSonucCiz(); }, 700);
      return;
    }
    const { data, error } = await S.db.from('komutlar').insert({ kim: S.ekip.ad, tur: 'ara', ilan_tipi: 'hepsi', metin: q }).select('id').single();
    if (error) { bitir(); kut.innerHTML = '<div class="bos">Arama gönderilemedi: ' + esc(error.message) + '</div>'; return; }
    KY.bekleyen = data.id;
    KY.zamanlayici = setTimeout(() => {
      if (KY.bekleyen !== data.id) return;
      bitir();
      kut.innerHTML = '<div class="bos">Bilgisayardan 45 saniyedir cevap gelmedi. Operasyon Merkezi\'nin açık olduğu bir bilgisayar gerekiyor; açınca arama kendiliğinden yapılır.</div>';
    }, 45000);
  }
  // komutlar değişince çağrılır: bekleyen arama bittiyse sonucu oku
  async function kayitKontrol() {
    if (!KY.bekleyen) return;
    const id = KY.bekleyen;
    // Son 10 komutun dışına düşmüş olabilir; doğrudan id ile sorulur
    const { data: k } = await S.db.from('komutlar').select('durum,mesaj,veri').eq('id', id).maybeSingle();
    if (!k || k.durum === 'bekliyor' || KY.bekleyen !== id) return;
    KY.bekleyen = null;
    clearTimeout(KY.zamanlayici);
    if (KY.el) KY.el.querySelector('#kyAra').disabled = false;
    if (k.durum === 'hata') { KY.el.querySelector('#kySonuc').innerHTML = '<div class="bos">Aranamadı: ' + esc(k.mesaj || 'bilinmeyen hata') + '</div>'; return; }
    KY.sonuc = k.veri || { kayitlar: [] };
    kayitSonucCiz();
  }
  function kucukTr(s) { return String(s || '').toLocaleLowerCase('tr-TR'); }
  function vurgu(s, q) {
    s = String(s || '');
    const i = q ? kucukTr(s).indexOf(kucukTr(q)) : -1;
    return i < 0 ? esc(s) : esc(s.slice(0, i)) + '<mark>' + esc(s.slice(i, i + q.length)) + '</mark>' + esc(s.slice(i + q.length));
  }
  function kayitSonucCiz() {
    const r = KY.sonuc, kut = KY.el.querySelector('#kySonuc');
    const l = (r.kayitlar || []).map((x, i) => [x, i]).filter((p) => Object.hasOwn(KY_AD, p[0].t) && (KY.tur === 'hepsi' || p[0].t === KY.tur));
    if (!l.length) {
      kut.innerHTML = '<div class="bos">"' + esc(r.q || '') + '" için ' + (KY.tur === 'hepsi' ? '' : KY_AD[KY.tur].toLocaleLowerCase('tr-TR') + ' ') + 'kayıt yok. Telefonu başında 0 olmadan, iş numarasını # olmadan yazmayı dene.</div>';
      return;
    }
    kut.innerHTML = '<div class="alt" style="margin:2px 0 4px">' + l.length + ' kayıt' + (r.at ? ' · ' + once(r.at) + ' arandı' : '') + '</div>' + l.map(([x, i]) => {
      const alt = x.t === 'uye' ? [x.tip, x.tel].filter(Boolean).join(' · ') : [x.nereden, x.nereye].filter(Boolean).join(' › ');
      return '<button class="ky-sonuc" data-ky="' + i + '"><span class="ky-tur ky-' + x.t + '">' + KY_AD[x.t] + '</span><span class="ky-ic"><b>' + vurgu(x.ad || '—', r.q) + '</b>' +
        '<small>#' + vurgu(x.no, r.q) + (alt ? ' · ' + vurgu(alt, r.q) : '') + '</small>' + (x.durum ? '<em class="ky-durum' + (/İptal|Pasif/.test(x.durum) ? ' kapali' : '') + '">' + esc(x.durum) + '</em>' : '') + '</span>' +
        '<span class="ky-sag">' + (x.tutar ? '<b>' + esc(x.tutar.replace(/\.(\d\d) ₺$/, ',$1 ₺')) + '</b>' : '') + esc(x.tarih || '') + '</span></button>';
    }).join('');
  }
  function kayitDetay(x) {
    if (!x) return;
    let h = '<h3>' + esc(x.ad || '—') + '</h3><div class="alt">' + KY_AD[x.t] + ' #' + esc(x.no) + (x.tip ? ' · ' + esc(x.tip) : '') + (x.durum ? ' · ' + esc(x.durum) : '') + '</div>';
    if (x.tel) h += bilgi('Telefon', '<a href="tel:' + esc(x.tel.replace(/\s/g, '')) + '">' + esc(x.tel) + '</a>');
    if (x.sofor) h += bilgi('Şoför', esc(x.sofor));
    if (x.nereden) h += bilgi('Güzergâh', esc(x.nereden) + (x.nereye ? ' › ' + esc(x.nereye) : ''));
    if (x.tutar) h += bilgi('Tutar', esc(x.tutar));
    if (x.tarih) h += bilgi(x.t === 'uye' ? 'Kayıt' : 'Tarih', esc(x.tarih));
    if (/^\/admin\//.test(x.link || '')) h += '<a class="btn" style="display:block;text-align:center;text-decoration:none;margin-top:10px" href="' + ADMIN + esc(x.link.slice(1)) + '" target="_blank" rel="noopener">Sitede aç</a>';
    if (x.t === 'uye' && KY.bk) h += '<button class="btn yesil" id="kyUyeBil" style="margin-top:10px">Bu kişiye bildirim yaz</button>';
    const p = pencere(h);
    const b = $('kyUyeBil');
    if (b) b.onclick = () => {
      p.remove();
      KY.uye = { no: x.no, ad: x.ad };
      KY.hedef = 'uye';
      kayitHedefCiz();
      KY.bk.scrollIntoView({ behavior: 'smooth' });
      KY.bk.querySelector('#kyBas').focus();
    };
  }
  function kayitBildirimGonder() {
    const bas = KY.bk.querySelector('#kyBas').value.trim(), msj = KY.bk.querySelector('#kyMsj').value.trim();
    if (!bas || !msj) { bildir('Başlık ve mesaj boş olamaz.'); return; }
    const kime = KY.hedef === 'uye' && KY.uye ? KY.uye.ad + ' (#' + KY.uye.no + ')' : KY_HEDEF[KY.hedef];
    if (!confirm('"' + bas + '" bildirimi şu kişilere gönderilsin mi?\n\n' + kime + '\n\nGönderilen bildirim geri alınamaz.')) return;
    const b = KY.bk.querySelector('#kyGonder');
    komutGonder({ tur: 'bildirim', ilan_tipi: KY.hedef, ilan_id: KY.hedef === 'uye' && KY.uye ? String(KY.uye.no) : null, metin: bas + '\n' + msj }, b, kime);
    KY.bk.querySelector('#kyBas').value = '';
    KY.bk.querySelector('#kyMsj').value = '';
    KY.bk.querySelector('#kyOb').textContent = 'Başlık';
    KY.bk.querySelector('#kyOm').textContent = '';
    setTimeout(() => { b.disabled = false; }, 3000);
  }
  function demoKayit(q) {
    const l = [
      { t: 'is', no: '48213', tip: 'Anlık', ad: 'Yıldız Kaya', tel: '+90 5321234107', sofor: 'Kerem Aydın', nereden: 'Aydın / Kuşadası', nereye: 'İzmir / Adnan Menderes', tutar: '1450.00 ₺', durum: 'Tamamlandı', tarih: '22.11.2026 09:12', link: '/admin/isler/48213' },
      { t: 'is', no: '48190', tip: 'Planlı', ad: 'Ahmet Yılmaz', tel: '+90 5059876543', sofor: '', nereden: 'Aydın / Söke', nereye: 'Aydın / Kuşadası', tutar: '620.00 ₺', durum: 'İptal Edildi', tarih: '21.11.2026 18:40', link: '/admin/isler/48190' },
      { t: 'ilan', no: '9921', tip: 'Planlı', ad: 'Yıldırım Turizm', tel: '+90 5441112233', nereden: 'Aydın / Kuşadası', nereye: 'İzmir / Adnan Menderes', tutar: '2100.00 ₺', durum: 'Aktif', tarih: '23.11.2026 07:30', link: '/admin/ilanlar/planli/9921' },
      { t: 'uye', no: '246', ad: 'Selin Yıldız', tel: '+90 5324410700', tip: 'Üye', durum: 'Aktif', tarih: '20.11.2026 11:07', link: '/admin/uyeler/246' },
      { t: 'uye', no: '187', ad: 'Kerem Aydın', tel: '+90 5051230000', tip: 'Şoför', durum: 'Aktif', tarih: '18.11.2026 22:53', link: '/admin/uyeler/187' }
    ].filter((x) => kucukTr(Object.values(x).join(' ')).includes(kucukTr(q)));
    return { q, tur: 'hepsi', at: Date.now(), kayitlar: l };
  }

  /* ---------------- hata kaydı (2026-11-23): paneldeki hatalar buluta (hata_kayit) ---------------- */
  // Giriş yapılmadan olan hatalar sırada bekler; aynı hata 10 dk'da bir, oturum başına en fazla 20 kez gönderilir.
  const HATA = { sira: [], son: {}, sayi: 0 };
  function hataYakala(mesaj, yer) {
    mesaj = String(mesaj || '').slice(0, 500);
    if (!mesaj || /ResizeObserver loop|^Script error\.?$/i.test(mesaj)) return;
    const k = mesaj + '|' + (yer || ''), n = Date.now();
    if (HATA.son[k] && n - HATA.son[k] < 600000) return;
    HATA.son[k] = n;
    if (HATA.sira.length < 10) HATA.sira.push({ mesaj, yer: String(yer || '').slice(0, 300) });
    hataGonder();
  }
  async function hataGonder() {
    if (DEMO || !S.db || !S.ekip || !HATA.sira.length) return;
    const cihaz = cihazBilgi();
    while (HATA.sira.length && HATA.sayi < 20) {
      const h = HATA.sira.shift(); HATA.sayi++;
      try { await S.db.rpc('hata_yaz', { veri: Object.assign(h, { surum: PANEL_V, cihaz: cihaz.cihaz + (cihaz.uygulama_surum ? ' ' + cihaz.uygulama_surum : '') }) }); } catch (e) { /* hata kaydı hatası sessiz kalır */ }
    }
  }
  window.addEventListener('error', (e) => {
    if (e.filename && !/app\.js|index\.html|kokpit/.test(e.filename)) return;   // tarayıcı eklentilerinin hataları değil
    hataYakala(e.message, (e.filename || '').replace(/^.*\//, '').replace(/\?.*$/, '') + ':' + (e.lineno || 0));
  });
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason || {};
    hataYakala('Söz tutulmadı: ' + (r.message || r), String(r.stack || '').split('\n')[1] || '');
  });

  /* ---------------- v3: kim hangi cihazda, hangi sürümle (cihaz_izi) ---------------- */
  const PANEL_V = ((document.querySelector('script[src*="app.js?v="]') || {}).src || '').replace(/.*v=/, '') || 'uygulama içi kopya';
  function cihazBilgi() {
    const ua = navigator.userAgent, tek = !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches));
    const ap = ua.match(/SBKokpit\/([\w.?-]+)/);
    const cihaz = window.ReactNativeWebView ? 'Android uygulama' : /iPhone|iPad/.test(ua) ? (tek ? 'iPhone ana ekran' : 'iPhone tarayıcı')
      : /Android/.test(ua) ? (tek ? 'Android ana ekran' : 'Android tarayıcı') : 'Bilgisayar';
    return { cihaz, uygulama_surum: ap ? ap[1].replace(/-(\d+)$/, ' (kod $1)') : (window.ReactNativeWebView ? '1.5.0 veya eski' : null) };
  }
  async function cihazIzi() {
    if (!S.ekip) return;
    hataGonder();   // girişten önce biriken hatalar
    if (DEMO) {
      const n = Date.now();
      S.cihazlar = [
        { kim: 'Burhan', cihaz: 'Android uygulama', panel_surum: PANEL_V, uygulama_surum: '1.5.0 (kod 6)', son_gorulme: new Date(n - 60000).toISOString() },
        { kim: 'Hakan', cihaz: 'iPhone ana ekran', panel_surum: PANEL_V, uygulama_surum: null, son_gorulme: new Date(n - 3 * 3600000).toISOString() },
        { kim: 'Cio', cihaz: 'iPhone tarayıcı', panel_surum: '20261120a', uygulama_surum: null, son_gorulme: new Date(n - 4 * 86400000).toISOString() }
      ];
      return;
    }
    const b = cihazBilgi();
    await S.db.from('cihaz_izi').upsert({ kim: S.ekip.ad, cihaz: b.cihaz, panel_surum: PANEL_V, uygulama_surum: b.uygulama_surum, son_gorulme: new Date().toISOString() }, { onConflict: 'kim,cihaz' });
    const { data } = await S.db.from('cihaz_izi').select('kim,cihaz,panel_surum,uygulama_surum,son_gorulme').order('son_gorulme', { ascending: false });
    S.cihazlar = data || [];
    if (S.sekme === 'karne') ciz();
  }
  // Rapor sekmesindeki "Ekip cihazları" kartı: eski panel sürümü ya da 3 günden uzun açılmamışsa sarı
  function cihazKarti() {
    const eskiGun = 3 * 86400000;
    // Aynı kişinin daha yeni bir cihazı varsa 3 günden eski satırı gösterme (Cio bugün girmişken "14 gün önce" görünüyordu)
    const l = (S.cihazlar || []).filter((c, i, a) => !(Date.now() - Date.parse(c.son_gorulme) > eskiGun &&
      a.some((y) => y.kim === c.kim && Date.parse(y.son_gorulme) > Date.parse(c.son_gorulme))));
    if (!l.length) return '';
    return '<div class="kart"><h2>Ekip cihazları <span>panel ' + esc(PANEL_V) + '</span></h2>' + l.map((c) => {
      const yas = Date.now() - Date.parse(c.son_gorulme);
      const eski = (c.panel_surum && c.panel_surum !== PANEL_V && c.panel_surum !== 'uygulama içi kopya') || yas > eskiGun;
      return '<div class="sf"><span class="nokta" style="background:' + (eski ? 'var(--sari)' : 'var(--yesil)') + '"></span><div class="ad">' + esc(c.kim) +
        '<small>' + esc(c.cihaz) + (c.uygulama_surum ? ' · uygulama ' + esc(c.uygulama_surum) : '') + ' · panel ' + esc(c.panel_surum || '?') + '</small>' +
        '<small style="color:' + (yas > eskiGun ? 'var(--sari)' : 'var(--soluk)') + '">Son açılış ' + once(c.son_gorulme) + '</small></div></div>';
    }).join('') + '</div>';
  }

  /* ---------------- bulut işlemleri ---------------- */
  async function ekipYukle() {
    const { data, error } = await S.db.rpc('ekip_listesi');
    if (error) { bildir('Ekip okunamadı: ' + error.message); return; }
    S.ekipListe = data || [];
    ciz();
  }
  async function komutGonder(k, btn, ad) {
    if (btn) btn.disabled = true;
    if (DEMO) {
      S.komutlar.unshift(Object.assign({ id: Date.now(), kim: 'Demo', durum: 'tamam', olusturma: new Date().toISOString() }, k));
      bildir(k.tur === 'ata' ? ad + ' atandı (demo)' : 'Gönderildi (demo)');
      ciz();
      return;
    }
    const kayit = Object.assign({ kim: S.ekip.ad }, k);
    const { error } = await S.db.from('komutlar').insert(kayit);
    // 23505: komut_tek dizini (aynı işe ikinci bekleyen komut)
    if (error) { bildir(error.code === '23505' ? 'Bu iş için zaten bekleyen bir komut var' : 'Gönderilemedi: ' + error.message); if (btn) btn.disabled = false; return; }
    bildir(k.tur === 'ata' ? ad + ' için atama gönderildi, bilgisayar yapıyor…' : k.tur === 'bildirim' ? ad + ' için bildirim sıraya alındı, bilgisayar gönderiyor…' : k.tur === 'destek_cevap' ? ad + ' için cevap gönderiliyor…' : k.tur === 'hesap_karar' ? ad + ': ' + (k.metin === 'pasife_al' ? 'hesap pasife alınıyor' : 'talep reddediliyor') + ', bilgisayar yapıyor…' : k.tur === 'ehliyet_karar' ? ad + ': ehliyet ' + (k.metin === 'onayla' ? 'onaylanıyor' : 'reddediliyor') + ', bilgisayar yapıyor…' : k.tur === 'kampanya' ? ad + ': kampanya isteği gönderildi, bilgisayar siteye yazıyor…' : k.tur === 'sos_durum' ? ad + ': "' + k.metin + '" gönderildi, bilgisayar yapıyor…' : k.tur === 'gordum' ? 'Alarm susturuluyor…' : 'Ekibe bildirildi');
    if (Date.now() - S.guncelleme > C.bayatSn * 1000) bildir('Uyarı: şu an veri gelmiyor, işlemi yapacak açık bilgisayar olmayabilir.');
    komutlariYukle();
  }
  async function durumYukle() {
    const { data, error } = await S.db.from('durum').select('veri,kaynak,guncelleme').eq('id', 1).maybeSingle();
    if (error) { bildir('Veri okunamadı: ' + error.message); return; }
    if (data) { S.durum = data.veri; S.guncelleme = data.veri && data.veri.at ? Math.min(Date.parse(data.guncelleme), Date.now()) : 0; }
    ciz();
  }
  async function komutlariYukle() {
    // veri (arama sonucu, büyük) listede kullanılmaz; yalnızca kayitKontrol id ile okur
    const { data } = await S.db.from('komutlar').select('id,tur,ilan_tipi,ilan_id,sofor_id,kim,durum,mesaj,olusturma,bitis,metin').order('olusturma', { ascending: false }).limit(10);
    const once = S.komutlar;
    S.komutlar = data || [];
    // Benim attığım komutun sonucu geldiyse haber ver
    S.komutlar.forEach((k) => {
      const eski = once.find((o) => o.id === k.id);
      if (eski && eski.durum === 'bekliyor' && k.durum !== 'bekliyor' && k.kim === S.ekip.ad) {
        if (k.tur !== 'ara') bildir(k.durum === 'tamam' ? (k.mesaj || 'Tamamlandı') : 'Yapılamadı' + (k.mesaj ? ': ' + k.mesaj : ''));
      }
    });
    ciz();
    kayitKontrol();
  }
  let basladi = false;
  let KURTARMA = false;
  async function basla() {
    if (KURTARMA) { cizGiris('yenisifre'); KURTARMA = false; return; }
    const { data } = await S.db.auth.getSession();
    if (!data.session) { cizGiris('giris'); return; }
    if (basladi) return;
    basladi = true;
    if (location.hash) history.replaceState(null, '', location.origin + location.pathname);
    S.kul = data.session.user;
    const { data: ek } = await S.db.from('ekip').select('ad,rol').maybeSingle();
    if (!ek) {
      $('uygulama').innerHTML = '<div class="giris"><img class="logo" src="' + LOGO + '" alt="Şoför Bey"><h1>Yetki yok</h1><p>' + esc(S.kul.email) +
        ' ekip listesinde değil. Yöneticiden eklenmeyi isteyin.</p><button class="btn" id="cikis2">Çıkış</button></div>';
      $('cikis2').onclick = cikisYap;
      return;
    }
    S.ekip = ek;
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify({ tip: 'kim', ad: ek.ad }));   // APK 1.10.2: izleyen telefon adıyla görünsün
    await durumYukle();
    await komutlariYukle();
    cihazIzi().catch(() => { /* kayıt yazılamazsa panel yine çalışır */ });
    setInterval(() => { if (!document.hidden) cihazIzi().catch(() => {}); }, 10 * 60000);
    await tikleriYukle();
    karneYukle();
    if (location.hash === '#karne') setTimeout(karneAc, 800);
    bildirimDurum().then((d) => { S.bildirim = d; ciz(); });
    cihazAnahtar().catch(() => {});
    S.db.channel('kokpit')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'basvuru_takip' }, () => tikleriYukle())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'karne_okuma' }, () => karneYukle())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'durum' }, (p) => {
        if (p.new && p.new.veri) { S.durum = p.new.veri; S.guncelleme = Math.min(Date.parse(p.new.guncelleme), Date.now()); ciz(); }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'komutlar' }, () => komutlariYukle())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sosyal_kuyruk' }, () => soYukle())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ofis_gorev' }, () => { if (OF.el) ofYukle(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ofis_durum' }, () => { if (OF.el) ofYukle(); })
      .subscribe();
    soYukle();
    vdBasla();
    // Canlı bağlantı koparsa diye yedek yenileme + süreleri güncel tut
    setInterval(() => { if (!document.hidden) durumYukle(); }, 20000);
    setInterval(() => { if (!document.hidden) komutlariYukle(); }, 15000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { durumYukle(); komutlariYukle(); } });
  }

  /* ---------------- demo ---------------- */
  function demo() {
    const n = Date.now(), dk = 60000;
    S.ekip = { ad: 'Demo', rol: 'yonetici' };
    cihazIzi();
    S.guncelleme = n - 8000;
    S.durum = {
      v: 1, at: n - 8000, merkez: 'Ofis bilgisayarı', sayfa: 'atama', esikler: { soft: 3, alarm: 5, acil: 10 },
      sos: [{ id: 12, is_id: 345, durum: 'Aktif', zaman: n - 4 * dk, bildiren: 'Ayşe K.', bildiren_tel: '+905550000009', kullanici_tipi: 'Üye', musteri: 'Ayşe K.', musteri_tel: '+905550000009', sofor: 'Ali K.', sofor_tel: '+905550000002', neden: 'Araç arızalandı', enlem: 37.9, boylam: 27.3 }],
      isler: [{ id: 345, durum: 'Yolculukta', musteri: 'Ayşe K.', musteri_tel: '+905550000009', sofor: 'Ali K.', sofor_tel: '+905550000002', sofor_id: 2, tutar: '950', nereden: { ilce: 'Kuşadası', il: 'Aydın' }, nereye: { ilce: 'Selçuk', il: 'İzmir' } }],
      rezervasyonlar: [
        { id: 77, zaman: n + 90 * dk, musteri: 'Can T.', sofor_id: null, sofor: '', tutar: '1200', odeme: 'Nakit', nereden: { ilce: 'Kuşadası', il: 'Aydın', adres: 'Kuşadası, Aydın, Türkiye' }, nereye: { ilce: 'Kuşadası', il: 'Aydın', adres: 'Davutlar, 09430 Kuşadası/Aydın, Türkiye' } },
        { id: 78, zaman: n + 26 * 60 * dk, musteri: 'Ece D.', sofor_id: 1, sofor: 'Mehmet Y.', tutar: '800', odeme: 'Kredi Kartı', nereden: { ilce: 'Kuşadası' }, nereye: { ilce: 'Söke' } }
      ],
      talepler: [
        { tip: 'anlik', id: 153, olusma: n - 11 * dk, nereden: { ilce: 'Kuşadası', il: 'Aydın', enlem: 37.8575, boylam: 27.261 }, nereye: { ilce: 'Adnan Menderes Havalimanı', il: 'İzmir' }, tutar: '1.850' },
        { tip: 'anlik', id: 154, olusma: n - 6 * dk, nereden: { ilce: 'Selçuk', il: 'İzmir', enlem: 37.95, boylam: 27.37 }, nereye: { ilce: 'Kuşadası Limanı', il: 'Aydın' } },
        { tip: 'anlik', id: 150, olusma: n - 25 * dk, nereden: { ilce: 'Davutlar' }, nereye: { ilce: 'Söke' }, sessiz: true }
      ],
      soforler: [
        { id: 1, ad: 'Mehmet Y.', durum: 'Müsait', cevrimici: true, enlem: 37.86, boylam: 27.27, konum_ms: n - 3 * 1440 * dk, telefon: '+905550000001' },
        { id: 2, ad: 'Ali K.', durum: 'Müsait', cevrimici: true, enlem: 37.94, boylam: 27.36, konum_ms: n - 4 * dk },
        { id: 3, ad: 'Hasan D.', durum: 'Meşgul', cevrimici: true, hiz: 118, hiz_uyari: { t: n - 4 * dk, kmh: 137 } },
        { id: 4, ad: 'Emre C.', durum: 'Çevrimdışı', cevrimici: false }
      ],
      odemeler: { rozet: 1, iban: [{ ref: 'SB-48213', tutar: '1.850 TL', yas_dk: 12 }] },
      kampanyalar: [
        { id: '7', isletme: 'Hoş Geldin 2027', kupon: 'MEMNUNOLDUK', yuzde: '20', kullanim: '0', durum: 'Aktif', aciklama: 'Yeni yıla özel indirim', gorsel: '', tarih: '22.12.2026' },
        { id: '3', isletme: 'Hoş Geldin', kupon: 'HOSGELDIN25', yuzde: '25', kullanim: '3', durum: 'Aktif', aciklama: '', gorsel: '', tarih: '01.12.2026' },
        { id: '1', isletme: 'Deneme', kupon: 'TEST20', yuzde: '20', kullanim: '0', durum: 'Pasif', aciklama: '', gorsel: '', tarih: '20.11.2026' }
      ],
      hesap_silme: [
        { no: '6', ad: 'Örnek Üye', uye_no: '85', tel: '5550000085', eposta: 'ornek.uye@example.com', tarih: '21.11.2026 10:14', hesap: 'Aktif' },
        { no: '5', ad: 'Deneme Kişi', uye_no: '169', tel: '5550000169', eposta: 'deneme@example.com', tarih: '19.11.2026 13:22', hesap: 'Aktif' }
      ],
      destek: [
        { tip: 'uye', id: 16, ad: 'Örnek Başvuran', konu: 'Hesap ve Profil', son_hareket: '18.11.2026 23:40', mesajlar: [
          { kim: 'kisi', metin: 'Şoför olmak için üyelik başvurusu yaptım ekranım henüz kapalı sebebini merak ediyorum, evrakları eksiksiz ekledim', zaman: '18.11.2026 23:39' },
          { kim: 'kisi', metin: '?', zaman: '18.11.2026 23:40' }] },
        { tip: 'uye', id: 12, ad: 'Ayşe Demo', konu: 'Yolculuk', son_hareket: '18.11.2026 21:05', mesajlar: [
          { kim: 'kisi', metin: 'Şoför 20 dakika gecikti, ücret iadesi alabilir miyim?', zaman: '18.11.2026 21:05' }] }
      ],
      gunsonu: { tarih: '2026-11-18', metin: 'BUGÜN (18.11.2026 23:55, Türkiye saati)\nListeden çıkan (atanan/iptal) talep: 12\n10 dk üstü bekleyen: 1\nOrtalama bekleme: 4.2 dk, en uzun: 13 dk\n\nTOPLAM (46 talep)\nEn yoğun saatler: 9:00 (6), 15:00 (5), 8:00 (5)\nEn çok talep gelen alış bölgeleri: Kuşadası (21), Selçuk (9), Davutlar (6)' },
      sofor_kayit: {
        at: n - 3 * 60000,
        ehliyet: [{ no: 7, ad: 'Ali K.', mevcut: '12.03.2026', yeni: '12.03.2036', talep: '21.11.2026 14:05' }],
        kayitlar: [
          { no: 7, ad: 'Ali K.', tel: '+90 5550000001', arac: 'Otomobil', durum: 'Aktif', belgeler: [{ ad: 'Ehliyet', var: true }, { ad: 'Adli Sicil', var: true }, { ad: 'İkametgah', var: true }, { ad: 'SRC', var: false }, { ad: 'Psikoteknik', var: false }], edevlet: 'Belge bulunmuyor', edevlet_kontrol: 'Henüz kontrol edilmedi' },
          { no: 9, ad: 'Mehmet Y.', tel: '+90 5550000002', arac: 'Motosiklet', durum: 'Aktif', belgeler: [{ ad: 'Ehliyet', var: true }, { ad: 'Adli Sicil', var: true }, { ad: 'İkametgah', var: true }, { ad: 'SRC', var: true }, { ad: 'Psikoteknik', var: true }], edevlet: 'Belge bulunmuyor', edevlet_kontrol: 'Henüz kontrol edilmedi' },
          { no: 12, ad: 'Hasan D.', tel: '', arac: 'Araç atanmamış', durum: 'Aktif', belgeler: [{ ad: 'Ehliyet', var: false }, { ad: 'Adli sicil', var: false }, { ad: 'İkametgah', var: false }, { ad: 'SRC', var: false }, { ad: 'Psikoteknik', var: false }], edevlet: 'Belge bulunmuyor', edevlet_kontrol: 'Henüz kontrol edilmedi' }
        ]
      },
      basvurular: [
        { no: 21, ad: 'Örnek Başvuran', durum: 'Beklemede', tarih: new Date(n - 2 * 3600000).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', ''), telefon: '+905550000009', arac: 'Otomobil', ehliyet_bitis: '2032-04-29', src: false, psiko: true },
        { no: 20, ad: 'İkinci Başvuran', durum: 'Beklemede', tarih: new Date(n - 3600000).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', ''), arac: 'Otomobil, Minibüs', src: true, psiko: true },
        { no: 17, ad: 'Dünkü Başvuran', durum: 'Beklemede', tarih: new Date(n - 86400000).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', ''), arac: 'Otomobil', src: false, psiko: false }
      ],
      alarm: { aktif: true, susturma_bitis: null }
    };
    S.komutlar = [{ id: 1, kim: 'Burhan', tur: 'gordum', durum: 'tamam', olusturma: new Date(n - 2 * dk).toISOString() }];
    S.tikler = { 17: { kim: 'Cio', zaman: new Date(n - 20 * dk).toISOString() } };
    S.karne = { hafta: '2026-11-09', okuyanlar: ['Cio'], okuma: [{ kim: 'Cio', zaman: new Date(n - 3 * 3600000).toISOString() }], ekip: ['Burhan', 'Cio', 'Demo'],
      veri: { talep: 46, onceki_talep: 39, ort_dk: 4.3, en_uzun_dk: 17, hizli: 38, acil: 2, gunler: [5, 6, 7, 6, 8, 9, 5],
        saatler: [1, 0, 0, 0, 0, 1, 2, 4, 5, 3, 2, 2, 3, 2, 2, 3, 4, 3, 2, 2, 1, 1, 1, 1],
        ilceler: [{ ad: 'Kuşadası', n: 21 }, { ad: 'Selçuk', n: 9 }, { ad: 'Davutlar', n: 6 }],
        gordum: [{ kim: 'Burhan', n: 7 }, { kim: 'Cio', n: 4 }], basvuru_tik: [{ kim: 'Cio', n: 12 }], panel_atama: [{ kim: 'Burhan', n: 3 }],
        destek: { talep: 9, mesaj: 14, cevap: 11, cevaplayan: [{ kim: 'Hakan', n: 8 }, { kim: 'Cio', n: 3 }] } } };
    ciz();
    setInterval(ciz, 15000);
  }

  /* ---------------- Kokpit v2 (2026-12-23): sağ alttaki düğme ----------------
     v2 ayrı dosyalarda (v2/). Girişi, canlı veriyi ve komutları buradan alır; açılmazsa bu panel aynen kalır. */
  const KOPRU = () => ({
    S, C, DEMO, ADMIN, LOGO, ALAN_BITIS, PANEL_V, SES, KY,
    esc, ik, maskot, km, kmYaz, once, sure, trSaat, sayiMi, yerYaz, yerDetay, seviye, bildir, harita, gunYaz,
    komutGonder, tikle, yanitOner, kimlik, destekAnahtar, gunlukRapor, cihazKarti, karneBagla, kampanyaForm, cikisYap, bildirimAc, ekipYukle, sesKontrol, soTakipAcik,
    kayitEl: () => { const el = kayitKur(); if (KY.bk) el.appendChild(KY.bk); return el; },
    sosyalEl: () => { soKur(); soTakipCiz(); return SO.el; },
    ofisEl: () => { ofKur(); return OF.el; },
    ciz, kapat: () => { S.v2 = null; v2Hatirla(null); ciz(); }
  });
  const v2Hatirla = (v) => { try { if (v) localStorage.setItem('sb_v2', v); else localStorage.removeItem('sb_v2'); } catch (e) { /* önemsiz */ } };
  async function v2Ac() {
    const b = $('v2Dugme');
    if (S.v2 || S.v2Aciliyor || S.turAcik) return;
    S.v2Aciliyor = true;
    if (b) b.classList.add('yukleniyor');
    v2Hatirla('deneniyor');   // açılırken sayfa çökerse bir sonraki girişte kendiliğinden açılmaz
    try {
      const m = await import('./v2/v2.js?v=5');
      await m.ac(KOPRU());
      v2Hatirla('acik');
    } catch (e) {
      S.v2 = null; v2Hatirla(null);
      hataYakala('v2 açılmadı: ' + (e && e.message || e), 'v2');
      bildir('Kokpit v2 açılamadı. Bu Kokpit çalışmaya devam ediyor.');
      ciz();
    }
    S.v2Aciliyor = false;
    if (b) b.classList.remove('yukleniyor');
  }
  function v2Dugme() {
    if (C.uygulama || !S.ekip || S.v2Hazir) return;   // uygulama içi yedek kopyada v2 dosyaları yok
    S.v2Hazir = true;
    const b = document.createElement('button');
    b.id = 'v2Dugme'; b.type = 'button'; b.textContent = 'v2';
    b.setAttribute('aria-label', 'Yeni Kokpit\'i (v2) aç');
    b.onclick = v2Ac;
    document.body.appendChild(b);
    let son = null;
    try { son = localStorage.getItem('sb_v2'); } catch (e) { /* önemsiz */ }
    if (son === 'deneniyor') v2Hatirla(null);
    if (son === 'acik' || /[?&]v2=1/.test(location.search)) setTimeout(v2Ac, 0);
  }
  /* ---------------- açılış ---------------- */
  if (!C.uygulama && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  if (DEMO) { demo(); return; }
  if (!window.supabase) { $('uygulama').innerHTML = '<div class="giris"><h1>Bağlantı yok</h1><p>İnternet bağlantısını kontrol edip sayfayı yenileyin.</p></div>'; return; }
  // Şifre sıfırlama bağlantısından gelindiyse (adres #...type=recovery) önce yeni şifre sorulur
  KURTARMA = /type=recovery/.test(location.hash);
  S.db = window.supabase.createClient(C.url, C.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  S.db.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') cizGiris('yenisifre'); });
  setInterval(() => { if (S.durum && !document.hidden) ciz(); }, 15000);
  basla();
})();
