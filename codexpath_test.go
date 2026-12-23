package main

import (
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"testing"
)

func TestNativeCodexOnly(t *testing.T) {
	dir := t.TempDir()
	filename := "codex"
	if runtime.GOOS == "windows" {
		filename += ".exe"
	}
	fake := filepath.Join(dir, filename)
	if err := os.WriteFile(fake, []byte("#!/bin/sh\necho not-a-cli\n"), 0755); err != nil {
		t.Fatal(err)
	}
	if _, ok := nativeCodex(fake, "", nil); ok {
		t.Fatal("accepted a script")
	}
	exe, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	if _, ok := nativeCodex(exe, "", nil); !ok {
		t.Fatal("rejected native binary")
	}
	if _, ok := nativeCodex(exe, filepath.Dir(exe), nil); ok {
		t.Fatal("accepted current directory")
	}
	if _, ok := nativeCodex(exe, "", []string{filepath.Dir(exe)}); ok {
		t.Fatal("accepted temporary directory")
	}
	if _, ok := nativeCodex(filename, "", nil); ok {
		t.Fatal("accepted relative path")
	}
	if runtime.GOOS != "windows" {
		alias := filepath.Join(dir, "symlink")
		if err := os.Symlink(exe, alias); err != nil {
			t.Fatal(err)
		}
		real, err := filepath.EvalSymlinks(exe)
		if err != nil {
			t.Fatal(err)
		}
		if _, ok := nativeCodex(alias, "", []string{filepath.Dir(real)}); ok {
			t.Fatal("accepted symlink into excluded directory")
		}
	}
}

func TestCodexLocations(t *testing.T) {
	home := t.TempDir()
	local := filepath.Join(home, "AppData", "Local")
	npm := filepath.Join(home, "AppData", "Roaming", "npm")
	t.Setenv("LOCALAPPDATA", local)
	t.Setenv("APPDATA", filepath.Dir(npm))
	t.Setenv("ProgramFiles", filepath.Join(home, "Program Files"))
	cwd, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	t.Setenv("PATH", "."+string(os.PathListSeparator)+cwd+string(os.PathListSeparator)+filepath.Join(home, "Tools"))
	win := codexLocations("windows", "amd64", home)
	for _, path := range []string{
		filepath.Join(local, "Programs", "OpenAI", "Codex", "bin", "codex.exe"),
		filepath.Join(local, "OpenAI", "Codex", "bin", "codex.exe"),
		filepath.Join(local, "Microsoft", "WinGet", "Links", "codex.exe"),
		filepath.Join(npm, "node_modules", "@openai", "codex", "node_modules", "@openai", "codex-win32-x64", "vendor", "x86_64-pc-windows-msvc", "bin", "codex.exe"),
		filepath.Join(home, "Tools", "codex.exe"),
	} {
		if !slices.Contains(win, path) {
			t.Errorf("missing %s", path)
		}
	}
	for _, p := range win {
		if !filepath.IsAbs(p) || filepath.Ext(p) != ".exe" || filepath.Dir(p) == cwd {
			t.Errorf("unexpected candidate %q", p)
		}
	}
	mac := codexLocations("darwin", "arm64", home)
	if runtime.GOOS != "windows" && mac[0] != "/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex" {
		t.Fatal("missing Mac desktop client")
	}
}
