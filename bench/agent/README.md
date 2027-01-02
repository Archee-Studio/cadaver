# Cold-start headless agent CLI workflow on Linux

Measures a complete headless agent turn from a file on disk: read file bytes, open drawing, run a spatial window query (`[0..250, 0..250]`), look up and translate 64 scattered circles, audit the document (`0` errors), save patched bytes in memory (binary/text delta patch in Cadaver vs full write in `acadrust`), reopen, and verify all 64 targets moved with exact FNV-1a handle checksum parity across both DWG and DXF.

Medians across 8 alternating fresh processes pinned to logical CPU 2 on a 4-vCPU AMD EPYC Linux VM (Blood 0.0.24 vs `acadrust` 0.6.9 `198c1e27`, `rustc 1.100.1`). Raw samples are in [linux.csv](linux.csv) and hardware `perf stat` counters in [perf.csv](perf.csv).

| Case | Size | Rust ms | Blood ms | Speedup | Rust RSS | Blood RSS | Rust insns | Blood insns | Rust LLC misses | Blood LLC misses |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `loop-dwg` | 10,000 | 42.99 | 18.44 | 2.33× | 27.7 MiB | 12.3 MiB | 397.25M | 293.17M | 1.54M | 127.3K |
| `loop-dwg` | 100,000 | 642.95 | 186.08 | 3.46× | 207.7 MiB | 68.7 MiB | 3.85B | 2.65B | 22.06M | 2.30M |
| `loop-dxf` | 10,000 | 56.30 | 12.58 | 4.47× | 24.0 MiB | 12.8 MiB | 715.22M | 188.13M | 1.62M | 100.6K |
| `loop-dxf` | 100,000 | 813.74 | 155.16 | 5.24× | 174.2 MiB | 78.5 MiB | 7.04B | 1.87B | 21.64M | 2.21M |

## Reproduce

```sh
blood build bench/agent --release -o /tmp/agent
/tmp/agent gen 100000 /tmp/agent-data
/tmp/agent loop-dwg /tmp/agent-data/network_100000.dwg
/tmp/agent loop-dxf /tmp/agent-data/network_100000.dxf
```

## Blind first use

Run [the trial](trial.main.ts) with Bun from the repository root. Point `cli` at the executable under test. Pick a fresh directory outside the checkout and a seed from 0 through 4294967295.

```sh
cli=/path/to/cadaver
trial=/tmp/cadaver-trial
seed=123
bun bench/agent/trial.main.ts "$cli" "$trial" "$seed"
```

Give a fresh agent only the printed prompt and access to the trial directory. It contains the executable and a pipe drawing. Allow 100 seconds without hints. Record elapsed time, commands, failures and the reply. Pass just the JSON object from the reply as the last argument.

```sh
bun bench/agent/trial.main.ts "$cli" "$trial" "$seed" "$answer"
```

The grader exits nonzero on a mismatch. It rebuilds the expected drawing from the seed, checks the original bytes and reported counts, then compares each handle, type, layer, coordinate and radius in both outputs. One target crosses the window edge. A PIPE line, a circle on another layer and an outside PIPE circle must stay put. The grader checks the DWG signature and uses the original executable to decode and audit the DWG. It matches the submitted preview against a fresh CPU or GPU plot. `reference` means an exact match to a fresh CPU plot of the final DWG. Use `--check` instead of the answer in a fresh directory to run a scripted release check. Count only independent trials as first use. `help` counts bytes per command page. Use the trace to count which pages the agent read.

Use the same seed in separate directories to compare builds. Change it between independent trials to vary handles, order, coordinates and counts.
