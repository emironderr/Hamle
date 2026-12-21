# Hamle

Windows için Türkçe satranç analiz ve antrenman uygulaması. Bitmiş bir oyunun PGN kaydını aç, gerçek hamleleri izle, kritik bir konumda dur ve kendi aday hamleni dene.

## Özellikler

- **Analiz** · Stockfish 17.1 Lite ile hamle değerlendirmesi, devam yolları, iki oyuncu için ayrı doğruluk yüzdeleri ve konum notları.
- **İnsan hamlesi tahmini** · Maia 3 ile seçilen oyuncu seviyesindeki olası tercihler. Yüzdeler model tahminidir.
- **Maç tekrarı** · Ayarlanabilir hız, kritik hamlelerde duraklatma, alternatifleri deneme ve gerçek oyuna dönüş.
- **Antrenman** · Lichess arşivindeki analizlerden alıştırmalar, aralıklı tekrar ve açılış istatistikleri.
- **Oyun arşivi** · Kullanıcı adıyla bitmiş oyunları alma, filtreleme ve toplu analiz.

Bu uygulama bağımsız bir projedir. Doğruluk hesabı [Lichess yönteminden](https://lichess.org/page/accuracy) uyarlanmış yerel bir tahmindir. Analiz derinliğine göre değişir. Türkçe yorumlar kurallara ve motor varyantlarına dayanır. Yalnızca tamamlanmış oyunları incelemek için kullanın.

## Başlangıç

Derlenen Hamle.exe dosyasını Windows 10 veya 11 x64 üzerinde açın. [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) gerekir. Örnek oyunla başlayabilir, bitmiş bir oyunun PGN metnini yapıştırabilir veya kendi Lichess kullanıcı adınızı girebilirsiniz.

İlk başarılı hesap aktarımından sonra uygulama açıkken iki dakikada bir son 20 bitmiş standart oyunu kontrol eder. Profil düğmesinden otomatik eşitlemeyi kapatabilirsiniz. Arşiv en fazla 100 oyun tutar. Kullanıcı adıyla veri alımı Lichess'e istek gönderir. Şifre ve kişisel erişim anahtarı gerekmez.

## Kaynaktan derleme

Go 1.25.5 veya üzeri ve Node.js 22 ile npm gerekir. Windows x64 üzerinde proje klasöründe aşağıdaki komutları çalıştırın.

```powershell
go mod download
npm ci --ignore-scripts
npm test
npm run build
go run github.com/tc-hib/go-winres@v0.3.3 make --arch amd64
go build -trimpath -ldflags="-H=windowsgui -s -w" -o Hamle.exe .
```

Linux üzerinden Windows için derlerken yalnızca son komutun başına `GOOS=windows GOARCH=amd64 CGO_ENABLED=0` ekleyin. İlk derlemede bağımlılıklar ve modeller indirildiğinden internet gerekir. Oluşturulan hamle.gz dosyası Windows uygulamasına gömülür. Kaynak deposu derlenmiş uygulama veya kullanıcı arşivi içermez.

## Veri ve katkı

Profil, notlar, çalışma kayıtları ve analizler bilgisayarda `%LOCALAPPDATA%\HamlePublic` altında tutulur. Hata bildirirken bu klasörü, gerçek oyun geçmişinizi veya gizli bilgilerinizi eklemeyin. Sorunu anonim bir PGN, Windows sürümü ve yeniden oluşturma adımlarıyla açıklayın.

## Kaynaklar ve lisanslar

Bileşenler ve yapılan uyarlamalar için [THIRD_PARTY.md](THIRD_PARTY.md) dosyasına bakın. Bu depodaki özgün uygulama koduna henüz ayrı bir yeniden kullanım lisansı atanmadı.
