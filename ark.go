package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"slices"
	"strings"
)

const base = "https://ark.cn-beijing.volces.com/api/plan/v3"
const tasks = "/contents/generations/tasks"

var idRE = regexp.MustCompile("^[a-zA-Z0-9_-]{1,160}$")

type Recipe struct {
	Shots   []string `json:"shots"`
	Title   string   `json:"title"`
	Seconds int      `json:"seconds"`
	Motion  string   `json:"motion"`
	Look    string   `json:"look"`
	Keep    bool     `json:"keep"`
	Fade    bool     `json:"fade"`
	Music   string   `json:"music"`
	Volume  int      `json:"volume"`
}
type Job struct {
	BoardID   string   `json:"boardId,omitempty"`
	HasSRT    bool     `json:"hasSRT,omitempty"`
	Story     *Recipe  `json:"story,omitempty"`
	ID        string   `json:"id,omitempty"`
	Kind      string   `json:"kind"`
	Prompt    string   `json:"prompt"`
	Model     string   `json:"model"`
	Ratio     string   `json:"ratio"`
	Quality   string   `json:"quality"`
	Seconds   int      `json:"seconds"`
	Watermark bool     `json:"watermark"`
	Audio     bool     `json:"audio"`
	Refs      []string `json:"refs,omitempty"`
	Remote    string   `json:"remote,omitempty"`
	Status    string   `json:"status,omitempty"`
	Date      int64    `json:"date,omitempty"`
	Error     string   `json:"error,omitempty"`
}
type M = map[string]any

func plan(path, key string, body any) (*http.Request, error) {
	if len(key) < 8 || strings.ContainsAny(key, " \t\r\n") {
		return nil, errors.New("请填写 Agent Plan 专属 Key")
	}
	method := "GET"
	var raw []byte
	if body != nil {
		raw, _ = json.Marshal(body)
		method = "POST"
	}
	r, e := http.NewRequest(method, base+path, bytes.NewReader(raw))
	if e != nil {
		return nil, e
	}
	r.Header.Set("Content-Type", "application/json")
	r.Header.Set("Authorization", "Bearer "+key)
	return r, nil
}
func create(q Job, tier, key string) (*http.Request, error) {
	sizes := map[string][2]int{"16:9": {1280, 720}, "9:16": {720, 1280}, "1:1": {1024, 1024}, "4:3": {1152, 864}, "3:4": {864, 1152}}
	wh, ok := sizes[q.Ratio]
	if !ok || strings.TrimSpace(q.Prompt) == "" {
		return nil, errors.New("请填写提示词并选择比例")
	}
	for _, ref := range q.Refs {
		if !strings.HasPrefix(ref, "data:image/png;base64,") && !strings.HasPrefix(ref, "data:image/jpeg;base64,") {
			return nil, errors.New("参考图格式不支持")
		}
	}
	switch q.Kind {
	case "photo":
		k := map[string]int{"1K": 2, "1.5K": 3, "2K": 4}[q.Quality]
		if k == 0 || len(q.Refs) > 10 || !slices.Contains([]string{"doubao-seedream-5.0-flash", "doubao-seedream-5.0-pro", "doubao-seedream-5.5"}, q.Model) {
			return nil, errors.New("图片配置无效")
		}
		body := M{"model": q.Model, "prompt": q.Prompt, "response_format": "b64_json", "output_format": "png", "watermark": q.Watermark, "size": fmt.Sprintf("%dx%d", wh[0]*k/2, wh[1]*k/2)}
		if len(q.Refs) > 0 {
			body["image"] = q.Refs
		}
		return plan("/images/generations", key, body)
	case "movie":
		if tier != "Large" && tier != "Max" {
			return nil, errors.New("Seedance 需要 Large 或 Max 套餐")
		}
		max := map[string]int{"doubao-seedance-2.5": 30, "doubao-seedance-2.5-flash": 30, "doubao-seedance-2.0": 15, "doubao-seedance-2.0-fast": 15, "doubao-seedance-2.0-mini": 15}[q.Model]
		hd := q.Quality == "1080p" && (q.Model == "doubao-seedance-2.0" || q.Model == "doubao-seedance-2.5")
		if !hd && q.Quality != "480p" && q.Quality != "720p" || q.Seconds > max || q.Seconds < 4 || len(q.Refs) > 2 {
			return nil, errors.New("视频参数无效")
		}
		content := []M{{"type": "text", "text": q.Prompt}}
		for i, u := range q.Refs {
			content = append(content, M{"type": "image_url", "image_url": M{"url": u}, "role": []string{"first_frame", "last_frame"}[i]})
			q.Ratio = "adaptive"
		}
		return plan(tasks, key, M{"model": q.Model, "content": content, "duration": q.Seconds, "resolution": q.Quality, "ratio": q.Ratio, "watermark": q.Watermark, "generate_audio": q.Audio})
	}
	return nil, errors.New("本地成片不调用 API")
}
func poll(id, key string) (*http.Request, error) {
	if !idRE.MatchString(id) {
		return nil, errors.New("任务 ID 无效")
	}
	return plan(tasks+"/"+id, key, nil)
}
