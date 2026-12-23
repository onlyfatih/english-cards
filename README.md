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

Uygulama sunucudan (GitHub Pages veya yerel sunucu) açıldığında ilk seferde `kelimeler/kelimelerim-tumu.json` içindeki tüm kelimeler (2.043, iş İngilizcesi önce) otomatik yüklenir. Günlük sınır yoktur. `index.html` dosyadan açılırsa liste okunamaz, o zaman 20 örnek kart yüklenir.

Yayın adresi: https://onlyfatih.github.io/english-cards/

## Çalışma setleri

Ana ekranda ne çalışacağını seçersin; seçtiğin setin dışından kart gelmez ve kart sayısında sınır yoktur. *Bitir* diyene ya da set bitene kadar sürer.

| Set | İçerik |
|---|---|
| Karışık | Bütün seviyeler dönüşümlü |
| A1, A2, B1, B2+ | Yalnızca o seviyenin kelimeleri |
| İş İngilizcesi | Mesleki liste ve iş kelimeleri |
| Zorlandıklarım | Son cevabı “Bilmiyorum” veya “Zorlandım” olanlar |
| V1 V2 V3 | Düzensiz fiiller: V1 sorulur, V2 ve V3 cevaptır |
| Kalıplar | Fiilden sonra +ing mi, to + V1 mi |
| Zamanlar / Karışık test | Çoktan seçmeli sorular; yanlış yapılanlar daha sık çıkar |
| Konuya göre | Seçtiğin etiketin kelimeleri |

V1 V2 V3 ve Kalıplar setlerinin ilerlemesi, kelimenin anlamından ayrı tutulur. Set bitince *Baştan tekrar et* ile aynı kartları yeniden çalışabilirsin.

## Fiil halleri

- Fiil kartlarının arkasında **V1 – V2 – V3** halleri görünür (düzensiz fiiller `düzensiz fiil` etiketli).
- Ardından **+ing** mi **to + V1** mi geldiği (`fiil kalıbı` etiketi) kısa not ve örnekle gösterilir.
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
- Zamanı gelen tekrarlar (en gecikmiş önce) ile yeni kartlar dönüşümlü gelir. Günlük sınır yoktur.
- Zamanı gelmemiş bir kartı ek olarak çalışıp “Biliyorum” demek planı değiştirmez.
- Tarihler cihazın yerel gününe göre hesaplanır.

## Klavye

`Boşluk`/`Enter`: cevabı göster · `1` `2` `3`: değerlendir · `G`: geç · `Esc`: bitir

## Dosyalar

```
index.html      arayüz
style.css       görünüm
js/srs.js       tekrar mantığı (saf fonksiyonlar)
js/decks.js     çalışma setleri
js/store.js     IndexedDB, içe/dışa aktarma, yedek
js/samples.js   liste alınamazsa (dosyadan açılınca) yüklenen 20 örnek kart
js/app.js       ekranlar ve akışlar
kelimeler/      içe aktarmaya hazır kelime dosyaları
```
