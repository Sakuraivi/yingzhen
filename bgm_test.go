package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http/httptest"
	"strings"
	"testing"
)

func studioRequest(s *Server, path string, body io.Reader) *httptest.ResponseRecorder {
	s.origin = "http://127.0.0.1:10000"
	req := httptest.NewRequest("POST", s.origin+"/api/"+path, body)
	req.Header.Set("Origin", s.origin)
	req.Header.Set("X-Studio", s.token)
	rec := httptest.NewRecorder()
	s.ServeHTTP(rec, req)
	return rec
}

// A few mono PCM samples in an 8 kHz WAV.
const tinyWave = "RIFF,\x00\x00\x00WAVEfmt \x10\x00\x00\x00\x01\x00\x01\x00\x40\x1f\x00\x00\x80\x3e\x00\x00\x02\x00\x10\x00data\x08\x00\x00\x00\x01\x00\x02\x00\x03\x00\x04\x00"

func TestLocalMusic(t *testing.T) {
	root := t.TempDir()
	uploaded := studioRequest(newServer(root), "music", strings.NewReader(tinyWave))
	var track struct{ ID string }
	if uploaded.Code != 200 || json.Unmarshal(uploaded.Body.Bytes(), &track) != nil || track.ID == "" {
		t.Fatal(uploaded.Code, uploaded.Body.String())
	}
	restarted := newServer(root)
	restored := studioRequest(restarted, "music-read", bytes.NewReader(uploaded.Body.Bytes()))
	if restored.Code != 200 || restored.Body.String() != tinyWave {
		t.Fatal(restored.Code, "audio changed on reload")
	}
	state := studioRequest(restarted, "state", nil)
	if !strings.Contains(state.Body.String(), `"jobs":[]`) || strings.Contains(state.Body.String(), track.ID) {
		t.Fatal("private track appeared in history")
	}
}

func TestLocalMusicChecks(t *testing.T) {
	s := newServer(t.TempDir())
	for _, bad := range []string{"not audio", "RIFF0000WEBPfake image", "<script>ignored</script>"} {
		got := studioRequest(s, "music", strings.NewReader(bad))
		if got.Code != 400 || !json.Valid(got.Body.Bytes()) {
			t.Errorf("accepted invalid music %q", bad)
		}
	}
	for _, path := range []string{"music", "music-read", "music-list"} {
		req := httptest.NewRequest("POST", s.origin+"/api/"+path, strings.NewReader(tinyWave))
		req.Header.Set("Origin", s.origin)
		rec := httptest.NewRecorder()
		s.ServeHTTP(rec, req)
		if rec.Code != 403 {
			t.Fatal("missing token accepted", path)
		}
	}
	out := studioRequest(s, "music-read", strings.NewReader(`{"id":"../settings"}`))
	if out.Code != 400 {
		t.Fatal("accepted a path")
	}
}

func TestLocalMusicStoryboard(t *testing.T) {
	root := t.TempDir()
	s := newServer(root)
	upload := studioRequest(s, "music", strings.NewReader(tinyWave))
	var track struct{ ID string }
	if json.Unmarshal(upload.Body.Bytes(), &track) != nil || track.ID == "" {
		t.Fatal(upload.Code)
	}
	text := strings.Repeat("月🌛", 4000)
	board := M{"mode": "精简", "script": text, "source": text, "music": "我的音乐", "musicId": track.ID, "musicName": "夜曲.wav", "placement": "底部", "fontSize": 1.2, "rate": 0.9, "limit": 6}
	request, _ := json.Marshal(M{"op": "save", "board": board})
	save := studioRequest(s, "board", bytes.NewReader(request))
	var result struct{ ID string }
	if save.Code != 200 || json.Unmarshal(save.Body.Bytes(), &result) != nil || result.ID == "" {
		t.Fatal(save.Code, save.Body.String())
	}
	load := studioRequest(newServer(root), "board", strings.NewReader(`{"op":"load","id":"`+result.ID+`"}`))
	var restored M
	if load.Code != 200 || json.Unmarshal(load.Body.Bytes(), &restored) != nil {
		t.Fatal(load.Code)
	}
	for _, key := range []string{"mode", "script", "source", "music", "musicId", "musicName", "placement", "fontSize", "rate"} {
		if restored[key] != board[key] {
			t.Error("field did not survive round trip", key)
		}
	}
	board["musicId"] = "../settings"
	bad, _ := json.Marshal(M{"op": "save", "board": board})
	if studioRequest(s, "board", bytes.NewReader(bad)).Code != 400 {
		t.Error("path accepted as track id")
	}
}

func TestMusicShelf(t *testing.T) {
	root := t.TempDir()
	s := newServer(root)
	if resp := studioRequest(s, "music-list", nil); resp.Code != 200 || strings.TrimSpace(resp.Body.String()) != "[]" {
		t.Fatal(resp.Code, resp.Body.String())
	}
	add := studioRequest(s, "music?name=风吹过.wav&duration=24.5", strings.NewReader(tinyWave))
	var a struct{ ID string }
	if add.Code != 200 || json.Unmarshal(add.Body.Bytes(), &a) != nil || a.ID == "" {
		t.Fatal(add.Code, add.Body.String())
	}
	if resp := studioRequest(s, "music?name=..%2Fbad.wav", strings.NewReader(tinyWave)); resp.Code != 400 {
		t.Error("unsafe metadata accepted")
	}
	legacy := studioRequest(s, "music", strings.NewReader(tinyWave))
	var old struct{ ID string }
	if json.Unmarshal(legacy.Body.Bytes(), &old) != nil {
		t.Fatal("missing legacy music")
	}
	b := Board{Limit: 3, Music: "我的音乐", MusicID: old.ID, MusicName: "旧曲.wav", MusicStart: 1.5}
	if err := s.saveBoard(&b); err != nil {
		t.Fatal(err)
	}
	list := studioRequest(newServer(root), "music-list", nil)
	var items []struct {
		ID, Name string
		Duration float64
	}
	if list.Code != 200 || json.Unmarshal(list.Body.Bytes(), &items) != nil || len(items) != 2 {
		t.Fatal(list.Code, list.Body.String())
	}
	for _, item := range items {
		if item.ID == a.ID && item.Name == "风吹过.wav" && item.Duration == 24.5 {
			continue
		}
		if item.ID == old.ID && item.Name == "旧曲.wav" {
			continue
		}
		t.Fatal(item)
	}
	if saved, e := s.readBoard(b.ID); e != nil || saved.MusicStart != 1.5 {
		t.Fatal("start not saved")
	}
	b.MusicStart = -1
	if s.saveBoard(&b) == nil {
		t.Fatal("negative start saved")
	}
}
