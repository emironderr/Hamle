# Bileşenler

Kaynak deposu motor ve model dosyalarını saklamaz. Sürümler package-lock.json ile go.mod ve go.sum içinde sabitlenmiştir. Derleme betiği ilgili bildirimleri uygulamanın kaynak ve lisanslar bölümüne ekler.

| Bileşen | Kaynak ve bildirim |
| --- | --- |
| Stockfish.js 17.1 Lite Single | [Kaynak kodu](https://github.com/nmrugg/stockfish.js/tree/602fd7e1a571a2be71f242942db90483731f2a1f) · [GPLv3](licenses/GPL-3.0.txt). İşçi betiği gömülü WebAssembly verisini okur. |
| Maia 3 5M | [CSSLab/maia3](https://github.com/CSSLab/maia3) · [AGPLv3](licenses/AGPL-3.0.txt). ONNX modeli maia3-js paketiyle gelir. |
| maia3-js | [npm paketi](https://www.npmjs.com/package/maia3-js) · MIT. Derlemede ONNX çalışma zamanı yerel nesneye bağlanır. |
| ONNX Runtime Web | [Microsoft](https://github.com/microsoft/onnxruntime) · [MIT](licenses/onnxruntime.txt). |
| chess.js | [Kaynak](https://github.com/jhlywa/chess.js) · BSD-2-Clause. |
| Taşlar | [Cburnett, Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces) · GPL. [chessboard-element](https://www.npmjs.com/package/chessboard-element) üzerinden alınır. |
| Windows arayüzü | [go-webview2](https://github.com/jchv/go-webview2) ve [go-winloader](https://github.com/jchv/go-winloader) · MIT. Microsoft WebView2 Loader kendi SDK bildirimine tabidir. |
| Go ve x/sys | [Go](https://go.dev/) · BSD. |

Kaynakları ve ikili dosyaları yeniden dağıtmadan önce geçerli lisansları, modelin koşullarını ve ilgili kaynak kodunu sağlama yükümlülüklerini gözden geçirin. Üçüncü taraf bildirimleri yalnızca ilgili bileşenleri kapsar.
