/* İlk açılışta yüklenen 20 örnek kart: 10 günlük yaşam + 10 QA / iş İngilizcesi. */
window.SAMPLE_CARDS = [
  { word: 'run out of', meaning: 'bitmek, tükenmek (bir şeyin)', pos: 'çok sözcüklü fiil', example: "We've run out of milk.", exampleTr: 'Sütümüz bitti.', tags: ['günlük'] },
  { word: 'get used to', meaning: '-e alışmak', pos: 'ifade', example: "I'm getting used to my new job.", exampleTr: 'Yeni işime alışıyorum.', tags: ['günlük'] },
  { word: 'figure out', meaning: 'çözmek, anlamak, bulmak', pos: 'çok sözcüklü fiil', example: "I can't figure out how this works.", exampleTr: 'Bunun nasıl çalıştığını çözemiyorum.', tags: ['günlük'] },
  { word: 'on my way', meaning: 'yoldayım, geliyorum', pos: 'ifade', example: "I'm on my way, see you in ten minutes.", exampleTr: 'Yoldayım, on dakikaya görüşürüz.', tags: ['günlük'] },
  { word: 'actually', meaning: 'aslında', pos: 'zarf', example: "Actually, I don't like coffee very much.", exampleTr: 'Aslında kahveyi pek sevmem.', tags: ['günlük'] },
  { word: 'appointment', meaning: 'randevu', pos: 'isim', example: 'I have a dentist appointment at three.', exampleTr: "Saat üçte dişçi randevum var.", tags: ['günlük'] },
  { word: 'look forward to', meaning: 'dört gözle beklemek', pos: 'ifade', example: "I'm looking forward to the weekend.", exampleTr: 'Hafta sonunu dört gözle bekliyorum.', tags: ['günlük'] },
  { word: 'make sure', meaning: 'emin olmak, garantiye almak', pos: 'ifade', example: 'Make sure you lock the door.', exampleTr: 'Kapıyı kilitlediğinden emin ol.', tags: ['günlük'] },
  { word: 'grocery store', meaning: 'market, bakkal', pos: 'isim', example: 'I need to stop at the grocery store.', exampleTr: 'Markete uğramam gerekiyor.', tags: ['günlük'] },
  { word: 'Never mind.', meaning: 'Boş ver. / Önemli değil.', pos: 'ifade', example: "Never mind, it's not important.", exampleTr: 'Boş ver, önemli değil.', tags: ['günlük'] },

  { word: 'bug report', meaning: 'hata raporu', pos: 'isim', example: 'I wrote a bug report with screenshots.', exampleTr: 'Ekran görüntüleriyle bir hata raporu yazdım.', tags: ['iş', 'bug triage'] },
  { word: 'test environment', meaning: 'test ortamı', pos: 'isim', example: 'The test environment is down this morning.', exampleTr: 'Test ortamı bu sabah çalışmıyor.', tags: ['iş', 'test automation'] },
  { word: 'expected result', meaning: 'beklenen sonuç', pos: 'isim', example: 'The expected result is a success message.', exampleTr: 'Beklenen sonuç bir başarı mesajı.', tags: ['iş', 'bug triage'] },
  { word: 'user story', meaning: 'kullanıcı hikâyesi (iş kaydı türü)', pos: 'isim', example: 'This user story is ready for testing.', exampleTr: 'Bu kullanıcı hikâyesi teste hazır.', tags: ['iş', 'sprint'] },
  { word: 'requirement', meaning: 'gereksinim', pos: 'isim', example: 'This requirement is not clear to me.', exampleTr: 'Bu gereksinim bana net gelmiyor.', tags: ['iş', 'sprint'] },
  { word: 'request body', meaning: 'istek gövdesi', pos: 'isim', example: 'The request body is missing the user ID.', exampleTr: 'İstek gövdesinde kullanıcı kimliği eksik.', tags: ['iş', 'API testing'] },
  { word: 'Does that make sense?', meaning: 'Anlaşılır mı? / Mantıklı geliyor mu?', pos: 'ifade', example: 'I want to test the old version first. Does that make sense?', exampleTr: 'Önce eski sürümü test etmek istiyorum. Mantıklı geliyor mu?', tags: ['iş', 'daily standup'] },
  { word: 'severity', meaning: 'önem derecesi, ciddiyet (hatanın etkisi)', pos: 'isim', example: 'We set the severity of this bug to high.', exampleTr: 'Bu hatanın önem derecesini yüksek olarak belirledik.', tags: ['iş', 'bug triage'] },
  { word: 'sprint goal', meaning: 'sprint hedefi', pos: 'isim', example: 'Our sprint goal is to release the payment feature.', exampleTr: 'Sprint hedefimiz ödeme özelliğini yayına almak.', tags: ['iş', 'sprint'] },
  { word: 'Could you walk me through it?', meaning: 'Bana adım adım anlatır mısın?', pos: 'ifade', example: "I don't understand the flow. Could you walk me through it?", exampleTr: 'Akışı anlamadım. Bana adım adım anlatır mısın?', tags: ['iş', 'sprint'] }
];
