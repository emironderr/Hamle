package main

import (
	"io"
	"net/http"
	"regexp"
	"sync"
	"time"
)

const agent = "HamleDesktop/2.0 (Lichess game review for Windows)"

var client = &http.Client{Timeout: 45 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
var valid = regexp.MustCompile("^[a-zA-Z0-9_-]{2,30}$")
var identifier = regexp.MustCompile("^[a-zA-Z0-9]{8}$")
var lock sync.Mutex
var retry time.Time
var last, cached string
var cachedAt time.Time

func download(kind, key string) (int, string) {
	var path string
	switch {
	case kind == "games" && valid.MatchString(key):
		path = "api/games/user/" + key + "?max=20&ongoing=false&finished=true&clocks=true&opening=true&evals=false&perfType=bullet,blitz,rapid,classical,correspondence"
	case kind == "game" && identifier.MatchString(key):
		path = "game/export/" + key + "?clocks=true&evals=false"
	default:
		return 400, ""
	}
	lock.Lock()
	defer lock.Unlock()
	if path == last && time.Since(cachedAt) < 20*time.Second {
		return 200, cached
	}
	if time.Now().Before(retry) {
		return 429, ""
	}
	req, _ := http.NewRequest("GET", "https://lichess.org/"+path, nil)
	req.Header.Set("User-Agent", agent)
	req.Header.Set("Accept", "application/x-chess-pgn")
	res, err := client.Do(req)
	if err != nil {
		return 502, ""
	}
	defer res.Body.Close()
	if res.StatusCode == 429 {
		retry = time.Now().Add(2 * time.Minute)
	}
	if res.StatusCode != 200 {
		return res.StatusCode, ""
	}
	data, err := io.ReadAll(io.LimitReader(res.Body, 8000000))
	if err != nil || len(data) >= 8000000 {
		return 502, ""
	}
	last = path
	cached = string(data)
	cachedAt = time.Now()
	return 200, cached
}
