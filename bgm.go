package main

import (
	"bufio"
	"crypto/rand"
	"encoding/json"
	"errors"
	"io"
	"math"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"
)

const musicLimit = 40_000_000

func musicPath(id string) string {
	return filepath.Join(".studio", "music-"+id+".audio")
}

// The UI also decodes the audio before upload. Only inspect the container here.
func checkAudio(src io.Reader) (io.Reader, error) {
	reader := bufio.NewReader(src)
	h, err := reader.Peek(12)
	if err == nil {
		switch {
		case string(h[:4]) == "RIFF" && string(h[8:12]) == "WAVE",
			string(h[:4]) == "OggS",
			string(h[:3]) == "ID3",
			h[0] == 0xff && h[1]&0xe0 == 0xe0,
			string(h[4:8]) == "ftyp":
			return reader, nil
		}
	}
	return nil, errors.New("请选择 MP3、M4A、WAV、AAC 或 OGG 音乐文件")
}

func (s *Server) uploadMusic(src io.Reader) (string, error) {
	audio, err := checkAudio(src)
	if err != nil {
		return "", err
	}
	if err := os.MkdirAll(filepath.Join(s.root, ".studio"), 0700); err != nil {
		return "", err
	}
	dir, err := os.OpenRoot(s.root)
	if err != nil {
		return "", err
	}
	defer dir.Close()
	id := rand.Text()
	path := musicPath(id)
	f, err := dir.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_EXCL, 0600)
	if err != nil {
		return "", err
	}
	n, copyErr := io.Copy(f, io.LimitReader(audio, musicLimit))
	closeErr := f.Close()
	if copyErr != nil || closeErr != nil || n == 0 || n >= musicLimit {
		_ = dir.Remove(path)
		return "", errors.New("请使用小于 40 MB 的有效音频文件")
	}
	return id, nil
}

type musicEntry struct {
	ID       string  `json:"id"`
	Name     string  `json:"name"`
	Duration float64 `json:"duration"`
	added    int64
}

func validMusicName(name string) bool {
	return len(name) <= 1024 && utf8.ValidString(name) && !strings.ContainsAny(name, "/\\") && strings.IndexFunc(name, unicode.IsControl) < 0
}

// Metadata is local, optional, and never returned by /api/state. Projects made
// before the shared library kept the display name in their storyboard.
func (s *Server) musicList() ([]musicEntry, error) {
	list := []musicEntry{}
	root, err := os.OpenRoot(s.root)
	if err != nil {
		return nil, err
	}
	defer root.Close()
	dir, err := root.Open(".studio")
	if errors.Is(err, os.ErrNotExist) {
		return list, nil
	}
	if err != nil {
		return nil, err
	}
	defer dir.Close()
	files, err := dir.ReadDir(-1)
	if err != nil {
		return nil, err
	}
	var previous map[string]string
	for _, f := range files {
		if !strings.HasPrefix(f.Name(), "music-") || !strings.HasSuffix(f.Name(), ".audio") || !f.Type().IsRegular() {
			continue
		}
		id := strings.TrimSuffix(strings.TrimPrefix(f.Name(), "music-"), ".audio")
		if !idRE.MatchString(id) {
			continue
		}
		info, err := f.Info()
		if err != nil || !info.Mode().IsRegular() || info.Size() <= 0 || info.Size() >= musicLimit {
			continue
		}
		var entry musicEntry
		meta, e := root.Open(filepath.Join(".studio", "music-"+id+".json"))
		if e == nil {
			err = json.NewDecoder(io.LimitReader(meta, 8192)).Decode(&entry)
			meta.Close()
			if err != nil || entry.ID != id {
				continue
			}
		} else if errors.Is(e, os.ErrNotExist) {
			if previous == nil {
				previous = map[string]string{}
				for _, b := range s.boards() {
					if previous[b.MusicID] == "" {
						previous[b.MusicID] = b.MusicName
					}
				}
			}
			entry = musicEntry{ID: id, Name: previous[id]}
		} else {
			continue
		}
		if strings.TrimSpace(entry.Name) == "" || !validMusicName(entry.Name) {
			continue
		}
		entry.added = info.ModTime().UnixNano()
		list = append(list, entry)
	}
	sort.Slice(list, func(i, j int) bool { return list[i].added > list[j].added })
	return list, nil
}

func (s *Server) musicAPI(w http.ResponseWriter, r *http.Request) error {
	if r.URL.Path == "/api/music-list" {
		list, err := s.musicList()
		if err != nil {
			return errors.New("无法读取本机曲库")
		}
		return json.NewEncoder(w).Encode(list)
	}
	if r.URL.Path == "/api/music" {
		name := r.URL.Query().Get("name")
		duration, _ := strconv.ParseFloat(r.URL.Query().Get("duration"), 64)
		if !validMusicName(name) || math.IsNaN(duration) || duration < 0 || duration > 86400 {
			return errors.New("请检查配乐名称和时长")
		}
		if r.ContentLength >= musicLimit {
			return errors.New("请使用小于 40 MB 的音频文件")
		}
		id, err := s.uploadMusic(r.Body)
		if err != nil {
			return err
		}
		entry := musicEntry{ID: id, Name: name, Duration: duration}
		if name != "" {
			if err := s.write("music-"+id+".json", entry); err != nil {
				_ = os.Remove(filepath.Join(s.root, musicPath(id)))
				return errors.New("无法保存本机曲目")
			}
		}
		return json.NewEncoder(w).Encode(entry)
	}
	var q struct{ ID string }
	if err := json.NewDecoder(io.LimitReader(r.Body, 1024)).Decode(&q); err != nil || !idRE.MatchString(q.ID) {
		return errors.New("无效的配乐编号")
	}
	f, err := os.OpenInRoot(s.root, musicPath(q.ID))
	if err != nil {
		return errors.New("配乐文件不可用，请重新导入")
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil || !info.Mode().IsRegular() || info.Size() == 0 || info.Size() >= musicLimit {
		return errors.New("配乐文件已损坏或过大，请重新导入")
	}
	audio, err := checkAudio(f)
	if err != nil {
		return err
	}
	w.Header().Set("Content-Type", "application/octet-stream")
	// A disconnected browser can end the copy after headers have been sent.
	_, _ = io.CopyN(w, audio, info.Size())
	return nil
}
