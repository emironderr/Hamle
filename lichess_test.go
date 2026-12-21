package main

import (
	"testing"
)

func TestDownload(t *testing.T) {
	for _, k := range []string{"", "../user", "https://example.com"} {
		if code, _ := download("game", k); code != 400 {
			t.Fatal(k)
		}
	}
}
