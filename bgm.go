package main

import (
	"bufio"
	"crypto/rand"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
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

func (s *Server) musicAPI(w http.ResponseWriter, r *http.Request) error {
	if r.URL.Path == "/api/music" {
		if r.ContentLength >= musicLimit {
			return errors.New("请使用小于 40 MB 的音频文件")
		}
		id, err := s.uploadMusic(r.Body)
		if err != nil {
			return err
		}
		return json.NewEncoder(w).Encode(M{"id": id})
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
