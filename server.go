package main

import (
	"bytes"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/zalando/go-keyring"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

const service = "local.yingzhen.ark"

type Settings struct {
	Tier     string `json:"tier"`
	Remember bool   `json:"remember"`
}
type Server struct {
	mu                              sync.Mutex
	key, root, token, media, origin string
	config                          Settings
	jobs                            map[string]Job
	busy, writing                   atomic.Bool
	last                            atomic.Int64
}

func newServer(root string) *Server {
	s := &Server{root: root, config: Settings{Tier: "Medium"}, jobs: map[string]Job{}, token: rand.Text(), media: rand.Text()}
	s.last.Store(time.Now().Unix())
	file, _ := os.ReadFile(filepath.Join(root, ".studio", "settings.json"))
	json.Unmarshal(file, &s.config)
	if s.config.Remember {
		s.key, _ = keyring.Get(service, "plan")
	}
	records, _ := os.ReadDir(filepath.Join(root, ".studio"))
	for _, rec := range records {
		if !strings.HasPrefix(rec.Name(), "job-") {
			continue
		}
		var j Job
		raw, _ := os.ReadFile(filepath.Join(root, ".studio", rec.Name()))
		if json.Unmarshal(raw, &j) == nil && idRE.MatchString(j.ID) {
			if j.Status == "working" {
				j.Status = "error"
				j.Error = "上次任务中断，请先核对用量或继续查询。"
			}
			s.jobs[j.ID] = j
		}
	}
	return s
}
func (s *Server) write(name string, obj any) error {
	path := filepath.Join(s.root, ".studio")
	if err := os.MkdirAll(path, 0700); err != nil {
		return err
	}
	b, _ := json.Marshal(obj)
	temp := filepath.Join(path, rand.Text()+".tmp")
	defer os.Remove(temp)
	if err := os.WriteFile(temp, b, 0600); err != nil {
		return err
	}
	return os.Rename(temp, filepath.Join(path, name))
}
func (s *Server) save(j Job) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	j.Refs = nil
	if err := s.write("job-"+j.ID+".json", j); err != nil {
		return err
	}
	s.jobs[j.ID] = j
	return nil
}
func (s *Server) state() M {
	s.mu.Lock()
	defer s.mu.Unlock()
	list := make([]Job, 0, len(s.jobs))
	for _, j := range s.jobs {
		list = append(list, j)
	}
	sort.Slice(list, func(a, b int) bool { return list[a].Date > list[b].Date })
	return M{"tier": s.config.Tier, "remember": s.config.Remember, "configured": s.key != "", "jobs": list, "media": s.media, "busy": s.busy.Load()}
}
func (s *Server) settings(r io.Reader) error {
	var v struct {
		Settings
		Key    string
		Forget bool
	}
	if json.NewDecoder(r).Decode(&v) != nil {
		return errors.New("请检查密钥设置")
	}
	switch v.Tier {
	case "Small", "Medium", "Large", "Max":
	default:
		return errors.New("套餐名称有误")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	k := strings.TrimSpace(v.Key)
	if k == "" {
		k = s.key
	}
	if v.Forget {
		k = ""
		v.Remember = false
	}
	if k != "" && (len(k) < 8 || len(k) > 512 || strings.IndexFunc(k, func(r rune) bool { return r < 33 || r > 126 }) >= 0) {
		return errors.New("仅粘贴专属 Key，不含 Bearer 或空格")
	}
	if v.Remember {
		if k == "" {
			return errors.New("请先填写专属 Key")
		}
		if keyring.Set(service, "plan", k) != nil {
			return errors.New("系统凭据保存失败，请取消勾选后重试")
		}
	} else if s.config.Remember || v.Forget {
		if e := keyring.Delete(service, "plan"); e != nil && !errors.Is(e, keyring.ErrNotFound) {
			return errors.New("系统凭据清除失败")
		}
	}
	if e := s.write("settings.json", v.Settings); e != nil {
		return e
	}
	s.config = v.Settings
	s.key = k
	return nil
}
func (s *Server) path(j Job) string {
	ext := ".mp4"
	if j.Kind == "photo" {
		ext = ".png"
	}
	return filepath.Join(s.root, "映帧-"+j.ID+ext)
}
func (s *Server) store(j Job, reader io.Reader) error {
	path := s.path(j)
	tmp := path + ".part"
	defer os.Remove(tmp)
	f, e := os.OpenFile(tmp, os.O_CREATE|os.O_WRONLY|os.O_EXCL, 0600)
	if e != nil {
		return e
	}
	buf := make([]byte, 12)
	_, e = io.ReadFull(reader, buf)
	if e != nil || j.Kind == "photo" && !bytes.HasPrefix(buf, []byte("\x89PNG\r\n\x1a\n")) || j.Kind != "photo" && string(buf[4:8]) != "ftyp" {
		f.Close()
		return errors.New("未收到有效的 PNG 或 MP4 文件")
	}
	n, e := io.Copy(f, io.LimitReader(io.MultiReader(bytes.NewReader(buf), reader), 1<<30))
	ce := f.Close()
	if e != nil {
		return e
	}
	if ce != nil {
		return ce
	}
	if n >= 1<<30 {
		return errors.New("单个作品需小于 1 GB")
	}
	return os.Rename(tmp, path)
}

type Problem struct {
	Message string `json:"message"`
}
type Result struct {
	ID     string
	Status string
	Error  *Problem
	Data   []struct {
		Base64 string `json:"b64_json"`
		URL    string
		Error  *Problem
	}
	Content struct {
		URL string `json:"video_url"`
	}
}

func query(req *http.Request, key string) (Result, error) {
	var result Result
	client := http.Client{Timeout: 360 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	resp, e := client.Do(req)
	if e != nil {
		return result, errors.New("请求未收到响应，请先核对方舟用量，避免重复提交")
	}
	defer resp.Body.Close()
	json.NewDecoder(io.LimitReader(resp.Body, 96<<20)).Decode(&result)
	problem := result.Error
	if len(result.Data) > 0 && result.Data[0].Error != nil {
		problem = result.Data[0].Error
	}
	if resp.StatusCode != 200 || problem != nil {
		hint := map[int]string{401: "请核对 Agent Plan 专属 Key", 403: "请检查套餐和模型权限", 429: "请检查额度或稍后再试", 404: "请核对模型名或任务 ID"}[resp.StatusCode]
		if hint == "" {
			hint = "方舟未能完成任务"
		}
		if problem != nil {
			hint += fmt.Sprintf(" · %.240s", strings.ReplaceAll(problem.Message, key, "***"))
		}
		return result, fmt.Errorf("%s (%d)", hint, resp.StatusCode)
	}
	return result, nil
}
func (s *Server) run(j *Job, req *http.Request, key string) error {
	a, e := query(req, key)
	if e != nil {
		return e
	}
	url := a.Content.URL
	if j.Kind == "photo" {
		if len(a.Data) == 0 {
			return errors.New("方舟未返回图片，请检查控制台")
		}
		if v := a.Data[0].Base64; v != "" {
			return s.store(*j, base64.NewDecoder(base64.StdEncoding, strings.NewReader(v)))
		}
		url = a.Data[0].URL
	} else {
		if j.Remote == "" && idRE.MatchString(a.ID) {
			j.Remote = a.ID
		}
		if j.Remote == "" {
			return errors.New("未收到视频任务编号，请先核对控制台")
		}
		if a.Status == "queued" || a.Status == "running" || a.Status == "" && url == "" {
			j.Status = "waiting"
			return nil
		}
		if a.Status != "succeeded" {
			return fmt.Errorf("云端任务已结束（%s）", a.Status)
		}
	}
	if !strings.HasPrefix(url, "https://") {
		return errors.New("文件地址无效")
	}
	client := http.Client{Timeout: 5 * time.Minute, CheckRedirect: func(r *http.Request, via []*http.Request) error {
		if r.URL.Scheme != "https" || len(via) > 4 {
			return errors.New("下载重定向无效")
		}
		return nil
	}}
	resp, e := client.Get(url)
	if e != nil {
		return errors.New("文件下载失败，请检查网络")
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return errors.New("作品下载失败或链接已过期")
	}
	return s.store(*j, resp.Body)
}
func open(target string) error {
	if runtime.GOOS == "windows" {
		if strings.HasPrefix(target, "http://") {
			return exec.Command("rundll32.exe", "url.dll,FileProtocolHandler", target).Start()
		}
		return exec.Command("explorer.exe", target).Start()
	}
	return exec.Command("open", target).Start()
}
