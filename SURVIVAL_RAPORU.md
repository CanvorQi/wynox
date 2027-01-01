# Wynox Hayatta Kalma Raporu

Tarih: 1 Ocak 2027 · Sürüm: önbellek v11

## Nasıl test edildi

Oyun, görüntüsüz bir Edge tarayıcısında hayatta kalma modunda ve modsuz bir dünyada (tohum 424242) oynatıldı. Oyuncu bir betikle yönetildi ve ilk saatin adımları sırayla denendi:

1. Doğma
2. Ağaç kırma
3. Alet yapma
4. Maden arama
5. Gece dışarıda kalma
6. Açlık
7. Düşme
8. Ölüm
9. Yapı arama

Sayılar oyunun kendi değerlerinden ölçüldü. Kontrollerin ve kameranın elde nasıl hissettirdiği bu yöntemle ölçülemedi; o konu bu raporun dışında.

## Oturum özeti

| Adım | Ne oldu |
|---|---|
| Doğma | Savan biyomunda, su kenarında doğdum. Çanta boştu. 32 blok içinde 43 kütük vardı ama bunların çoğu akasya ve kiraz ağacıydı, meşe azdı. |
| Canlılar | 64 blok içinde 50'den fazla hayvan vardı: inek, tavuk, tavşan, koyun, keçi, ördek ve diğerleri. **Gündüz olmasına rağmen** yakında 2 gölge, 1 örümcek ve 1 alev topu vardı; muhtemelen mağara ağızlarında doğmuşlardı. |
| İlk aletler | Elle bir kütük 1 saniyede kırılıyor. 4 kütükten zincirleme üretimle hem tahta kazma hem tahta kılıç çıktı. Çalışma masası gerekmiyor. |
| Taş ve kömür | Tahta kazmayla bir taş 0,6 saniyede kırılıyor. Kömür yüzeyin hemen altında, y 25'e kadar çıkıyor. Meşale tarifi zaten 4 meşale veriyor. |
| Madenler | Demir en fazla y 20'de, altın y 10'da, elmas y 6'da çıkıyor. Yer altının yaklaşık %11'i mağara boşluğu. **Lav hiç yok.** |
| Fırın | 8 kırık taşla yapılıyor. Demir elde etmek kolay. |
| İlk gece | Gece 7,5 dakika sürüyor. Açıkta **1 dakika** bekleyince 5 gölge ve 5 örümcek geldi ve **52 hasar** aldım. Can 20 olduğu için bu, bir dakikada 2-3 kez ölmek demek. Zırh, yatak ve kalkan olmadığı için geceyi savunmanın ya da atlatmanın yolu yok. |
| Açlık | 20 açlık puanı yürürken 15 dakika dayanıyor. Can yalnızca açlık 18 ve üstündeyken yenileniyor (4 saniyede 1). Açlık 0'a düşünce can azalmaya başlıyor. |
| Düşme | 12 bloktan düşünce 9 can gitti. Makul. |
| Ölüm | Ölünce **envanter tamamen korunuyor** ve oyuncu doğduğu noktada yeniden doğuyor. Ölmenin hiçbir bedeli yok, bir ölüm ekranı da yok. |
| Yapılar | En yakın köy 240 blok, zindan 165 blok, maden tüneli 125 blok, tapınak 175 blok uzakta. `/locate` komutu dışında onları bulmanın yolu yok: pusula ya da harita yok. |

**Genel izlenim:** İlk 10 dakika akıcı. Kaynaklar bol, üretim hızlı, zincirleme üretim çok rahatlatıyor. Sorun ilk geceyle başlıyor. Geceye karşı hiçbir araç yok, ölmenin de bir bedeli yok. Bu yüzden gece hem çok tehlikeli hem de anlamsız kalıyor. Demir bulunduktan sonra da gidilecek bir hedef yok: zırh, büyü, boss ya da başka bir boyut yok.

## Eksikler ve öneriler

### Öncelik 1: Temel hayatta kalma döngüsü

| # | Eksik | Neden önemli | Öneri |
|---|---|---|---|
| 1 | **Yatak ve uyku** | Geceyi atlatmanın ya da yeniden doğma noktası belirlemenin bir yolu yok. | Yün ve tahtadan yatak. Gece yatınca sabaha geçilir ve yeniden doğma noktası yatağın yeri olur. Yakında düşman varken uyunamaz. |
| 2 | **Zırh** | 3 hasarlık gölge vuruşları 20 canı çok hızlı eritiyor; ölçümde 1 dakikada 52 hasar alındı. | Kask, göğüslük, pantolon ve bot; deri, demir, bronz, çelik ve elmas seviyeleri. Envantere 4 zırh yuvası eklenir. Zırh da kullandıkça aşınır; dayanıklılık sistemi hazır. |
| 3 | **Gece zorluğunun dengelenmesi** | Şu an açıkta kalmak neredeyse anında ölüm demek. | En fazla 10 olan düşman sınırı ilk gece 4-5'e düşürülsün. Düşmanlar oyuncudan biraz uzakta doğsun. Gölgenin hasarı 3'ten 2'ye insin. Zırh gelince eski değerlere dönülebilir. |
| 4 | **Ölüm bedeli ve ölüm ekranı** | Envanter korunduğu için risk yok. | Eşyalar ölülen yerde bir **mezar sandığında** kalsın; 5 dakika içinde gidilirse geri alınır. Ölüm nedenini gösteren ve "Yeniden doğ" düğmesi olan bir ekran olsun. Ayarlardan "envanteri koru" açılabilsin. |
| 5 | **Gündüz mağara düşmanları** | Doğunca yakında düşman görmek yeni oyuncuyu ürkütüyor. | Yeni dünyada ilk birkaç dakika doğma noktasına yakın düşman çıkmasın. |
| 6 | **Tokluk ve can yenilenmesi** | Can ancak açlık neredeyse doluyken yenileniyor. Bir kez hasar alınca sürekli yemek gerekiyor. | Açlık 14'ün üstündeyken de yavaş yenilenme olsun. Değerli yemekler (yahni, çorba) ek tokluk versin. |

### Öncelik 2: Keşif ve ilerleme

| # | Eksik | Neden önemli | Öneri |
|---|---|---|---|
| 7 | **Pusula ve harita** | Yapılar yüzlerce blok uzakta ve `/locate` hayatta kalma ruhuna uymuyor. | Pusula doğma noktasını ya da yatağı gösterir. Harita gezilen yerleri çizer. Köylü, parayla bir yapıyı gösteren "hazine haritası" satar. |
| 8 | **Menzilli silah** | Sadece yakın dövüş var. Örümcek ağından ip ve çakmak taşı düşüyor ama bunlar bir işe yaramıyor. | Yay ve ok (ip, çubuk, çakmak taşı, tüy). İstersen sonra arbalet. |
| 9 | **Kalkan** | Gelen vuruşu engellemenin yolu yok. | Tahta ve demirden kalkan. Sağ tık basılıyken hasarın büyük kısmı engellenir. |
| 10 | **Tecrübe ve seviye** | Düşman öldürmenin ve maden kazmanın ganimet dışında bir ödülü yok. | Düşmanlardan, cevherlerden ve fırından tecrübe kazanılır. Seviyeler büyü (madde 11) ya da tamir için harcanır. |
| 11 | **Büyü ve güçlendirme** | Demirden sonra ilerlenecek bir hedef yok. | Kitap ve tecrübeyle aletlere güç eklenir: hızlı kazma, dayanıklılık, keskinlik, ateş koruması. Büyü Modu olarak da yapılabilir. |
| 12 | **Lav ve derin tehlikeler** | Derinlerde risk yok; mağaralar tekdüze. | Y 10'un altında lav gölleri, akan lav ve yanma. Obsidyen de lavla sudan oluşur. |
| 13 | **Oyunun bir hedefi** | Bir son hedef ya da boss yok. | Bir boss zindanı ve farklı bir boyut (örneğin volkanik bir yeraltı dünyası) kademeli bir hedef verir. Bunun için Macera Modu önerilmişti. |

### Öncelik 3: Konfor ve detay

| # | Eksik | Öneri |
|---|---|---|
| 14 | Saat | Gündüz ve gece süresini gösteren bir saat eşyası ya da arayüz göstergesi. Şu an saat sadece hata ayıklama ekranında görünüyor. |
| 15 | Envanter düzeni | Sıralama düğmesi, sandıkta "hepsini koy / al" düğmeleri ve çöp yuvası. Bunlar daha önce önerilmiş, henüz yapılmadı. |
| 16 | Çalışma istasyonları | Tezgah, örs ve demirci ocağı. Basit tarifler elde, gelişmiş tarifler istasyonda yapılır; bu da üs kurmaya anlam katar. Örs, şu an sürükle-bırak ile yapılan tamirin yerini alabilir. |
| 17 | Elde tutulan ışık ve kamp ateşi | Mağara keşfi için elde tutulan meşale etrafı aydınlatır. Kamp ateşi ışık verir ve yiyecek pişirir. Bunlar da daha önce önerildi. |
| 18 | Başarımlar | 14 başarım var. İlk gece, ilk zırh, ilk yatak, bir köy bulma ve boss öldürme gibi ilerleme başarımları eklenebilir. |
| 19 | Yeni oyuncu rehberliği | İlk birkaç dakika için küçük ipuçları: "Ağaç kır", "Kazma yap", "Gece olmadan sığınak kur". Mod rehber kitabı sistemi temel oyun için de kullanılabilir. |
| 20 | Hava tehlikeleri | Fırtınada yıldırım, karlı biyomlarda soğuk. Mevsimler Modu ile birlikte düşünülebilir. |

## Önerilen yol haritası

1. **Güvenli gece paketi:** yatak ve uyku, zırh (4 yuva), ilk gecenin dengelenmesi, mezar sandığı ve ölüm ekranı. Hayatta kalmanın en büyük açığı bu.
2. **Savaş paketi:** yay ve ok, kalkan, düşmanlardan tüy ve ip gibi ganimetler.
3. **Keşif paketi:** pusula, harita, saat, lav ve derin mağara tehlikeleri.
4. **İlerleme paketi:** tecrübe ve seviye, büyü ya da güçlendirme, çalışma istasyonları.
5. **Hedef paketi:** boss zindanı ve yeni boyut (Macera Modu).

## Ölçülen değerler

| Değer | Sonuç |
|---|---|
| Gün uzunluğu | 900 saniye (gece 450 saniye) |
| Elle kütük kırma | 1,0 saniye |
| Tahta kazmayla taş kırma | 0,6 saniye |
| Taş kazmayla demir kırma | 0,5 saniye |
| Demir kazmayla elmas kırma | 0,5 saniye |
| Cevher üst sınırları | Kömür y 25, demir y 20, kızıl taş y 14, altın y 10, elmas y 6 |
| Açıkta 1 dakikalık gece | 52 hasar; en fazla 5 gölge ve 5 örümcek |
| Açlık | Yürürken 45 saniyede 1, koşarken 15 saniyede 1 puan |
| 12 bloktan düşme | 9 hasar |
| İçerik | 287 eşya, 165 tarif, 36 yiyecek, 3 düşman türü, 14 başarım |
| Olmayanlar | Yatak, zırh, yay, kalkan, pusula, harita, lav, tecrübe, iksir, çalışma masası |
