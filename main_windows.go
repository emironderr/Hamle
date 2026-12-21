package main

import (
	"bytes"
	"compress/gzip"
	_ "embed"
	"encoding/json"
	"fmt"
	webview "github.com/jchv/go-webview2"
	"github.com/jchv/go-webview2/webviewloader"
	"golang.org/x/sys/windows"
	"io"
	"net/url"
	"os"
	"path/filepath"
	"unsafe"
)

//go:embed hamle.gz
var payload []byte

var user32 = windows.NewLazySystemDLL("user32.dll")

func ptr(s string) *uint16 { return windows.StringToUTF16Ptr(s) }
func alert(s string) {
	user32.NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(ptr(s))), uintptr(unsafe.Pointer(ptr("Hamle"))), 0x10)
}
func unpack(root string) (string, error) {
	if err := os.MkdirAll(root, 0700); err != nil {
		return "", err
	}
	reader, err := gzip.NewReader(bytes.NewReader(payload))
	if err != nil {
		return "", err
	}
	defer reader.Close()
	dest := filepath.Join(root, "index.html")
	tmp, err := os.CreateTemp(root, "ui-*.tmp")
	if err != nil {
		return "", err
	}
	defer os.Remove(tmp.Name())
	_, err = io.Copy(tmp, reader)
	closeErr := tmp.Close()
	if err != nil {
		return "", err
	}
	if closeErr != nil {
		return "", closeErr
	}
	if err = os.Rename(tmp.Name(), dest); err != nil {
		return "", err
	}
	return (&url.URL{Scheme: "file", Path: "/" + filepath.ToSlash(dest)}).String(), nil
}
func main() {
	title := "Hamle • Kişisel Satranç Antrenörü"
	h, err := windows.CreateMutex(nil, false, windows.StringToUTF16Ptr("Local\\HamlePublicDesktopV1"))
	if err == windows.ERROR_ALREADY_EXISTS {
		wnd, _, _ := user32.NewProc("FindWindowW").Call(0, uintptr(unsafe.Pointer(ptr(title))))
		if wnd != 0 {
			user32.NewProc("ShowWindow").Call(wnd, 9)
			user32.NewProc("SetForegroundWindow").Call(wnd)
		}
		return
	}
	if h != 0 {
		defer windows.CloseHandle(h)
	}
	if ver, err := webviewloader.GetInstalledVersion(); err != nil || ver == "" {
		alert("Microsoft Edge WebView2 Runtime bulunamadı. Microsoft'un WebView2 Evergreen Runtime paketini yükleyip Hamle'yi yeniden aç.")
		return
	}
	base, err := os.UserCacheDir()
	if err != nil {
		alert("Windows kullanıcı klasörü bulunamadı.")
		return
	}
	root := filepath.Join(base, "HamlePublic")
	file, err := unpack(root)
	if err != nil {
		alert(fmt.Sprint("Arayüz hazırlanamadı. ", err))
		return
	}
	w := webview.NewWithOptions(webview.WebViewOptions{DataPath: filepath.Join(root, "Profil"), AutoFocus: true, WindowOptions: webview.WindowOptions{Title: title, Width: 1180, Height: 740, IconId: 1, Center: true}})
	if w == nil {
		alert("Hamle penceresi açılamadı. Lütfen WebView2 Runtime kurulumunu kontrol et.")
		return
	}
	defer w.Destroy()
	err = w.Bind("hamleRequest", func(id int, kind, key string) {
		go func() {
			status, body := download(kind, key)
			data, _ := json.Marshal([]any{id, status, body})
			w.Dispatch(func() { w.Eval("window.hamleAnswer && window.hamleAnswer(..." + string(data) + ")") })
		}()
	})
	if err != nil {
		alert("Lichess bağlantısı hazırlanamadı.")
		return
	}
	w.Navigate(file)
	user32.NewProc("ShowWindow").Call(uintptr(w.Window()), 3)
	w.Run()
}
