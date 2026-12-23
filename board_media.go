package main

import (
	"bytes"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"image/png"
	"io"
	"net/http"
	"os"
	"strings"
	"time"
)

type MovieInfo struct {
	ID       string
	Revision int
	Ratio    string
	Frames   int
	SRT      string
}

func (s *Server) captionFile(j Job) string { return strings.TrimSuffix(s.path(j), ".mp4") + ".srt" }
func (s *Server) saveMovie(m MovieInfo, video io.Reader) error {
	b, e := s.readBoard(m.ID)
	if e != nil || b.Revision != m.Revision {
		return errors.New("项目不一致，请保存后重新导出")
	}
	if len(m.SRT) > 200000 || m.SRT == "" || m.Frames < 1 || m.Frames > 24*300 {
		return errors.New("请检查短片长度和字幕")
	}
	title := strings.TrimSpace(b.Title)
	if title == "" {
		title = cutText(b.Script, 26)
	}
	j := Job{ID: rand.Text(), BoardID: b.ID, Kind: "script", Prompt: fmt.Sprintf("%s · %d 镜 · %.1f 秒", title, len(b.Shots), float64(m.Frames)/24), Model: "H.264", Ratio: m.Ratio, Quality: b.Quality, Date: time.Now().UnixMilli(), Status: "working"}
	if e = s.save(j); e != nil {
		return e
	}
	if e = s.store(j, video); e != nil {
		j.Status = "error"
		j.Error = e.Error()
		_ = s.save(j)
		return e
	}
	j.Status = "done"
	e = os.WriteFile(s.captionFile(j), []byte("\ufeff"+m.SRT), 0600)
	j.HasSRT = e == nil
	if saveErr := s.save(j); saveErr != nil {
		return saveErr
	}
	return e
}
func (s *Server) receiveMovie(r *http.Request) error {
	mp, e := r.MultipartReader()
	if e != nil {
		return e
	}
	p, e := mp.NextPart()
	if e != nil || p.FormName() != "info" {
		return errors.New("缺失短片信息")
	}
	var m MovieInfo
	if e = json.NewDecoder(io.LimitReader(p, 256<<10)).Decode(&m); e != nil {
		return e
	}
	video, e := mp.NextPart()
	if e != nil || video.FormName() != "movie" {
		return errors.New("缺失视频文件")
	}
	return s.saveMovie(m, video)
}
func (s *Server) importImage(r io.Reader) error {
	data, e := io.ReadAll(io.LimitReader(r, 24<<20))
	if e != nil || len(data) >= 24<<20 {
		return errors.New("请使用小于 24 MB 的图片")
	}
	cfg, e := png.DecodeConfig(bytes.NewReader(data))
	if e != nil || cfg.Width*cfg.Height > 25000000 {
		return errors.New("请使用有效的图片")
	}
	j := Job{ID: rand.Text(), Kind: "photo", Model: "本地导入", Ratio: fmt.Sprintf("%d×%d", cfg.Width, cfg.Height), Quality: "PNG", Prompt: "文案分镜 · 本地图片", Date: time.Now().UnixMilli(), Status: "done"}
	if e = s.store(j, bytes.NewReader(data)); e != nil {
		return e
	}
	return s.save(j)
}
