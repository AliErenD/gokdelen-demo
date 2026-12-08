// Departmana göre görev kutusunda tek tıkla dolan hazır görev şablonları.

const SABLONLAR = {
  okul: [
    ['3 sınav sorusu çıkar', 'Seçili ders notundan kolay, orta ve zor düzeyde 3 çözümlü sınav sorusu üret.'],
    ['Konuyu sade özetle', 'Seçili slayttaki temel kavramları, formülleri ve sınavda çıkabilecek kritik noktaları özetle.'],
    ['Ödevimi kontrol et', 'Seçili ödev taslağımdaki mantık veya birim hatalarını, doğrudan çözümü vermeden ipuçlarıyla işaretle.'],
  ],
  kariyer: [
    ['CV incele (ilana göre)', 'Seçili CV dosyamı ilandaki gereksinimlerle karşılaştır; güçlü yönler, eksikler ve somut 5 düzeltme öner.'],
    ['ATS uyumu kontrol et', 'CV metnindeki anahtar kelime, başlık düzeni ve ölçülebilir etki eksiklerini ATS gözüyle raporla.'],
    ['Ön yazı taslağı', 'Seçili CV ve ilana göre abartısız, kısa ve teknik odaklı bir ön yazı taslağı hazırla.'],
  ],
  muhendislik: [
    ['Kod ve güvenlik denetimi', 'Seçili kaynak kodunu hata, sınır durumu, birim tutarlılığı ve okunabilirlik açısından incele.'],
    ['Log / telemetri analizi', 'Seçili veri veya log dosyasındaki anomalileri, kök neden olasılıklarını ve doğrulama adımlarını çıkar.'],
    ['Mimari özet çıkar', 'Bu odadaki proje dosyalarının akışını ve kritik arayüzlerini kısa bir mühendislik notu olarak özetle.'],
  ],
  arastirma: [
    ['Makale özeti çıkar', 'Seçili makaleyi problem, yöntem, deneysel sonuçlar ve sınırlılıklar başlıklarıyla özetle.'],
    ['Literatür karşılaştır', 'Seçili makaleleri yöntem, veri seti ve sonuçlar açısından karşılaştırmalı tablo halinde özetle.'],
    ['Hakem gözüyle eleştir', 'Seçili makale/rapor taslağındaki zayıf kanıtları, eksik deneyleri ve netlik sorunlarını listele.'],
  ],
  gelistirme: [
    ['Adım adım plan çıkar', 'Seçili dosyaları okuyup küçük, test edilebilir geliştirme adımları ve risk listesi oluştur.'],
    ['Test senaryoları yaz', 'Seçili modül için kritik uç durumları ve eksik test senaryolarını listele.'],
    ['Mimari not özeti', 'Seçili belgelerdeki temel teknik kararları kısa proje hafızası formatında özetle.'],
  ],
  tasarim: [
    ['Arayüz eleştirisi', 'Seçili arayüz dosyalarını görsel hiyerarşi, boşluk, kontrast ve kullanım kolaylığı açısından incele.'],
    ['Bileşen sadeleştirme', 'Tekrarlayan arayüz parçalarını tespit edip temiz bileşen yapıları öner.'],
  ],
  pazarlama: [
    ['Sayfa ve SEO denetimi', 'Seçili sayfa metnini başlık hiyerarşisi, açıklık ve dönüşüm engelleri açısından denetle.'],
    ['3 tanıtım başlığı', 'Seçili proje notlarından teknik değeri öne çıkaran 3 kısa ve abartısız tanıtım metni üret.'],
  ],
  sosyal: [
    ['LinkedIn taslağı', 'Seçili proje notundan sade, teknik değeri öne çıkaran bir LinkedIn paylaşım taslağı yaz.'],
    ['Metni sadeleştir', 'Seçili metindeki uzun ve karmaşık cümleleri daha akıcı, net Türkçe ile yeniden kurgula.'],
  ],
  finans: [
    ['Bütçe / BOM incele', 'Seçili maliyet tablosundaki en yüksek kalemleri, olası tasarruf noktalarını ve riskleri raporla.'],
    ['Sunum akışı kur', 'Seçili verilerden sponsor veya jüri için kanıta dayalı 6 slaytlık özet taslağı çıkar.'],
  ],
  operasyon: [
    ['Kontrol listesi (SOP)', 'Seçili teknik notlardan adım adım uygulanabilir, kısa kontrol listeli bir SOP çıkar.'],
    ['Kök neden raporu', 'Seçili arıza/olay notlarından zaman çizelgesi, kök neden ve tekrarını önleyecek 3 aksiyon yaz.'],
  ],
  hukuk: [
    ['Riskli maddeleri işaretle', 'Seçili sözleşmedeki sorumluluk, fesih, süre ve ceza maddelerini sade dille özetle.'],
    ['NDA hızlı tarama', 'Seçili gizlilik sözleşmesindeki kapsam, süre ve istisna noktalarını maddeler halinde çıkar.'],
  ],
};

export function sablonlariBul(katId, katAd) {
  const k = `${katId || ''} ${katAd || ''}`.toLocaleLowerCase('tr');
  if (k.includes('okul')) return SABLONLAR.okul;
  if (k.includes('kariyer')) return SABLONLAR.kariyer;
  if (k.includes('muh') || k.includes('müh')) return SABLONLAR.muhendislik;
  if (k.includes('arastir') || k.includes('araştır') || k.includes('makale')) return SABLONLAR.arastirma;
  if (k.includes('gelistir') || k.includes('geliştir')) return SABLONLAR.gelistirme;
  if (k.includes('tasarim') || k.includes('tasarım')) return SABLONLAR.tasarim;
  if (k.includes('pazar')) return SABLONLAR.pazarlama;
  if (k.includes('sosyal')) return SABLONLAR.sosyal;
  if (k.includes('finans')) return SABLONLAR.finans;
  if (k.includes('operasyon')) return SABLONLAR.operasyon;
  if (k.includes('hukuk')) return SABLONLAR.hukuk;
  return SABLONLAR.gelistirme;
}
