check:
    bun run .github/check.ts

progress word='':
    @bun run .github/progress.ts {{quote(word)}}

test:
    blood test --release

lint:
    blood lint

build out='cadaver' backend=(if os() == "macos" { "metal" } else { "cpu" }):
    blood build {{if backend == "metal" { "gpu_plot.cli.main" } else if backend == "wgpu" { "wgpu_plot.cli.main" } else if backend == "cpu" { "app" } else { error("Use metal, wgpu or cpu") } }} --release -o {{quote(out)}}

install-blood:
    #!/usr/bin/env bash
    set -euo pipefail
    test -n "$RUNNER_TEMP" && test -n "$GITHUB_PATH"
    os=$(uname -s)
    arch=$(uname -m)
    case "$os-$arch" in
      Linux-x86_64)
        pkg="blood-0.0.30-linux-x86_64.tar.gz"
        sha="634709a5df3dcea0b6922ad6d48c426cfe92987f1457c4a13e678ab4915cf1ab"
        ;;
      Linux-aarch64|Linux-arm64)
        pkg="blood-0.0.30-linux-arm64.tar.gz"
        sha="db755c912a1de54152ba1cb7bebcc0cf7266356416df4f29e650df3bae96a387"
        ;;
      Darwin-arm64)
        pkg="blood-0.0.30-macos-arm64.tar.gz"
        sha="302e8fa1c7cdf15822870f8c4577eb7fd1f4796f06beedba6f545f2ac55007ed"
        ;;
      *)
        echo "unsupported host: $os-$arch" >&2
        exit 1
        ;;
    esac
    curl -fsSL --retry 3 -o "$RUNNER_TEMP/blood.tar.gz" "https://github.com/anomalyco/blood/releases/download/v0.0.30/$pkg"
    if command -v sha256sum >/dev/null 2>&1; then
      printf '%s  %s\n' "$sha" "$RUNNER_TEMP/blood.tar.gz" | sha256sum -c -
    else
      printf '%s  %s\n' "$sha" "$RUNNER_TEMP/blood.tar.gz" | shasum -a 256 -c -
    fi
    mkdir -p "$RUNNER_TEMP/blood"
    tar -xzf "$RUNNER_TEMP/blood.tar.gz" -C "$RUNNER_TEMP/blood"
    "$RUNNER_TEMP/blood/blood" pkg fetch
    echo "$RUNNER_TEMP/blood" >> "$GITHUB_PATH"

version value:
    bun run .github/version.ts {{quote(value)}}

web command='build':
    cd web && bun install --frozen-lockfile && bun run {{quote(command)}}

wasm out='dist':
    mkdir -p {{quote(out)}}
    blood build pkg/ffi --target wasm32-unknown-unknown --wasm-stack-size 8388608 --release --emit cdylib -o {{quote(out)}}/cadaver.wasm
    cp sdk/wasm/*.js sdk/wasm/package.json LICENSE THIRD_PARTY_NOTICES.md {{quote(out)}}/
    CADAVER_WASM={{quote(out)}}/cadaver.wasm bun test sdk/wasm
