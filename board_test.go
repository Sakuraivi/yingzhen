package main

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func draftForTest() Board {
	return Board{Title: "测试", Script: "清晨。夜里。", Style: "旅行插画", Subject: "穿橙色外套的人", Ratio: "16:9", Quality: "1080p", Limit: 4, Anchor: true, Shots: []Shot{{Line: "清晨。", Visual: "海边日出"}, {Line: "夜里。", Visual: "月下散步"}}}
}
func TestBoardSave(t *testing.T) {
	root := t.TempDir()
	s := newServer(root)
	b := draftForTest()
	if err := s.saveBoard(&b); err != nil {
		t.Fatal(err)
	}
	prior := b
	b.Title = "2"
	if err := s.saveBoard(&b); err != nil {
		t.Fatal(err)
	}
	if s.saveBoard(&prior) == nil {
		t.Fatal("stale write")
	}
	copy, err := newServer(root).readBoard(b.ID)
	if err != nil || copy.Title != "2" || copy.Shots[1].Visual != "月下散步" {
		t.Fatal(copy, err)
	}
	if _, e := s.readBoard("../key"); e == nil {
		t.Fatal("bad id")
	}
}

func TestFrameRecovery(t *testing.T) {
	root := t.TempDir()
	s := newServer(root)
	s.key = "test-only"
	b := draftForTest()
	if e := s.saveBoard(&b); e != nil {
		t.Fatal(e)
	}
	old := http.DefaultTransport
	defer func() { http.DefaultTransport = old }()
	n := 0
	http.DefaultTransport = fakeHTTP(func(r *http.Request) (*http.Response, error) {
		n++
		var v map[string]any
		json.NewDecoder(r.Body).Decode(&v)
		if r.URL.String() != base+"/images/generations" || v["model"] != "doubao-seedream-5.0-flash" || !strings.Contains(v["prompt"].(string), b.Subject) {
			t.Fatal(v)
		}
		if n == 2 {
			if v["image"] == nil {
				t.Fatal("first image missing")
			}
			return nil, errors.New("disconnected")
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(`{"data":[{"b64_json":"iVBORw0KGgoAAAANSUhEUg=="}]}`))}, nil
	})
	if e := s.makeFrame(&b, 0); e != nil {
		t.Fatal(e)
	}
	if b.Shots[0].Image == "" {
		t.Fatal(b)
	}
	s.makeFrame(&b, 0)
	if n != 1 {
		t.Fatal("duplicate")
	}
	s.makeFrame(&b, 1)
	s = newServer(root)
	s.key = "test-only"
	b, _ = s.readBoard(b.ID)
	if b.Shots[0].Image == "" || b.Shots[1].Pending == "" || b.Shots[1].Issue == "" {
		t.Fatal("missing state")
	}
	s.makeFrame(&b, 1)
	if n != 2 {
		t.Fatal("replayed")
	}
}
func TestCaptionFile(t *testing.T) {
	s := newServer(t.TempDir())
	b := draftForTest()
	if err := s.saveBoard(&b); err != nil {
		t.Fatal(err)
	}
	meta := MovieInfo{ID: b.ID, Revision: b.Revision, Ratio: b.Ratio, Frames: 142, SRT: "1\r\n00:00:00,200 --> 00:00:01,900\r\n测试\r\n"}
	if e := s.saveMovie(meta, strings.NewReader("0000ftypisom....")); e != nil {
		t.Fatal(e)
	}
	for _, j := range s.jobs {
		if !j.HasSRT || j.BoardID != b.ID || j.Status != "done" {
			t.Fatal(j)
		}
		p := s.path(j)
		data, e := os.ReadFile(strings.TrimSuffix(p, filepath.Ext(p)) + ".srt")
		if e != nil || !strings.Contains(string(data), "测试") {
			t.Fatal(e)
		}
	}
	if len(s.jobs) != 1 {
		t.Fatal("no job")
	}
}

// Simulate a crash between the durable image job and the final board write.
func TestReattachFinishedFrame(t *testing.T) {
	root := t.TempDir()
	s := newServer(root)
	b := draftForTest()
	b.Shots[0].Pending = "completed"
	if err := s.saveBoard(&b); err != nil {
		t.Fatal(err)
	}
	j := Job{ID: "completed", BoardID: b.ID, Kind: "photo", Status: "done"}
	if err := s.save(j); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(s.path(j), []byte("complete"), 0600); err != nil {
		t.Fatal(err)
	}
	reopened, err := newServer(root).readBoard(b.ID)
	if err != nil || reopened.Shots[0].Image != j.ID || reopened.Shots[0].Pending != "" {
		t.Fatal("charged frame not linked after restart", err)
	}
}

func TestLiteraryImagesOmitManuscript(t *testing.T) {
	s := newServer(t.TempDir())
	s.key = "test-only"
	b := draftForTest()
	b.Literary = true
	b.Style = "书页版画"
	b.Subject = "琥珀色暮光"
	b.Author = "特定署名"
	b.Angle = "特定解读"
	b.Shots[0].Line = "某篇不应提交的故事正文"
	b.Shots[1].Image = "plate_sea_1"
	if err := s.saveBoard(&b); err != nil {
		t.Fatal(err)
	}
	old := http.DefaultTransport
	defer func() { http.DefaultTransport = old }()
	n := 0
	http.DefaultTransport = fakeHTTP(func(r *http.Request) (*http.Response, error) {
		n++
		payload, _ := io.ReadAll(r.Body)
		for _, s := range []string{b.Author, b.Angle, b.Script, b.Shots[0].Line, b.Shots[1].Visual} {
			if strings.Contains(string(payload), s) {
				t.Fatal("unexpected story context")
			}
		}
		if r.URL.String() != base+"/images/generations" || !strings.Contains(string(payload), b.Shots[0].Visual) {
			t.Fatal("wrong request")
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(`{"data":[{"b64_json":"iVBORw0KGgoAAAANSUhEUg=="}]}`))}, nil
	})
	if e := s.makeFrame(&b, 1); e != nil || n != 0 {
		t.Fatal(e)
	}
	if e := s.makeFrame(&b, 0); e != nil || n != 1 {
		t.Fatal(e)
	}
}
