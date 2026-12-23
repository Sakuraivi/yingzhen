package main

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestMedium(t *testing.T) {
	q := Job{Kind: "photo", Model: "doubao-seedream-5.0-flash", Prompt: "你好", Ratio: "16:9", Quality: "2K"}
	r, e := create(q, "Medium", "test-only")
	if e != nil || r.URL.String() != "https://ark.cn-beijing.volces.com/api/plan/v3/images/generations" || r.Header.Get("Authorization") != "Bearer test-only" {
		t.Fatal(e)
	}
	var m map[string]any
	json.NewDecoder(r.Body).Decode(&m)
	if m["size"] != "2560x1440" || m["response_format"] != "b64_json" || m["prompt"] != "你好" {
		t.Fatal(m)
	}
	q.Kind = "movie"
	q.Model = "doubao-seedance-2.5"
	q.Quality = "720p"
	q.Seconds = 5
	if _, e = create(q, "Medium", "test-only"); e == nil {
		t.Fatal("Medium submitted video")
	}
}
func TestVideo(t *testing.T) {
	q := Job{Kind: "movie", Model: "doubao-seedance-2.5", Ratio: "9:16", Prompt: "前进", Seconds: 5, Quality: "720p", Refs: []string{"data:image/png;base64,AA", "data:image/png;base64,AA"}}
	r, e := create(q, "Large", "test-only")
	if e != nil {
		t.Fatal(e)
	}
	var m map[string]any
	json.NewDecoder(r.Body).Decode(&m)
	if m["ratio"] != "adaptive" || len(m["content"].([]any)) != 3 || r.URL.Path != "/api/plan/v3/contents/generations/tasks" {
		t.Fatal(m)
	}
	p, e := poll("cgt-123", "test-only")
	if e != nil || p.Method != "GET" || p.URL.Path != "/api/plan/v3/contents/generations/tasks/cgt-123" {
		t.Fatal(e)
	}
	if _, e = poll("../test", "test-only"); e == nil {
		t.Fatal("id")
	}
}
func TestPrivate(t *testing.T) {
	s := newServer(t.TempDir())
	s.key = "test-only"
	j := Job{ID: "a", Kind: "photo", Refs: []string{"private"}, Status: "done"}
	if err := s.save(j); err != nil {
		t.Fatal(err)
	}
	b, _ := json.Marshal(s.state())
	if strings.Contains(string(b), "private") || strings.Contains(string(b), "test-only") || !strings.Contains(string(b), "done") {
		t.Fatal(string(b))
	}
}
func TestPrivateAPI(t *testing.T) {
	s := newServer(t.TempDir())
	s.origin = "http://127.0.0.1:10000"
	for _, v := range []struct {
		origin, key string
		want        int
	}{{"https://elsewhere.invalid", s.token, 403}, {s.origin, "bad", 403}, {s.origin, s.token, 200}} {
		r := httptest.NewRequest("POST", s.origin+"/api/state", nil)
		r.Header.Set("Origin", v.origin)
		r.Header.Set("X-Studio", v.key)
		w := httptest.NewRecorder()
		s.ServeHTTP(w, r)
		if w.Code != v.want {
			t.Fatal(w.Code)
		}
	}
}
func TestRestore(t *testing.T) {
	root := t.TempDir()
	s := newServer(root)
	j := Job{ID: "shortfilm", Kind: "slide", Story: &Recipe{Shots: []string{"img1", "sample1", "img3"}, Look: "电影", Seconds: 3}}
	if err := s.save(j); err != nil {
		t.Fatal(err)
	}
	restored := newServer(root).jobs[j.ID]
	if restored.Story == nil || restored.Story.Shots[2] != "img3" {
		t.Fatal(restored)
	}
}

type fakeHTTP func(*http.Request) (*http.Response, error)

func (f fakeHTTP) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
func TestLocalAPIRoundTrip(t *testing.T) {
	root := t.TempDir()
	s := newServer(root)
	s.origin = "http://127.0.0.1:15000"
	s.key = "test-only"
	send := func(path, body string) Job {
		t.Helper()
		req := httptest.NewRequest("POST", s.origin+"/api/"+path, strings.NewReader(body))
		req.Header.Set("Origin", s.origin)
		req.Header.Set("X-Studio", s.token)
		w := httptest.NewRecorder()
		s.ServeHTTP(w, req)
		if w.Code != 200 || strings.Contains(w.Body.String(), "test-only") || strings.Contains(w.Body.String(), "base64") {
			t.Fatal(w.Code, w.Body.String())
		}
		var v struct{ Jobs []Job }
		if err := json.Unmarshal(w.Body.Bytes(), &v); err != nil || len(v.Jobs) == 0 {
			t.Fatal(w.Body.String())
		}
		return v.Jobs[0]
	}
	old := http.DefaultTransport
	defer func() { http.DefaultTransport = old }()
	posts := 0
	http.DefaultTransport = fakeHTTP(func(r *http.Request) (*http.Response, error) {
		t.Helper()
		result := ""
		if r.URL.Host == "example.invalid" {
			if r.Header.Get("Authorization") != "" {
				t.Fatal("credential on media")
			}
			result = "0000ftypisom0000"
		} else {
			if !strings.HasPrefix(r.URL.String(), base+"/") || r.Header.Get("Authorization") != "Bearer test-only" {
				t.Fatal("wrong endpoint")
			}
			if r.Method == "POST" {
				posts++
			}
			switch r.URL.Path {
			case "/api/plan/v3/images/generations":
				result = `{"data":[{"b64_json":"iVBORw0KGgoAAAANSUhEUg=="}]}`
			case "/api/plan/v3/contents/generations/tasks":
				result = `{"id":"cgt-1"}`
			case "/api/plan/v3/contents/generations/tasks/cgt-1":
				if r.Method != "GET" {
					t.Fatal("polling replayed creation")
				}
				result = `{"status":"succeeded","content":{"video_url":"https://example.invalid/a.mp4"}}`
			default:
				t.Fatal(r.URL)
			}
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(result))}, nil
	})
	j := send("create", `{"kind":"photo","prompt":"图","model":"doubao-seedream-5.5","ratio":"1:1","quality":"1K","refs":["data:image/png;base64,AA"]}`)
	if j.Status != "done" {
		t.Fatal(j)
	}
	time.Sleep(3 * time.Millisecond)
	s.config.Tier = "Large"
	j = send("create", `{"kind":"movie","prompt":"动","model":"doubao-seedance-2.5","ratio":"16:9","quality":"720p","seconds":5}`)
	if j.Status != "waiting" || j.Remote != "cgt-1" {
		t.Fatal(j)
	}
	s = newServer(root)
	s.key = "test-only"
	s.origin = "http://127.0.0.1:15000"
	j = send("poll", `{"id":"`+j.ID+`"}`)
	if j.Status != "done" || posts != 2 {
		t.Fatal(j, posts)
	}
}
