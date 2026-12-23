package main

import (
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
	"unicode/utf8"
)

type Shot struct {
	Focus   string `json:"focus"`
	Punch   bool   `json:"punch"`
	Line    string `json:"line"`
	Visual  string `json:"visual"`
	Image   string `json:"image"`
	Pending string `json:"pending,omitempty"`
	Issue   string `json:"issue,omitempty"`
}
type Board struct {
	Literary   bool    `json:"literary,omitempty"`
	Author     string  `json:"author,omitempty"`
	Angle      string  `json:"angle,omitempty"`
	Excerpt    string  `json:"excerpt,omitempty"`
	ID         string  `json:"id"`
	Revision   int     `json:"revision"`
	Modified   int64   `json:"modified"`
	Title      string  `json:"title"`
	Script     string  `json:"script"`
	Source     string  `json:"source"`
	Subject    string  `json:"subject"`
	Style      string  `json:"style"`
	Limit      int     `json:"limit"`
	Anchor     bool    `json:"anchor"`
	Watermark  bool    `json:"watermark"`
	Shots      []Shot  `json:"shots"`
	Mode       string  `json:"mode"`
	FontSize   float64 `json:"fontSize"`
	Placement  string  `json:"placement"`
	MusicStart float64 `json:"musicStart"`
	MusicID    string  `json:"musicId"`
	MusicName  string  `json:"musicName"`
	Rate       float64 `json:"rate"`
	Music      string  `json:"music"`
	Volume     int     `json:"volume"`
	Subtitles  string  `json:"subtitles"`
	Ratio      string  `json:"ratio"`
	Quality    string  `json:"quality"`
	Motion     string  `json:"motion"`
	Look       string  `json:"look"`
	Keep       bool    `json:"keep"`
	Fade       bool    `json:"fade"`
	Batch      bool    `json:"batch"`
}

func (s *Server) readBoard(id string) (b Board, err error) {
	if !idRE.MatchString(id) {
		return b, errors.New("无效的项目编号")
	}
	data, e := os.ReadFile(filepath.Join(s.root, ".studio", "board-"+id+".json"))
	if e != nil || json.Unmarshal(data, &b) != nil || b.ID != id {
		return Board{}, errors.New("项目未找到或无法读取")
	}
	// Reconcile the small window between a committed job and a saved storyboard.
	for i := range b.Shots {
		shot := &b.Shots[i]
		if shot.Pending == "" || shot.Image != "" {
			continue
		}
		s.mu.Lock()
		j, ok := s.jobs[shot.Pending]
		s.mu.Unlock()
		if !ok || j.BoardID != id || j.Kind != "photo" || j.Status != "done" {
			continue
		}
		if _, err := os.Stat(s.path(j)); err == nil {
			shot.Image = j.ID
			shot.Pending = ""
			shot.Issue = ""
		}
	}
	return b, nil
}
func (s *Server) saveBoard(b *Board) error {
	if len(b.Shots) > 20 || b.Limit < 1 || b.Limit > 20 || len(b.Script) > 34000 || len(b.Source) > 34000 || len(b.Subject) > 2400 || len(b.Title) > 400 || len(b.Author) > 400 || len(b.Angle) > 800 || len(b.Excerpt) > 17000 {
		return errors.New("请检查文案长度和镜头数量")
	}
	if b.MusicID != "" && !idRE.MatchString(b.MusicID) || !validMusicName(b.MusicName) || b.MusicStart < 0 || b.MusicStart > 86400 {
		return errors.New("配乐信息无效，请重新导入")
	}
	for _, v := range b.Shots {
		if len(v.Focus) > 160 || len(v.Line) > 4800 || len(v.Visual) > 5400 || v.Image != "" && !idRE.MatchString(v.Image) || v.Pending != "" && !idRE.MatchString(v.Pending) {
			return errors.New("分镜内容有误或过长")
		}
	}
	if b.ID == "" {
		b.ID = rand.Text()
		b.Revision = 0
	} else {
		current, e := s.readBoard(b.ID)
		if e != nil {
			return e
		}
		if current.Revision != b.Revision {
			return errors.New("项目已有新版本，请从「我的项目」重新打开，避免覆盖")
		}
	}
	b.Modified = time.Now().UnixMilli()
	b.Revision++
	return s.write("board-"+b.ID+".json", b)
}
func (s *Server) boards() []Board {
	list := []Board{}
	records, _ := os.ReadDir(filepath.Join(s.root, ".studio"))
	for _, f := range records {
		if !strings.HasPrefix(f.Name(), "board-") || !strings.HasSuffix(f.Name(), ".json") {
			continue
		}
		id := strings.TrimSuffix(strings.TrimPrefix(f.Name(), "board-"), ".json")
		b, e := s.readBoard(id)
		if e == nil {
			list = append(list, b)
		}
	}
	sort.Slice(list, func(i, j int) bool { return list[i].Modified > list[j].Modified })
	return list
}
func cutText(s string, n int) string {
	if utf8.RuneCountInString(s) > n {
		return string([]rune(s)[:n])
	}
	return s
}

var artStyles = map[string]string{
	"书页版画": "原创套色版画，书页的纸纹颗粒，琥珀逆光与墨绿的深色前景，层次分明，中心偏上留出清晰的静物轮廓，仅描绘空景。",
	"光影剪影": "文学叙事插画，宽银幕光影，原创人物呈清晰的深色剪影。暖琥珀逆光穿过雾气，炭黑、暗金与一处朱红。轮廓分明，克制的颗粒和空间感，主体安排在画面中心偏上，角落和底部保持暗而简净。",
	"旅行插画": "复古旅行海报风插画，丝网版画的纸张颗粒，干净的块面，靛蓝、暖杏与浅金组成的有限色板，柔和侧光。",
	"电影写实": "电影摄影剧照，35mm 胶片，柔和漫反射自然光，真实皮肤与材质，低饱和青橙色调，细腻胶片颗粒。",
	"清透水彩": "水彩手绘插画，冷压纸纹，透明叠色，淡青与鹅黄，清晨漫射光，边缘自然晕染。",
	"东方水墨": "当代水墨画，宣纸、细笔轮廓、青绿山水与浅赭石，云雾留白，雅致克制。",
	"产品摄影": "真实商业静物摄影，清洁的明亮布景，柔光箱侧逆光，高级暖灰，保留产品结构和材质，主体轮廓清晰。",
	"立体绘本": "原创黏土微缩世界，圆润的手工造型，柔和的棚拍光，浅景深，统一的珊瑚橙与湖蓝色。",
}

const planFlash = "doubao-seedream-5.0-flash"

func (s *Server) anchor(id string) (string, error) {
	var data []byte
	var err error
	if id == "sample0" || id == "sample1" || id == "sample2" {
		data, err = files.ReadFile("ui/scene" + id[6:] + ".jpg")
		if err == nil {
			return "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(data), nil
		}
	} else {
		s.mu.Lock()
		j, ok := s.jobs[id]
		s.mu.Unlock()
		if ok && j.Kind == "photo" && j.Status == "done" {
			f, e := os.Open(s.path(j))
			if e == nil {
				defer f.Close()
				data, err = io.ReadAll(io.LimitReader(f, 24<<20))
			}
		}
	}
	if err != nil || len(data) == 0 || len(data) >= 24<<20 {
		return "", errors.New("找不到有效的首镜原图，请重新选图或关闭首镜参考")
	}
	return "data:image/png;base64," + base64.StdEncoding.EncodeToString(data), nil
}
func (s *Server) makeFrame(b *Board, idx int) error {
	if idx < 0 || idx >= len(b.Shots) || len(b.Shots) > b.Limit || b.Limit > 20 {
		return errors.New("镜头超出项目上限")
	}
	shot := &b.Shots[idx]
	if shot.Image != "" {
		return nil
	}
	if shot.Pending != "" {
		return errors.New("本镜头已有提交记录，请核对后手动决定是否重试")
	}
	style, ok := artStyles[b.Style]
	if !ok || strings.TrimSpace(shot.Visual) == "" {
		return errors.New("请选择风格并填写画面描述")
	}
	var story []string
	for _, v := range b.Shots {
		story = append(story, v.Line)
	}
	prompt := "为同一支叙事短片画一幅独立的完整画面。风格：" + style +
		"全片主体与场景设定：" + cutText(b.Subject, 220) + "。故事背景：" + cutText(strings.Join(story, " "), 200) +
		fmt.Sprintf("。当前为第 %d/%d 镜，只描绘这一镜：%s。", idx+1, len(b.Shots), cutText(shot.Visual, 480)) +
		"保持相同角色的外貌、服装、比例和物品设计，画面下方留出干净区域放字幕。不要生成文字、台词、标题、拼贴、多格或边框。"
	if b.Literary {
		prompt = "为一支文学解说短片绘制纯景物插图。风格：" + style +
			"。全片设定：" + cutText(b.Subject, 220) +
			fmt.Sprintf("。第 %d/%d 镜的构图参考：%s。", idx+1, len(b.Shots), cutText(shot.Visual, 480)) +
			"只画原创无人景观、建筑或静物。不要出现人物、角色剪影、影视画面、文字、台词、标志和边框。底部留暗部放字幕。"
	}
	j := Job{BoardID: b.ID, ID: rand.Text(), Kind: "photo", Model: planFlash, Quality: "2K", Watermark: b.Watermark, Ratio: b.Ratio, Prompt: prompt, Date: time.Now().UnixMilli(), Status: "working"}
	if idx > 0 && b.Anchor {
		ref, e := s.anchor(b.Shots[0].Image)
		if e != nil {
			return e
		}
		j.Refs = []string{ref}
		j.Prompt += "用参考图统一画风、色调和相同主体的身份，按照当前镜头改变构图和动作。"
	}
	req, e := create(j, s.config.Tier, s.key)
	if e != nil {
		return e
	}
	// Persist the claim before the only network POST. Failed and interrupted calls stay claimed.
	shot.Pending = j.ID
	if e = s.saveBoard(b); e != nil {
		return e
	}
	j.Refs = nil
	if e = s.save(j); e != nil {
		return e
	}
	if e = s.run(&j, req, s.key); e != nil {
		j.Error = e.Error()
		j.Status = "error"
		shot.Issue = j.Error
	} else {
		j.Status = "done"
		shot.Image = j.ID
		shot.Pending = ""
		shot.Issue = ""
	}
	if e = s.save(j); e != nil {
		return e
	}
	return s.saveBoard(b)
}

func (s *Server) boardAPI(w http.ResponseWriter, r *http.Request) error {
	var q struct {
		Op       string
		ID       string
		Revision int
		Index    int
		Board    Board
	}
	if json.NewDecoder(io.LimitReader(r.Body, 512<<10)).Decode(&q) != nil {
		return errors.New("无效的项目数据")
	}
	enc := json.NewEncoder(w)
	if !s.busy.CompareAndSwap(false, true) {
		return errors.New("正在处理其他任务，请稍后再试")
	}
	defer s.busy.Store(false)
	if q.Op == "list" {
		return enc.Encode(M{"items": s.boards()})
	}
	if q.Op == "save" {
		if err := s.saveBoard(&q.Board); err != nil {
			return err
		}
		return enc.Encode(q.Board)
	}
	b, e := s.readBoard(q.ID)
	if e != nil {
		return e
	}
	if q.Op == "load" {
		return enc.Encode(b)
	}
	if b.Revision != q.Revision {
		return errors.New("项目版本已更新，请重新打开")
	}
	switch q.Op {
	case "frame":
		if e = s.makeFrame(&b, q.Index); e != nil {
			return e
		}
	case "remove":
		if e = os.Remove(filepath.Join(s.root, ".studio", "board-"+b.ID+".json")); e != nil {
			return e
		}
	default:
		return errors.New("未知项目操作")
	}
	return enc.Encode(b)
}
