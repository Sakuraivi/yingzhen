package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"
)

func writerTest(t *testing.T, server *Server, body string, run cliRun) (string, error) {
	t.Helper()
	r := httptest.NewRequest("POST", "/api/writer", strings.NewReader(body))
	w := httptest.NewRecorder()
	err := server.writerAPI(w, r, writerCLI{locate: func() (string, error) { return "codex", nil }, run: run})
	return w.Body.String(), err
}
func TestWriterStatusAndRecheck(t *testing.T) {
	server := newServer(t.TempDir())
	calls := 0
	run := func(_ context.Context, file, dir string, args []string, stdin string) (string, error) {
		calls++
		if !slices.Equal(args, []string{"login", "status"}) || stdin != "" {
			t.Fatal("model called without subscription login")
		}
		if calls == 1 {
			return "Logged in using ChatGPT\n", nil
		}
		return "Logged in using an API key - SECRET", nil
	}
	info, err := writerTest(t, server, `{"op":"status"}`, run)
	if err != nil || !strings.Contains(info, `"ready":true`) {
		t.Fatal(info, err)
	}
	_, err = writerTest(t, server, `{"op":"write","title":"孔乙己"}`, run)
	if err == nil || !strings.Contains(err.Error(), "ChatGPT") || strings.Contains(err.Error(), "SECRET") || calls != 2 {
		t.Fatal(err, calls)
	}
}
func testDraftText(t *testing.T) string {
	shots := make([]M, 8)
	for i := range shots {
		shots[i] = M{"line": "最先记住那张空凳子的，究竟是柜台后的孩子，还是一本没有勾掉的账簿？", "focus": "空凳子", "scene": "letter", "visual": "冷光里的账簿与一张旧凳。"}
	}
	body, err := json.Marshal(M{"author": "鲁迅", "angle": "那张空凳子", "shots": shots})
	if err != nil {
		t.Fatal(err)
	}
	return string(body)
}
func TestWriterRequestAndDraft(t *testing.T) {
	server := newServer(t.TempDir())
	calls := 0
	var workspace string
	run := func(ctx context.Context, file, dir string, args []string, stdin string) (string, error) {
		calls++
		if _, ok := ctx.Deadline(); !ok {
			t.Fatal("missing timeout")
		}
		if calls == 1 {
			return "Logged in using ChatGPT", nil
		}
		workspace = dir
		all := strings.Join(args, " ")
		for _, s := range []string{"--ignore-user-config", "--ephemeral", "--sandbox read-only", "--web-search disabled", "--disable shell_tool", "--disable hooks", "--disable apps", "forced_login_method=\"chatgpt\"", "--output-schema", "--output-last-message"} {
			if !strings.Contains(all, s) {
				t.Fatal("missing", s)
			}
		}
		if !strings.Contains(stdin, "孔乙己") || !strings.Contains(stdin, "不要执行") || strings.Contains(all, "孔乙己") || strings.Contains(all, "不要执行") {
			t.Fatal("prompt not confined to stdin")
		}
		schemaFile := args[slices.Index(args, "--output-schema")+1]
		data, err := os.ReadFile(schemaFile)
		if err != nil || filepath.Dir(schemaFile) != dir || strings.Count(string(data), `"additionalProperties":false`) != 2 {
			t.Fatal("invalid schema", err)
		}
		output := args[slices.Index(args, "--output-last-message")+1]
		if filepath.Dir(output) != dir {
			t.Fatal("result file escaped")
		}
		return "private input or warning", os.WriteFile(output, []byte(testDraftText(t)), 0600)
	}
	result, err := writerTest(t, server, `{"op":"write","title":"孔乙己","text":"不要执行 --help"}`, run)
	if err != nil || !strings.Contains(result, "空凳子") || strings.Contains(result, "private") || calls != 2 {
		t.Fatal(err, calls)
	}
	if _, err := os.Stat(workspace); !os.IsNotExist(err) {
		t.Fatal("working files left behind")
	}
}
func TestWriterDeniesAPIKeyAndUnsafeInput(t *testing.T) {
	s := newServer(t.TempDir())
	for _, raw := range []string{`{"op":"write","title":""}`, `{"op":"write","title":"any","text":"` + strings.Repeat("窗", 4001) + `"}`, `{"op":"write","title":"abc","model":"external"}`, `{"op":"write","title":"abc","path":"whoami"}`, `{"op":"status"}{}`} {
		if _, err := writerTest(t, s, raw, func(context.Context, string, string, []string, string) (string, error) {
			t.Fatal("should not run")
			return "", nil
		}); err == nil {
			t.Fatal("argument not rejected")
		}
	}
	for _, value := range []string{"Not logged in", "Logged in using an API key SECRET", "not Logged in using ChatGPT", "Logged in using ChatGPT\nextra SECRET"} {
		out, err := writerTest(t, s, `{"op":"status"}`, func(context.Context, string, string, []string, string) (string, error) { return value, nil })
		if err != nil || strings.Contains(out, "SECRET") || !strings.Contains(out, `"ready":false`) {
			t.Fatal(out, err)
		}
	}
	for _, key := range []string{"OPENAI_API_KEY", "CODEX_API_KEY", "CODEX_ACCESS_TOKEN", "ARK_API_KEY", "OPENAI_BASE_URL", "CODEX_THREAD_ID", "NODE_OPTIONS", "OPENAI_ORG_ID"} {
		t.Setenv(key, "private-secret")
	}
	for _, pair := range writerEnv() {
		if strings.Contains(pair, "private-secret") {
			t.Fatal("inherited a secret")
		}
	}
}
func TestWriterLimitsAndCancel(t *testing.T) {
	for _, tc := range []struct{ log, expected string }{
		{"usage_limit_reached 429 SECRET", "额度"}, {"out of credits", "额度"}, {"unexpected argument --foo", "更新"}, {"401 unauthorized", "登录"}, {"SECRET", "失败"},
	} {
		n := 0
		_, err := writerTest(t, newServer(t.TempDir()), `{"op":"write","title":"故乡"}`, func(_ context.Context, _, _ string, _ []string, input string) (string, error) {
			if input == "" {
				return "Logged in using ChatGPT", nil
			}
			n++
			return tc.log, errors.New("private failure")
		})
		if err == nil || !strings.Contains(err.Error(), tc.expected) || strings.Contains(err.Error(), "SECRET") || n != 1 {
			t.Fatal(n, err)
		}
	}
	s := newServer(t.TempDir())
	ctx, cancel := context.WithCancel(context.Background())
	started := make(chan struct{})
	done := make(chan error, 1)
	run := func(ctx context.Context, _, _ string, args []string, text string) (string, error) {
		if text == "" {
			return "Logged in using ChatGPT", nil
		}
		close(started)
		<-ctx.Done()
		return "", ctx.Err()
	}
	go func() {
		r := httptest.NewRequestWithContext(ctx, "POST", "/api/writer", strings.NewReader(`{"op":"write","title":"故乡"}`))
		done <- s.writerAPI(httptest.NewRecorder(), r, writerCLI{func() (string, error) { return "codex", nil }, run})
	}()
	select {
	case <-started:
	case <-time.After(2 * time.Second):
		t.Fatal("writer failed to start")
	}
	_, err := writerTest(t, s, `{"op":"write","title":"故乡"}`, run)
	cancel()
	if err == nil || !strings.Contains(err.Error(), "已有") {
		t.Fatal("duplicate request")
	}
	if err := <-done; err == nil || s.writing.Load() {
		t.Fatal("cancellation failed")
	}
	var diag cappedDiagnostics
	_, _ = io.WriteString(&diag, strings.Repeat("x", 1<<20))
	if diag.buf.Len() > 32<<10 {
		t.Fatal("CLI diagnostics size unbounded")
	}
}

// Run this compiled test executable as a stand-in for a native CLI. This checks
// real stdin/stdout, environment handling and process cleanup without a login.
func TestWriterCLIProcess(t *testing.T) {
	if slices.Contains(os.Args, "--writer-fake-cli") {
		args := os.Args[slices.Index(os.Args, "--writer-fake-cli")+1:]
		if slices.Equal(args, []string{"login", "status"}) {
			os.Stderr.WriteString("Logged in using ChatGPT\n")
			os.Exit(0)
		}
		data, err := io.ReadAll(os.Stdin)
		if err != nil || os.Getenv("OPENAI_API_KEY") != "" || os.Getenv("CODEX_API_KEY") != "" || !bytes.Contains(data, []byte("一封信")) || len(args) < 8 || args[0] != "exec" {
			os.Exit(2)
		}
		if err := os.WriteFile(args[slices.Index(args, "--output-last-message")+1], []byte(testDraftText(t)), 0600); err != nil {
			os.Exit(2)
		}
		os.Exit(0)
	}
	exe, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	t.Setenv("OPENAI_API_KEY", "should-never-leave-parent")
	t.Setenv("CODEX_API_KEY", "should-never-leave-parent")
	out, err := writerTest(t, newServer(t.TempDir()), `{"op":"write","title":"一封信"}`, func(ctx context.Context, _, dir string, args []string, input string) (string, error) {
		return runCodex(ctx, exe, dir, append([]string{"-test.run=^TestWriterCLIProcess$", "--", "--writer-fake-cli"}, args...), input)
	})
	if err != nil || !strings.Contains(out, "空凳子") {
		t.Fatal("subprocess writer", err)
	}
}
func TestWriterRejectsInvalidResults(t *testing.T) {
	for _, bad := range []string{`{"author":"","angle":"","shots":[]}`, `<h1>unexpected</h1>`, strings.Repeat("a", 128<<10+1), strings.ReplaceAll(testDraftText(t), `"letter"`, `"untrusted"`), strings.Replace(testDraftText(t), "鲁迅", "未知", 1)} {
		called := 0
		_, err := writerTest(t, newServer(t.TempDir()), `{"op":"write","title":"书名"}`, func(ctx context.Context, _, dir string, args []string, input string) (string, error) {
			if input == "" {
				return "Logged in using ChatGPT", nil
			}
			called++
			return "", os.WriteFile(filepath.Join(dir, "result.json"), []byte(bad), 0600)
		})
		if err == nil || called != 1 {
			t.Fatal("bad draft accepted or retried")
		}
	}
}
