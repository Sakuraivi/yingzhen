//go:build !windows

package main

import "os/exec"

func configureCLI(cmd *exec.Cmd) {}
