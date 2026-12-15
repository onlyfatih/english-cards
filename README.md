# Kelime Kartları

Kişisel İngilizce kelime çalışması için sade, sunucusuz bir kart uygulaması.
Üyelik, sunucu, takip veya üçüncü taraf bağlantısı yok. Her şey tarayıcının IndexedDB'sinde, bu cihazda kalır.

## Açmak

- **En kolay:** `index.html` dosyasına çift tıkla (Chrome / Edge önerilir).
  Not: Dosyadan açtığında veriler o dosya yoluna bağlı kalır. Klasörü taşırsan yedekten geri yükle.
- **Yerel sunucu ile (önerilen):** klasörde `python3 -m http.server 8000` çalıştır, `http://localhost:8000` adresini aç.

## Ücretsiz yayınlamak

Derleme adımı yok; klasörü olduğu gibi yükle.

- **Netlify Drop:** https://app.netlify.com/drop adresine klasörü sürükle bırak. Sana `https://…netlify.app` adresi verir.
- **GitHub Pages:** Yeni bir depo aç, bu klasörün içeriğini yükle, *Settings → Pages → Deploy from a branch → main / root* seç. Adres: `https://kullaniciadi.github.io/depo-adi/`.
- **Cloudflare Pages:** *Workers & Pages → Create → Pages → Upload assets* ile klasörü yükle.

Telefonda adresi açıp tarayıcı menüsünden **Ana ekrana ekle** dersen uygulama gibi açılır.
Her adres (ve her tarayıcı) kendi verisini tutar. Bilgisayardan telefona geçerken **İlerlemem → Yedeği indir**, diğer cihazda **Yedeği geri yükle**.

## İlk açılış

Uygulama sunucudan (GitHub Pages veya yerel sunucu) açıldığında ilk seferde `kelimeler/kelimelerim-tumu.json` içindeki tüm kelimeler (2.043, iş İngilizcesi önce) otomatik yüklenir. Günde 5 yeni kelime gelir; bu sayıyı *Ayarlar*'dan değiştirebilirsin. `index.html` dosyadan açılırsa liste okunamaz, o zaman 20 örnek kart yüklenir.

Yayın adresi: https://onlyfatih.github.io/english-cards/

## Fiil halleri ve alıştırma

- Fiil kartlarının arkasında **V1 – V2 – V3** halleri görünür (düzensiz fiiller `düzensiz fiil` etiketli).
- Ardından **+ing** mi **to + V1** mi geldiği (`fiil kalıbı` etiketi) kısa not ve örnekle gösterilir.
- **Sınırsız çalışma (varsayılan):** seans bitince *Devam et* ile sıradaki yeni kelimeler tekrarlarla karışık gelir. *Ayarlar*dan kapatırsan günlük yeni kelime sınırı geçerli olur.
- **Çalış → Zaman & fiil alıştırması**: 10 soruluk kısa test (zaman seçme, V2/V3, +ing / to). Yanlış yapılanlar daha sık çıkar; sonuçlar yedeğe girer.
- Excel'de olmayan, Claude'un eklediği kelimeler `Claude · seviye` etiketiyle görünür.

## Kelime içe aktarma

**Kelimelerim → + Ekle → Dosyadan (CSV/JSON)**.

`kelimeler/` klasöründeki hazır dosyalar:

| Dosya | İçerik |
|---|---|
| `is-ingilizcesi.json` | Mesleki listen (62) + 30 öneri ifade (standup, Jira, bug triage, API testi) |
| `a1.json`, `a2.json`, `b1.json` | Seviye listelerin (kopyalar ayıklandı) |
| `fiil-kaliplari.json` | +ing / to + V1 alan fiiller |
| `duzensiz-fiiller.json` | Düzensiz fiiller (V1-V2-V3) |
| `zaman-alistirmasi.json` | Zaman seçme soruları (alıştırma ekranı kullanır) |
| `kelimelerim-tumu.json` | Hepsi tek dosyada, iş İngilizcesi önce gelecek şekilde sıralı |

Yeni kelimeler dosyadaki sırayla gelir. Önce `is-ingilizcesi.json`, sonra diğerlerini yüklemeni öneririm. Aynı dosyayı tekrar yüklemek kopya oluşturmaz.

JSON biçimi (yalnızca `word` zorunlu; `units` Excel ünitesini gösterir, ör. `"A1 · Ünite 3"`, `"Mesleki İngilizce · Daily"`, Claude'un eklediği kelimelerde `"Claude · B1"`):

```json
[
  {
    "word": "regression test",
    "meaning": "regresyon testi",
    "pos": "isim",
    "example": "We run regression tests before every release.",
    "exampleTr": "Her sürümden önce regresyon testleri çalıştırırız.",
    "tags": ["iş", "test automation"]
  }
]
```

CSV biçimi (ilk satır başlık; etiketleri `|` ile ayır):

```
word,meaning,pos,example,exampleTr,tags
deadline,son teslim tarihi,isim,The deadline is Friday.,Son teslim tarihi cuma.,iş|sprint
```

## Tekrar kuralları

| Değerlendirme | Ne olur |
|---|---|
| Bilmiyorum (1) | Seansta en az 3 farklı karttan sonra yeniden sorulur, ertesi güne de konur, aralık kısalır |
| Zorlandım (2) | Ertesi gün yeniden sorulur |
| Biliyorum (3) | Farklı günlerdeki başarılarla 3 → 7 → 14 → 30 gün |
| Geç (G) | Değerlendirme yapılmadan kart sona bırakılır |

- Aynı gün içindeki tekrarlar uzun süreli ilerlemeyi artırmaz.
- Farklı günlerde 3 kez "Biliyorum" denen kart **öğrenildi** sayılır, 30 günde bir sorulmaya devam eder.
- Önce gecikmiş, sonra bugünkü tekrarlar gelir. Tekrar sayısı arttıkça yeni kelime azalır. Günlük yeni kelime sınırı varsayılan 5.
- Tarihler cihazın yerel gününe göre hesaplanır.

## Klavye

`Boşluk`/`Enter`: cevabı göster · `1` `2` `3`: değerlendir · `G`: geç · `Esc`: ara ver

## Dosyalar

```
index.html      arayüz
style.css       görünüm
js/srs.js       tekrar mantığı (saf fonksiyonlar)
js/store.js     IndexedDB, içe/dışa aktarma, yedek
js/samples.js   liste alınamazsa (dosyadan açılınca) yüklenen 20 örnek kart
js/app.js       ekranlar ve akışlar
kelimeler/      içe aktarmaya hazır kelime dosyaları
```
