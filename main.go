package main

import (
	"crypto/rand"
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

//go:embed ui/*
var files embed.FS
var site, _ = fs.Sub(files, "ui")
var assets = http.FileServer(http.FS(site))

func (s *Server) action(r *http.Request) error {
	cmd := strings.TrimPrefix(r.URL.Path, "/api/")
	if cmd == "state" {
		return nil
	}
	if cmd == "folder" {
		if err := os.MkdirAll(s.root, 0700); err != nil {
			return err
		}
		return open(s.root)
	}
	if !s.busy.CompareAndSwap(false, true) {
		return errors.New("上一个操作尚未结束")
	}
	defer s.busy.Store(false)
	if cmd == "complete" {
		return s.receiveMovie(r)
	}
	if cmd == "import" {
		return s.importImage(r.Body)
	}
	if cmd == "settings" {
		return s.settings(r.Body)
	}
	if cmd == "exit" {
		if s.writing.Load() {
			return errors.New("请先停止 Codex 写稿，或等待写稿完成")
		}
		go func() { time.Sleep(time.Second); os.Exit(0) }()
		return nil
	}
	var j Job
	var request *http.Request
	var err error
	if cmd == "export" {
		j.Kind = "slide"
		if meta := r.URL.Query().Get("story"); meta != "" {
			if err := json.Unmarshal([]byte(meta), &j.Story); err != nil || j.Story == nil || len(j.Story.Shots) > 20 || j.Story.Seconds < 1 || j.Story.Seconds > 10 {
				return errors.New("分镜参数无效")
			}
		}
		j.Prompt = strings.TrimSpace(r.URL.Query().Get("title"))
		j.Quality = r.URL.Query().Get("q")
		j.Ratio = r.URL.Query().Get("ratio")
		j.Model = "H.264"
	} else if err = json.NewDecoder(r.Body).Decode(&j); err != nil {
		return errors.New("提交内容过大或数据格式无效")
	}
	switch cmd {
	case "forget", "poll":
		s.mu.Lock()
		old, ok := s.jobs[j.ID]
		s.mu.Unlock()
		if !ok {
			return errors.New("记录已移除")
		}
		if cmd == "forget" {
			if e := os.Remove(filepath.Join(s.root, ".studio", "job-"+old.ID+".json")); e != nil {
				return e
			}
			s.mu.Lock()
			delete(s.jobs, old.ID)
			s.mu.Unlock()
			return nil
		}
		j = old
		if j.Kind != "movie" || j.Remote == "" || j.Status == "done" {
			return errors.New("没有可查询的任务")
		}
		request, err = poll(j.Remote, s.key)
	case "create", "export":
		if cmd == "create" {
			j.Story = nil
			j.BoardID = ""
			j.HasSRT = false
			request, err = create(j, s.config.Tier, s.key)
		}
		j.ID = rand.Text()
		j.Date = time.Now().UnixMilli()
		j.Remote = ""
	default:
		return errors.New("没有这项操作")
	}
	if err != nil {
		return err
	}
	j.Refs = nil
	j.Error = ""
	j.Status = "working"
	if err = s.save(j); err != nil {
		return err
	}
	if cmd == "export" {
		err = s.store(j, r.Body)
	} else {
		err = s.run(&j, request, s.key)
	}
	if err != nil {
		j.Error = err.Error()
		j.Status = "error"
	} else if j.Status != "waiting" {
		j.Status = "done"
	}
	return s.save(j)
}
func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	h := w.Header()
	h.Set("Content-Security-Policy", "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Referrer-Policy", "no-referrer")
	h.Set("Cache-Control", "no-store")
	if "http://"+r.Host != s.origin {
		http.Error(w, "Forbidden", 403)
		return
	}
	if strings.HasPrefix(r.URL.Path, "/api/") {
		if r.Method != "POST" || r.Header.Get("Origin") != s.origin || r.Header.Get("X-Studio") != s.token {
			http.Error(w, "Forbidden", 403)
			return
		}
		s.last.Store(time.Now().Unix())
		limit := int64(52 << 20)
		if r.URL.Path == "/api/export" || r.URL.Path == "/api/complete" {
			limit = 1 << 30
		}
		r.Body = http.MaxBytesReader(w, r.Body, limit)
		h.Set("Content-Type", "application/json")
		var err error
		switch r.URL.Path {
		case "/api/writer":
			err = s.writerAPI(w, r, writerCLI{locate: findCodex, run: runCodex})
		case "/api/board":
			err = s.boardAPI(w, r)
		case "/api/music", "/api/music-read", "/api/music-list":
			err = s.musicAPI(w, r)
		default:
			if err = s.action(r); err == nil {
				json.NewEncoder(w).Encode(s.state())
			}
		}
		if err != nil {
			w.WriteHeader(400)
			json.NewEncoder(w).Encode(M{"error": err.Error()})
		}
		return
	}
	if strings.HasPrefix(r.URL.Path, "/media/") {
		s.mu.Lock()
		j, ok := s.jobs[strings.TrimPrefix(r.URL.Path, "/media/")]
		s.mu.Unlock()
		if !ok || j.Status != "done" || r.URL.Query().Get("t") != s.media {
			http.NotFound(w, r)
			return
		}
		if j.HasSRT && r.URL.Query().Get("sub") == "1" {
			h.Set("Content-Type", "text/plain; charset=utf-8")
			http.ServeFile(w, r, s.captionFile(j))
			return
		}
		if j.Kind == "photo" {
			h.Set("Content-Type", "image/png")
		} else {
			h.Set("Content-Type", "video/mp4")
		}
		http.ServeFile(w, r, s.path(j))
		return
	}
	if r.URL.Path == "/" || r.URL.Path == "/index.html" {
		h.Set("Content-Type", "text/html; charset=utf-8")
	}
	assets.ServeHTTP(w, r)
}
func main() {
	home, err := os.UserHomeDir()
	if err != nil {
		panic(err)
	}
	root := filepath.Join(home, "Pictures", "映帧作品")
	if os.Getenv("YINGZHEN_TEST_DIR") != "" {
		root = os.Getenv("YINGZHEN_TEST_DIR")
	}
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		panic(err)
	}
	s := newServer(root)
	s.origin = "http://" + listener.Addr().String()
	page := s.origin + "/#" + s.token
	if os.Getenv("YINGZHEN_TEST_DIR") != "" {
		fmt.Println(page)
	} else if err := open(page); err != nil {
		fmt.Println(page)
	}
	go func() {
		for {
			time.Sleep(time.Minute)
			if !s.busy.Load() && !s.writing.Load() && time.Now().Unix()-s.last.Load() > 600 {
				os.Exit(0)
			}
		}
	}()
	httpServer := http.Server{Handler: s, ReadHeaderTimeout: 8 * time.Second, IdleTimeout: 75 * time.Second}
	httpServer.Serve(listener)
}
