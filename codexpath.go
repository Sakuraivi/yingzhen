package main

import (
	"encoding/binary"
	"errors"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
)

func findCodex() (string, error) {
	home, _ := os.UserHomeDir()
	cwd, err := os.Getwd()
	if err != nil {
		return "", errors.New("无法确认当前目录，请重新启动映帧。")
	}
	temp := []string{os.TempDir()}
	if runtime.GOOS != "windows" {
		temp = append(temp, "/tmp", "/var/tmp")
	} else {
		temp = append(temp, filepath.Join(os.Getenv("SystemRoot"), "Temp"))
	}
	for _, d := range temp {
		if resolved, e := filepath.EvalSymlinks(d); e == nil && resolved != d {
			temp = append(temp, resolved)
		}
	}
	for _, p := range codexLocations(runtime.GOOS, runtime.GOARCH, home) {
		if real, ok := nativeCodex(p, cwd, temp); ok {
			return real, nil
		}
	}
	return "", errors.New("未找到 Codex CLI，请安装或更新官方客户端 / CLI，再重新启动映帧。")
}

// Resolve symlinks but never ask a shell, PATHEXT, or a package manager to run
// a wrapper. File magic distinguishes native binaries from npm's launch scripts.
// It does not authenticate the publisher of software installed by the user.
func nativeCodex(path, cwd string, temp []string) (string, bool) {
	allowed := func(p string) bool {
		if !filepath.IsAbs(p) || strings.HasPrefix(p, `\\`) || strings.EqualFold(filepath.Dir(p), cwd) {
			return false
		}
		for _, d := range temp {
			if !filepath.IsAbs(d) {
				continue
			}
			if rel, e := filepath.Rel(strings.ToLower(d), strings.ToLower(p)); e == nil && filepath.IsLocal(rel) {
				return false
			}
		}
		return runtime.GOOS != "windows" || strings.EqualFold(filepath.Ext(p), ".exe")
	}
	if !allowed(path) {
		return "", false
	}
	info, e := os.Stat(path)
	if e != nil || !info.Mode().IsRegular() || (runtime.GOOS != "windows" && info.Mode()&0111 == 0) {
		return "", false
	}
	real, e := filepath.EvalSymlinks(path)
	if e != nil || !allowed(real) {
		return "", false
	}
	f, e := os.Open(real)
	if e != nil {
		return "", false
	}
	defer f.Close()
	var header [64]byte
	if _, e = f.ReadAt(header[:], 0); e != nil {
		return "", false
	}
	switch runtime.GOOS {
	case "windows":
		if string(header[:2]) != "MZ" {
			return "", false
		}
		offset := binary.LittleEndian.Uint32(header[60:])
		var signature [4]byte
		_, e = f.ReadAt(signature[:], int64(offset))
		return real, e == nil && string(signature[:]) == "PE\x00\x00"
	case "darwin":
		// 64-bit thin and universal Mach-O binaries.
		magic := binary.BigEndian.Uint32(header[:4])
		return real, magic == 0xcffaedfe || magic == 0xcafebabe || magic == 0xcafebabf
	default:
		return real, string(header[:4]) == "\x7fELF"
	}
}

func codexLocations(platform, arch, home string) []string {
	var paths, dirs, npmRoots, versioned []string
	name, tag, cpu := "codex", "x64", "x86_64"
	if arch == "arm64" {
		tag, cpu = "arm64", "aarch64"
	}
	triple, packageOS := cpu+"-apple-darwin", "darwin"
	switch platform {
	case "darwin":
		for _, root := range []string{"/Applications", filepath.Join(home, "Applications")} {
			for _, app := range []string{"ChatGPT.app", "Codex.app"} {
				resources := filepath.Join(root, app, "Contents", "Resources")
				paths = append(paths, filepath.Join(resources, "codex-cli", "CodexCLI.app", "Contents", "MacOS", "codex"), filepath.Join(resources, "codex"))
			}
		}
		dirs = append(dirs, filepath.Join(home, ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin")
	case "windows":
		name, triple, packageOS = "codex.exe", cpu+"-pc-windows-msvc", "win32"
		local, roaming, programs := os.Getenv("LOCALAPPDATA"), os.Getenv("APPDATA"), os.Getenv("ProgramFiles")
		if local == "" {
			local = filepath.Join(home, "AppData", "Local")
		}
		if roaming == "" {
			roaming = filepath.Join(home, "AppData", "Roaming")
		}
		desktop := filepath.Join(local, "OpenAI", "Codex", "bin")
		dirs = append(dirs, desktop, filepath.Join(local, "Programs", "OpenAI", "Codex", "bin"), filepath.Join(home, ".local", "bin"),
			filepath.Join(local, "Microsoft", "WinGet", "Links"), filepath.Join(programs, "WinGet", "Links"))
		// Only the known one-level version directories, never a recursive search.
		for _, pattern := range []string{
			filepath.Join(desktop, "*", "codex.exe"),
			filepath.Join(programs, "WindowsApps", "OpenAI.Codex_*__2p2nqsd0c76g0", "app", "resources", "codex.exe"),
			filepath.Join(local, "Microsoft", "WinGet", "Packages", "OpenAI.Codex_*", "codex-"+triple+".exe"),
		} {
			if !filepath.IsAbs(pattern) || strings.HasPrefix(pattern, `\\`) {
				continue
			}
			matches, _ := filepath.Glob(pattern)
			slices.Reverse(matches)
			versioned = append(versioned, matches...)
		}
		dirs = append(dirs, filepath.Join(roaming, "npm"))
	default:
		triple, packageOS = cpu+"-unknown-linux-musl", "linux"
	}
	// Skip a PATH entry for the working directory before expanding npm
	// locations under it, including when the entry is an absolute path.
	cwd, _ := os.Getwd()
	for _, dir := range filepath.SplitList(os.Getenv("PATH")) {
		if filepath.IsAbs(dir) && !strings.EqualFold(filepath.Clean(dir), cwd) {
			dirs = append(dirs, dir)
		}
	}
	for _, dir := range dirs {
		if !filepath.IsAbs(dir) || strings.HasPrefix(dir, `\\`) {
			continue
		}
		paths = append(paths, filepath.Join(dir, name))
		if platform == "windows" {
			npmRoots = append(npmRoots, filepath.Join(dir, "node_modules", "@openai"))
		} else if filepath.Base(dir) == "bin" {
			npmRoots = append(npmRoots, filepath.Join(filepath.Dir(dir), "lib", "node_modules", "@openai"))
		}
	}
	// npm can hoist the architecture package or leave it nested. Older
	// distributions use vendor/<triple>/codex instead of vendor/<triple>/bin.
	pkg := "codex-" + packageOS + "-" + tag
	for _, root := range npmRoots {
		base := filepath.Join(root, "codex")
		for _, dir := range []string{filepath.Join(base, "node_modules", "@openai", pkg), filepath.Join(root, pkg), base} {
			for _, bin := range []string{"bin", "codex"} {
				paths = append(paths, filepath.Join(dir, "vendor", triple, bin, name))
			}
		}
	}
	return append(paths, versioned...)
}
