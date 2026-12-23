package main

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"errors"
	"image/jpeg"
	"image/png"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"strconv"
	"strings"
	"sync/atomic"
	"testing"
)

// An opt-in integration test. No live provider requests or user settings are used.
func TestDirectorWeb(t *testing.T) {
	if os.Getenv("TEST_BROWSER") != "1" {
		t.Skip("set TEST_BROWSER=1 to run with Chrome")
	}
	root := t.TempDir()
	s := newServer(root)
	site := httptest.NewServer(s)
	defer site.Close()
	s.origin = site.URL
	old := http.DefaultTransport
	defer func() { http.DefaultTransport = old }()
	var calls atomic.Int32
	http.DefaultTransport = fakeHTTP(func(r *http.Request) (*http.Response, error) {
		n := int(calls.Add(1))
		if r.Method != "POST" || r.URL.String() != base+"/images/generations" || r.Header.Get("Authorization") != "Bearer example-only" {
			return nil, errors.New("unexpected request")
		}
		var v map[string]any
		if json.NewDecoder(r.Body).Decode(&v) != nil || v["model"] != planFlash || v["size"] != "1440x2560" || v["watermark"] != false || !strings.Contains(v["prompt"].(string), "蓝船") || n > 1 && v["image"] == nil {
			t.Errorf("wrong payload on frame %d", n)
			return nil, errors.New("payload")
		}
		if n == 2 {
			return &http.Response{StatusCode: 429, Body: io.NopCloser(strings.NewReader(`{"error":{"message":"quota for test"}}`))}, nil
		}
		raw, _ := files.ReadFile("ui/scene" + strconv.Itoa((n-1)%3) + ".jpg")
		pic, _ := jpeg.Decode(bytes.NewReader(raw))
		var buf bytes.Buffer
		png.Encode(&buf, pic)
		reply := `{"data":[{"b64_json":"` + base64.StdEncoding.EncodeToString(buf.Bytes()) + `"}]}`
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(reply))}, nil
	})
	cmd := exec.Command("node", "tests/workflow.mjs")
	cmd.Env = append(os.Environ(), "LOCAL_TEST_PAGE="+site.URL+"/#"+s.token)
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("%v %s", err, out)
	}
	t.Log(string(out))
	if calls.Load() != 4 {
		t.Fatal("must create three images plus one refused request", calls.Load())
	}
}
